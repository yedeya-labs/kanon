import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './helpers/adopter.js';
import * as promote from '../../scripts/promote.mjs';
import { E2E_CHECK, KANON_REPO, REPORTER_APP_ID, releaseRank, resolveUpgradeTarget } from '../../scripts/lib/upgrade-target.mjs';

/**
 * `[LANE-23]` (project #1718's brief, decision 2): under `stable`, the upgrade's target is Kanon's
 * latest release; under `candidates`, the later of that and the newest `candidate-vX.Y.Z` whose
 * commit carries a completed, successful `kanon-e2e` check run by the Reporter App, matched by the
 * App id. A target is always later than the one release the callers pin. `[LANE-24]`: the target
 * reads Kanon's public repository and nothing of the repository it is resolved for.
 *
 * GitHub is a double: each case says what Kanon's repository holds, and the resolver only reads.
 */

type Run = { id: number, name?: string, head_sha?: string, status?: string, conclusion?: string | null, app?: { id: number } };
type World = {
  latest?: string | null,
  candidates?: Record<string, string>,
  stables?: string[],
  runs?: Record<string, Run[]>,
  annotated?: Record<string, string>,
};

const passed = (sha: string, id = 1, app = REPORTER_APP_ID): Run => ({ id, name: E2E_CHECK, head_sha: sha, status: 'completed', conclusion: 'success', app: { id: app } });

/** Kanon's repository, as the resolver reads it. Records every path it was asked for. */
const github = (w: World) => {
  const calls: string[] = [];
  const api = (path: string, opts?: { method?: string }) => {
    calls.push(path);
    if (opts?.method && opts.method !== 'GET') throw new Error(`the resolver only reads; it asked to ${opts.method} ${path}`);
    const base = `repos/${KANON_REPO}/`;
    if (!path.startsWith(base)) throw new Error(`the resolver read another repository: ${path}`);
    const rest = path.slice(base.length);
    if (rest === 'releases/latest') {
      if (w.latest === null || w.latest === undefined) throw Object.assign(new Error(`${path}: gh: Not Found (HTTP 404)`), { status: 404 });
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

describe('the gate is the promotion\'s, not a copy of it', () => {
  it("[LANE-23] the check's name and the Reporter's App id are the very bindings promote.mjs exports", () => {
    expect(E2E_CHECK).toBe(promote.E2E_CHECK);
    expect(REPORTER_APP_ID).toBe(promote.REPORTER_APP_ID);
    const source = readFileSync(join(ROOT, 'scripts/lib/upgrade-target.mjs'), 'utf8');
    expect(source).toMatch(/import \{[^}]*\bE2E_CHECK\b[^}]*\bREPORTER_APP_ID\b[^}]*\} from '\.\.\/promote\.mjs';/);
    expect(source).not.toContain(String(promote.REPORTER_APP_ID));
    expect(source).not.toContain(`'${promote.E2E_CHECK}'`);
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

  it("[LANE-24] never reads the repository's name or owner, and reads only Kanon's public repository", () => {
    const source = readFileSync(join(ROOT, 'scripts/lib/upgrade-target.mjs'), 'utf8');
    expect(source).not.toMatch(/GITHUB_REPOSITORY|repository_owner|process\.env/);
    expect(KANON_REPO).toBe('yedeya-labs/kanon');
  });

  it('[LANE-24] no Kanon workflow calls the reader or the resolver: Kanon\'s pin job is unchanged', () => {
    const dir = join(ROOT, '.github/workflows');
    for (const file of readdirSync(dir)) {
      const text = readFileSync(join(dir, file), 'utf8');
      expect(text, file).not.toMatch(/kanon-upgrades|upgrade-target/);
    }
  });
});
