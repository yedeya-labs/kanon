import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/adopter.js';
import * as promote from '../../scripts/promote.mjs';
import { E2E_CHECK, HARNESS, KANON_REPO, REPORTER_APP_ID, releaseRank, resolveUpgradeTarget } from '../../scripts/lib/upgrade-target.mjs';

/**
 * `[LANE-23]` (project #1718's brief, decision 2; the Owner's decision on #1924): under `stable`,
 * the upgrade's target is Kanon's latest release; under `candidates`, the later of that and the
 * newest `candidate-vX.Y.Z` that passes the promotion's whole end-to-end gate (plan 0012 §8.2):
 * the Reporter App's latest `kanon-e2e` check run on its commit, matched by the App id, concluded
 * success, and the harness run its `external_id` links is a run of the harness's `e2e.yml` on its
 * default branch whose `start` job records this candidate and whose `verdict` job succeeded. A
 * target is always later than the one release the callers pin. `[LANE-24]`: the target reads
 * Kanon's public repository and the harness's, and nothing of the repository it is resolved for.
 *
 * GitHub is a double: each case says what Kanon's repository and the harness hold, and the
 * resolver only reads.
 */

type Run = { id: number, name?: string, head_sha?: string, status?: string, conclusion?: string | null, app?: { id: number }, external_id?: string | null };
/** A harness run, as the double serves it. Unset fields are a good run for the candidate whose check run links it. */
type HarnessRun = { path?: string, branch?: string, repo?: string, start?: string, verdict?: string | null, missing?: boolean };
type World = {
  latest?: string | null,
  candidates?: Record<string, string>,
  stables?: string[],
  runs?: Record<string, Run[]>,
  annotated?: Record<string, string>,
  /** By harness run id: what the run holds, where it isn't the good run. */
  harness?: Record<string, HarnessRun>,
};

/** The harness run a check run links, by default: one of its own for each commit and check run id. */
const harnessRunOf = (sha: string, id = 1) => `${id}${[...sha].map((c) => c.charCodeAt(0)).join('')}`;
/** A successful Reporter check run on the commit, linking its harness run, attempt 1. */
const passed = (sha: string, id = 1, app = REPORTER_APP_ID): Run => ({ id, name: E2E_CHECK, head_sha: sha, status: 'completed', conclusion: 'success', app: { id: app }, external_id: `${harnessRunOf(sha, id)}-1` });

/** Kanon's repository and the harness, as the resolver reads them. Records every path it was asked for. */
const github = (w: World) => {
  const calls: string[] = [];
  // What `ghApi` throws for a 404, which both the promotion's gate and the resolver read.
  const notFound = (path: string) => new promote.ApiError(`${path}: gh: Not Found (HTTP 404)`, 404);
  /** The check run that links the harness run `id`, and the candidate on its commit. */
  const linking = (id: string) => {
    const run = Object.values(w.runs ?? {}).flat().find((r) => String(r.external_id ?? '').startsWith(`${id}-`));
    const tag = Object.entries(w.candidates ?? {}).find(([, sha]) => sha === run?.head_sha)?.[0];
    return { sha: run?.head_sha ?? '?', tag: tag ?? '?' };
  };
  const harness = (rest: string) => {
    if (rest === '') return { full_name: HARNESS, default_branch: 'main' };
    const run = /^actions\/runs\/(\d+)$/.exec(rest);
    const jobs = /^actions\/runs\/(\d+)\/attempts\/(\d+)\/jobs\?/.exec(rest);
    const id = run?.[1] ?? jobs?.[1];
    if (!id) return undefined;
    const h = w.harness?.[id] ?? {};
    if (h.missing) throw notFound(`repos/${HARNESS}/${rest}`);
    if (run) {
      return { id: Number(id), path: h.path ?? promote.HARNESS_WORKFLOW, head_branch: h.branch ?? 'main', head_repository: { full_name: h.repo ?? HARNESS }, html_url: `https://github.com/${HARNESS}/actions/runs/${id}` };
    }
    const { tag, sha } = linking(id);
    const page = Number(new URLSearchParams(rest.split('?')[1]).get('page') ?? '1');
    if (page > 1) return { jobs: [] };
    return { jobs: [
      { name: h.start ?? promote.startJobName(tag, sha), conclusion: 'success' },
      { name: 'the tests', conclusion: 'success' },
      ...(h.verdict === null ? [] : [{ name: promote.VERDICT_JOB, conclusion: h.verdict ?? 'success' }]),
    ] };
  };
  const api = (path: string, opts?: { method?: string }) => {
    calls.push(path);
    if (opts?.method && opts.method !== 'GET') throw new Error(`the resolver only reads; it asked to ${opts.method} ${path}`);
    const theHarness = `repos/${HARNESS}`;
    if (path === theHarness || path.startsWith(`${theHarness}/`)) {
      const got = harness(path.slice(theHarness.length + 1));
      if (got === undefined) throw new Error(`unexpected read: ${path}`);
      return got;
    }
    const base = `repos/${KANON_REPO}/`;
    if (!path.startsWith(base)) throw new Error(`the resolver read another repository: ${path}`);
    const rest = path.slice(base.length);
    if (rest === 'releases/latest') {
      if (w.latest === null || w.latest === undefined) throw notFound(path);
      return { tag_name: w.latest };
    }
    if (rest === 'git/matching-refs/tags/candidate-v') {
      return Object.entries(w.candidates ?? {}).map(([name, sha]) => (w.annotated?.[sha]
        ? { ref: `refs/tags/${name}`, object: { sha: `tagobj-${sha}`, type: 'tag' } }
        : { ref: `refs/tags/${name}`, object: { sha, type: 'commit' } }));
    }
    if (rest === 'git/matching-refs/tags/v') return (w.stables ?? []).map((name) => ({ ref: `refs/tags/${name}`, object: { sha: `s-${name}`, type: 'commit' } }));
    const tag = /^git\/tags\/tagobj-(.+)$/.exec(rest);
    if (tag) return { object: { sha: tag[1], type: 'commit' } };
    const runs = /^commits\/([^/]+)\/check-runs\?(.*)$/.exec(rest);
    if (runs) {
      const query = new URLSearchParams(runs[2]);
      const page = Number(query.get('page') ?? '1');
      const all = w.runs?.[runs[1]!] ?? [];
      return { total_count: all.length, check_runs: page === 1 ? all : [] };
    }
    throw new Error(`unexpected read: ${path}`);
  };
  return { api, calls };
};

const pinned = (ref: string, files = ['.github/workflows/agent-review.yml']) => new Map([[ref, files]]);

describe('the order of releases', () => {
  it('[LANE-23] a candidate orders before its own release, and after the release before it', () => {
    const order = ['v0.44.9', 'candidate-v0.45.0', 'v0.45.0', 'candidate-v0.45.1', 'v0.46.0', 'candidate-v1.0.0'];
    const ranked = [...order].reverse().sort((a, b) => {
      const x = releaseRank(a)!; const y = releaseRank(b)!;
      return x.map((v, i) => v - y[i]!).find((d) => d !== 0) ?? 0;
    });
    expect(ranked).toEqual(order);
    expect(releaseRank('v1')).toBeNull();
    expect(releaseRank('main')).toBeNull();
    expect(releaseRank('0123456789abcdef0123456789abcdef01234567')).toBeNull();
  });
});

describe('under `off`', () => {
  it('[LANE-23] there is no target, the lane says so, and nothing is read', () => {
    const { api, calls } = github({ latest: 'v0.46.0' });
    expect(resolveUpgradeTarget({ choice: 'off', pins: pinned('v0.45.0'), api })).toEqual({ target: null, pin: 'v0.45.0', why: expect.stringMatching(/`Kanon upgrades` is `off`/) });
    expect(calls).toEqual([]);
  });
});

describe('the pin', () => {
  it('[LANE-23] with no pin there is no target, and the lane says why', () => {
    const { api, calls } = github({ latest: 'v0.46.0' });
    const r = resolveUpgradeTarget({ choice: 'stable', pins: new Map(), api });
    expect(r.target).toBeNull();
    expect(r.pin).toBeNull();
    expect(r.why).toMatch(/no workflow pins Kanon/);
    expect(calls).toEqual([]);
  });

  it('[LANE-23] with more than one pin there is no target, and the lane names each with its files', () => {
    const { api } = github({ latest: 'v0.46.0' });
    const pins = new Map([['v0.45.0', ['.github/workflows/agent-review.yml']], ['v0.44.0', ['.github/workflows/agent-lead.yml', '.github/workflows/ci.yml']]]);
    const r = resolveUpgradeTarget({ choice: 'stable', pins, api });
    expect(r.target).toBeNull();
    expect(r.why).toMatch(/2 Kanon refs/);
    expect(r.why).toContain('`v0.45.0` (.github/workflows/agent-review.yml)');
    expect(r.why).toContain('`v0.44.0` (.github/workflows/agent-lead.yml, .github/workflows/ci.yml)');
  });

  it('[LANE-23] with one pin that is not an exact release there is no target, and the lane says why', () => {
    for (const ref of ['v0', 'main', '0123456789abcdef0123456789abcdef01234567']) {
      const { api } = github({ latest: 'v0.46.0' });
      const r = resolveUpgradeTarget({ choice: 'stable', pins: pinned(ref), api });
      expect(r.target, ref).toBeNull();
      expect(r.why, ref).toContain(`\`${ref}\`, not an exact release`);
    }
  });
});

describe('under `stable`', () => {
  it("[LANE-23] the target is Kanon's latest release, later than the pin, and no candidate is read", () => {
    const { api, calls } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] } });
    const r = resolveUpgradeTarget({ choice: 'stable', pins: pinned('v0.45.0'), api });
    expect(r.target).toBe('v0.46.0');
    expect(r.why).toMatch(/Kanon's latest release, `v0\.46\.0`/);
    expect(calls).toEqual([`repos/${KANON_REPO}/releases/latest`]);
  });

  it('[LANE-23] a repository pinned to a candidate is offered its release', () => {
    const { api } = github({ latest: 'v0.45.0' });
    expect(resolveUpgradeTarget({ choice: 'stable', pins: pinned('candidate-v0.45.0'), api }).target).toBe('v0.45.0');
  });

  it('[LANE-23] no target at or before the pin', () => {
    for (const pin of ['v0.46.0', 'v0.47.0', 'candidate-v0.47.0']) {
      const { api } = github({ latest: 'v0.46.0' });
      const r = resolveUpgradeTarget({ choice: 'stable', pins: pinned(pin), api });
      expect(r.target, pin).toBeNull();
      expect(r.why, pin).toMatch(/no later release than the pin/);
    }
  });

  it("[LANE-23] a latest release that isn't a `vX.Y.Z` is no target", () => {
    const { api } = github({ latest: 'candidate-v0.47.0' });
    const r = resolveUpgradeTarget({ choice: 'stable', pins: pinned('v0.45.0'), api });
    expect(r.target).toBeNull();
    expect(r.why).toMatch(/`candidate-v0\.47\.0`, not a `vX\.Y\.Z`/);
  });

  it('a read that fails throws: the lane must not guess a target', () => {
    const api = () => { throw new Error('gh: Server Error (HTTP 502)'); };
    expect(() => resolveUpgradeTarget({ choice: 'stable', pins: pinned('v0.45.0'), api })).toThrow(/HTTP 502/);
  });
});

describe('under `candidates`', () => {
  it('[LANE-23] a candidate newer than the stable release whose commit the Reporter passed is the target', () => {
    const { api, calls } = github({ latest: 'v0.46.0', stables: ['v0.45.0', 'v0.46.0'], candidates: { 'candidate-v0.46.0': 'c46', 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] } });
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api });
    expect(r.target).toBe('candidate-v0.47.0');
    expect(r.why).toContain(`\`${E2E_CHECK}\``);
    expect(r.why).toContain(String(REPORTER_APP_ID));
    // The check runs are read on the candidate's own commit, for the Reporter App's id alone.
    expect(calls).toContain(`repos/${KANON_REPO}/commits/c47/check-runs?check_name=${E2E_CHECK}&app_id=${REPORTER_APP_ID}&filter=all&per_page=100&page=1`);
  });

  it("[LANE-23] a `kanon-e2e` check run from any other App is ignored, even one the listing returns", () => {
    const { api } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47', 9, 12345), { ...passed('c47', 10), app: undefined }] } });
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api });
    expect(r.target).toBe('v0.46.0');
  });

  it('[LANE-23] a run of another name, or on another commit, is ignored', () => {
    const { api } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [{ ...passed('c47'), name: 'kanon-e2e-other' }, passed('elsewhere', 2)] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('v0.46.0');
  });

  it('[LANE-23] a failed, or in-progress, run by the Reporter is no target', () => {
    for (const run of [{ ...passed('c47'), conclusion: 'failure' }, { ...passed('c47'), status: 'in_progress', conclusion: null }, { ...passed('c47'), conclusion: 'cancelled' }]) {
      const { api } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [run] } });
      expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target, JSON.stringify(run)).toBe('v0.46.0');
    }
  });

  it("[LANE-23] the Reporter's latest run on the commit decides, as in the promotion's gate", () => {
    const rerun = { ...passed('c47', 7), conclusion: 'failure' };
    const { api } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47', 6), rerun] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('v0.46.0');
    const { api: fixed } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [rerun, passed('c47', 8)] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api: fixed }).target).toBe('candidate-v0.47.0');
  });

  it('[LANE-23] a candidate without the Reporter is never a target: none passed, and there is no later stable release', () => {
    const { api } = github({ latest: 'v0.45.0', candidates: { 'candidate-v0.46.0': 'c46' } });
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api });
    expect(r.target).toBeNull();
    expect(r.why).toMatch(/no later release than the pin/);
    expect(r.why).toContain('candidate-v0.46.0');
  });

  it('[LANE-23] an older passing candidate is chosen past a newer one the Reporter has not passed', () => {
    const { api } = github({ latest: 'v0.45.0', candidates: { 'candidate-v0.46.0': 'c46', 'candidate-v0.47.0': 'c47', 'candidate-v0.48.0': 'c48' }, runs: { c46: [passed('c46')], c47: [passed('c47')], c48: [] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('candidate-v0.47.0');
  });

  it('[LANE-23] a candidate is never a target once its own `vX.Y.Z` exists', () => {
    // v0.47.0 is tagged but not yet GitHub's latest release: its candidate is no target, and the
    // tag itself is not one either, since `candidates` offers a release only as GitHub's latest.
    const { api } = github({ latest: 'v0.46.0', stables: ['v0.46.0', 'v0.47.0'], candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('v0.46.0');
  });

  it('[LANE-23] the stable release wins over an older candidate that passed', () => {
    const { api } = github({ latest: 'v0.47.0', stables: ['v0.47.0'], candidates: { 'candidate-v0.46.0': 'c46' }, runs: { c46: [passed('c46')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('v0.47.0');
  });

  it('[LANE-23] the walk stops at the later of the pin and the stable release, and reads no candidate at or below it', () => {
    const { api, calls } = github({ latest: 'v0.45.0', stables: ['v0.45.0'], candidates: { 'candidate-v0.46.0': 'c46', 'candidate-v0.47.0': 'c47', 'candidate-v0.48.0': 'c48' }, runs: { c46: [passed('c46')], c47: [passed('c47')], c48: [passed('c48')] } });
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('candidate-v0.47.0'), api });
    expect(r.target).toBe('candidate-v0.48.0');
    expect(calls.filter((c) => c.includes('/check-runs?')).map((c) => /commits\/(\w+)\//.exec(c)?.[1])).toEqual(['c48']);
    const { api: none, calls: read } = github({ latest: 'v0.45.0', candidates: { 'candidate-v0.46.0': 'c46', 'candidate-v0.47.0': 'c47' }, runs: { c46: [passed('c46')], c47: [passed('c47')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('candidate-v0.47.0'), api: none }).target).toBeNull();
    expect(read.filter((c) => c.includes('/check-runs?'))).toEqual([]);
  });

  it("[LANE-23] an annotated candidate tag is read at its commit, not the tag object's", () => {
    const { api, calls } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, annotated: { c47: 'yes' }, runs: { c47: [passed('c47')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('candidate-v0.47.0');
    expect(calls).toContain(`repos/${KANON_REPO}/git/tags/tagobj-c47`);
  });

  it('[LANE-23] with no stable release yet, a passing candidate later than the pin is still a target', () => {
    const { api } = github({ latest: null, candidates: { 'candidate-v0.46.0': 'c46' }, runs: { c46: [passed('c46')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('candidate-v0.45.0'), api }).target).toBe('candidate-v0.46.0');
  });
});

describe('under `candidates`, the harness run the check run links', () => {
  const world = (over: Partial<World> = {}): World => ({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] }, ...over });
  const target = (w: World) => resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api: github(w).api });

  it('[LANE-23] a candidate is a target when the linked harness run tested it and its `verdict` job succeeded', () => {
    const { api, calls } = github(world());
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api });
    expect(r.target).toBe('candidate-v0.47.0');
    expect(r.why).toContain(`the harness run https://github.com/${HARNESS}/actions/runs/${harnessRunOf('c47')}, attempt 1, of ${promote.HARNESS_WORKFLOW} on main for candidate-v0.47.0`);
    expect(calls).toContain(`repos/${HARNESS}/actions/runs/${harnessRunOf('c47')}`);
    expect(calls).toContain(`repos/${HARNESS}/actions/runs/${harnessRunOf('c47')}/attempts/1/jobs?per_page=100&page=1`);
  });

  it('[LANE-23] a Reporter success linking a harness run that tested another candidate is no target', () => {
    for (const start of [promote.startJobName('candidate-v0.46.0', 'c46'), promote.startJobName('candidate-v0.47.0', 'other'), promote.startJobName('candidate-v0.48.0', 'c47')]) {
      const r = target(world({ harness: { [harnessRunOf('c47')]: { start } } }));
      expect(r.target, start).toBe('v0.46.0');
      expect(r.why, start).toContain(`not ${JSON.stringify(promote.startJobName('candidate-v0.47.0', 'c47'))}`);
    }
  });

  it("[LANE-23] a Reporter success linking a harness run whose `verdict` job didn't succeed, or is missing, is no target", () => {
    for (const verdict of ['failure', 'cancelled', null]) {
      const r = target(world({ harness: { [harnessRunOf('c47')]: { verdict } } }));
      expect(r.target, String(verdict)).toBe('v0.46.0');
      expect(r.why, String(verdict)).toContain(`\`${promote.VERDICT_JOB}\` job ${verdict ? `concluded ${verdict}` : 'is missing'}`);
    }
  });

  it('[LANE-23] a Reporter success that links no harness run is no target', () => {
    for (const external_id of [null, '', harnessRunOf('c47'), 'abc-1', `${harnessRunOf('c47')}-1-2`]) {
      const r = target(world({ runs: { c47: [{ ...passed('c47'), external_id }] } }));
      expect(r.target, String(external_id)).toBe('v0.46.0');
      expect(r.why, String(external_id)).toContain('links no harness run');
    }
  });

  it("[LANE-23] a Reporter success linking a run that isn't the harness's `e2e.yml` on its default branch, or that doesn't exist, is no target", () => {
    const cases: Array<[HarnessRun, string]> = [
      [{ path: '.github/workflows/probe.yml' }, `a run of .github/workflows/probe.yml, not ${promote.HARNESS_WORKFLOW}`],
      [{ branch: 'forged' }, `on ${HARNESS}'s forged, not ${HARNESS}'s default branch main`],
      [{ repo: 'someone/fork' }, `on someone/fork's main, not ${HARNESS}'s default branch main`],
      [{ missing: true }, `links the harness run ${harnessRunOf('c47')}, which ${HARNESS} doesn't have`],
    ];
    for (const [run, why] of cases) {
      const r = target(world({ harness: { [harnessRunOf('c47')]: run } }));
      expect(r.target, why).toBe('v0.46.0');
      expect(r.why, why).toContain(why);
    }
  });

  it('[LANE-23] an older candidate the whole gate passed is chosen past a newer one whose harness run tested another', () => {
    const r = target(world({ candidates: { 'candidate-v0.47.0': 'c47', 'candidate-v0.48.0': 'c48' }, runs: { c47: [passed('c47', 1)], c48: [passed('c48', 2)] }, harness: { [harnessRunOf('c48', 2)]: { start: promote.startJobName('candidate-v0.47.0', 'c47') } } }));
    expect(r.target).toBe('candidate-v0.47.0');
    expect(r.why).toContain('`candidate-v0.48.0`, newer, did not pass the end-to-end gate');
  });

  it("[LANE-23] a candidate whose commit predates the end-to-end gate is never a target: the promotion's \"not gated\" pass does not carry over", () => {
    // The promotion passes such a candidate without reading a check run (plan 0012 decision 3).
    // The resolver never asks whether a commit carries the gate: it holds every candidate to it.
    const { api, calls } = github(world({ runs: {} }));
    const r = resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api });
    expect(r.target).toBe('v0.46.0');
    expect(r.why).toContain(`no \`${E2E_CHECK}\` check run by the Reporter (App id ${REPORTER_APP_ID}) on candidate-v0.47.0's commit c47`);
    expect(calls.some((c) => c.includes('/contents/'))).toBe(false);
  });

  it("[LANE-23] the resolver and the promotion's gate agree on every candidate that carries the gate", () => {
    // The promotion's own `endToEnd`, over the same double: its commit carries the gate, and the
    // red-issue search it adds to a hold's evidence answers nothing.
    const gated = (w: World) => {
      const { api } = github(w);
      return (path: string, opts?: { method?: string, raw?: boolean }) => {
        if (path === `repos/${KANON_REPO}/contents/scripts/promote.mjs?ref=c47`) return `export const E2E_CHECK = '${E2E_CHECK}';\n`;
        if (path.startsWith('search/issues?')) return { total_count: 0, items: [] };
        return api(path, opts);
      };
    };
    const worlds: World[] = [
      world(),
      world({ runs: {} }),
      world({ runs: { c47: [{ ...passed('c47'), conclusion: 'failure' }] } }),
      world({ runs: { c47: [passed('c47', 1, 12345)] } }),
      world({ runs: { c47: [{ ...passed('c47'), external_id: null }] } }),
      world({ harness: { [harnessRunOf('c47')]: { start: promote.startJobName('candidate-v0.46.0', 'c46') } } }),
      world({ harness: { [harnessRunOf('c47')]: { verdict: 'failure' } } }),
      world({ harness: { [harnessRunOf('c47')]: { branch: 'forged' } } }),
      world({ harness: { [harnessRunOf('c47')]: { missing: true } } }),
    ];
    for (const w of worlds) {
      const promoted = promote.endToEnd(gated(w), KANON_REPO, { name: 'candidate-v0.47.0', sha: 'c47' }).pass;
      expect(target(w).target === 'candidate-v0.47.0', JSON.stringify(w)).toBe(promoted);
    }
    expect(worlds.map((w) => target(w).target)).toContain('v0.46.0');
    expect(worlds.map((w) => target(w).target)).toContain('candidate-v0.47.0');
  });
});

describe('the gate is the promotion\'s, not a copy of it', () => {
  it("[LANE-23] the check's name and the Reporter's App id are the very bindings promote.mjs exports", () => {
    expect(E2E_CHECK).toBe(promote.E2E_CHECK);
    expect(REPORTER_APP_ID).toBe(promote.REPORTER_APP_ID);
    const source = readFileSync(join(ROOT, 'scripts/lib/upgrade-target.mjs'), 'utf8');
    expect(source).toMatch(/import \{[^}]*\bE2E_CHECK\b[^}]*\bREPORTER_APP_ID\b[^}]*\} from '\.\.\/promote\.mjs';/);
    expect(source).not.toContain(String(promote.REPORTER_APP_ID));
    expect(source).not.toContain(`'${promote.E2E_CHECK}'`);
  });

  it("[LANE-23] the gate is the promotion's own function, which `endToEnd` calls too, never a partial copy", () => {
    const source = readFileSync(join(ROOT, 'scripts/lib/upgrade-target.mjs'), 'utf8');
    expect(source).toMatch(/import \{[^}]*\breporterGate\b[^}]*\} from '\.\.\/promote\.mjs';/);
    // None of the gate's own reads is repeated in the code (its comments may name them).
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/check-runs|external_id|actions\/runs|head_branch/);
    const promotion = readFileSync(join(ROOT, 'scripts/promote.mjs'), 'utf8');
    const endToEnd = promotion.slice(promotion.indexOf('export function endToEnd('));
    expect(endToEnd.slice(0, endToEnd.indexOf('\n}\n'))).toMatch(/\breporterGate\(api, repo, candidate\)/);
    expect(HARNESS).toBe(promote.HARNESS);
  });
});

describe("the target decides nothing by the repository's name", () => {
  it('[LANE-24] takes no repository: the same doubles give the same answer, wherever it runs', () => {
    const world: World = { latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] } };
    const answers = ['yedeya-labs/kanon', 'acme/shop', ''].map((repo) => {
      const saved = process.env.GITHUB_REPOSITORY;
      process.env.GITHUB_REPOSITORY = repo;
      try {
        return resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api: github(world).api });
      } finally {
        if (saved === undefined) delete process.env.GITHUB_REPOSITORY; else process.env.GITHUB_REPOSITORY = saved;
      }
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it("[LANE-24] never reads the repository's name or owner, and reads only Kanon's public repository and the harness's", () => {
    const source = readFileSync(join(ROOT, 'scripts/lib/upgrade-target.mjs'), 'utf8');
    expect(source).not.toMatch(/GITHUB_REPOSITORY|repository_owner|process\.env/);
    expect(KANON_REPO).toBe('yedeya-labs/kanon');
    expect(HARNESS).toBe('kanon-e2e/harness');
    // The double refuses any other repository, and any search; the reads it recorded say the same.
    const { api, calls } = github({ latest: 'v0.46.0', candidates: { 'candidate-v0.47.0': 'c47' }, runs: { c47: [passed('c47')] } });
    expect(resolveUpgradeTarget({ choice: 'candidates', pins: pinned('v0.45.0'), api }).target).toBe('candidate-v0.47.0');
    expect(calls.some((p) => p.startsWith(`repos/${KANON_REPO}/`))).toBe(true);
    expect(calls.some((p) => p === `repos/${HARNESS}` || p.startsWith(`repos/${HARNESS}/`))).toBe(true);
    for (const path of calls) {
      expect(path.startsWith(`repos/${KANON_REPO}/`) || path === `repos/${HARNESS}` || path.startsWith(`repos/${HARNESS}/`), path).toBe(true);
      expect(path, path).not.toMatch(/(^|\/)search\//);
    }
  });

  it('[LANE-24] no Kanon workflow calls the reader or the resolver: Kanon\'s pin job is unchanged', () => {
    const dir = join(ROOT, '.github/workflows');
    for (const file of readdirSync(dir)) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect(text, file).not.toMatch(/kanon-upgrades|upgrade-target/);
    }
  });
});
