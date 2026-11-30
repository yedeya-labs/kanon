import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { scanDoc, STABLE } from '../../scripts/doc-pins.mjs';
import { mechanismRows } from '../../scripts/lib/mechanisms.mjs';

/**
 * Kanon's adoption record (`K-ADOPT-9`) says, row by row, which mechanisms run on this repository.
 * This test holds each row's status to what the checkout runs (#1236):
 *
 *   - a row marked `installed YYYY-MM-DD` must have a workflow here that runs it: a caller of its
 *     lane, a step that uses its action, a step that runs its script, or the unit suite CI runs;
 *   - a row marked `not yet installed` or `not applicable` must have none.
 *
 * HOW EACH ROW IS DETECTED is the one table below, `DETECTORS`, keyed by how the row's Mechanism
 * cell begins. A new row with no entry fails the test, and so does an entry that matches no row,
 * or more than one. A few rows are platform state the checkout can't show, such as the ruleset;
 * their entry says where to look instead (`outside`). A few name mechanisms Kanon hasn't built;
 * their entry says so (`unbuilt`), and such a row can't be marked installed until the entry
 * becomes a detector.
 *
 * WHAT "RUNS" MEANS. A workflow that starts on its own (any trigger but `workflow_call`), other
 * than a smoke run, which runs Kanon's code on fixtures and not on this repository, is an entry.
 * What an entry runs is every `run:` step of its jobs and of every workflow its jobs call,
 * followed by file name into this checkout's copy: a caller of `yedeya-labs/kanon/.github/
 * workflows/agent-x.yml@<pin>` is read as running this checkout's `agent-x.yml`. So the test reads
 * the lanes on `main`, not at the release the callers pin; where only the pinned release
 * decides, the entry reads the CHANGELOG (`shipped`). A CLI command a person runs through
 * Kanon's plugin reaches no workflow: its entry reads the plugin's `ref` and its skill's `npx`
 * line instead (`cli`, #1542).
 */

type Workflow = { on?: unknown; jobs?: Record<string, { uses?: string; steps?: Array<{ uses?: string; run?: string }> }> };
type Repo = { root: string; workflows: Map<string, Workflow> };
type Result = { runs: boolean; evidence: string };
type Detector =
  // `lags`: a row may say `not yet installed` while it runs (the CLI rows, #1557), so a bot PR
  // that starts it stays green and a person flips it after; marked installed, it must still run.
  | { kind: 'detect'; what: string; detect: (repo: Repo) => Result; lags?: boolean }
  | { kind: 'outside'; where: string }
  | { kind: 'unbuilt'; why: string };

const ROOT = process.cwd();
const RECORD = 'docs/qa/adoption.md';
const THIS = 'tests/unit/adoption-mechanisms.test.ts';

const readRepo = (root: string): Repo => {
  const dir = join(root, '.github/workflows');
  const workflows = new Map<string, Workflow>();
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.yml'))) workflows.set(f, (parse(readFileSync(join(dir, f), 'utf8')) ?? {}) as Workflow);
  return { root, workflows };
};

/** A workflow `uses:` a reusable workflow: its file name, wherever it is pinned, or null. */
const calledFile = (uses: string | undefined): string | null =>
  /^(?:yedeya-labs\/kanon\/|\.\/|\$\/)\.github\/workflows\/([^@/]+\.yml)(?:@.*)?$/.exec(uses ?? '')?.[1] ?? null;

const isEntry = (name: string, wf: Workflow): boolean => {
  if (name.endsWith('-smoke.yml')) return false;
  const on = wf.on;
  const triggers = typeof on === 'string' ? [on] : Array.isArray(on) ? on.map(String) : Object.keys((on as object | undefined) ?? {});
  return triggers.some((t) => t !== 'workflow_call');
};

/** Every entry, with the files it reaches through calls, itself first. */
const reach = (repo: Repo): Array<{ entry: string; files: string[] }> =>
  [...repo.workflows].filter(([n, wf]) => isEntry(n, wf)).map(([entry]) => {
    const files: string[] = [];
    const visit = (f: string) => {
      if (files.includes(f) || !repo.workflows.has(f)) return;
      files.push(f);
      for (const job of Object.values(repo.workflows.get(f)?.jobs ?? {})) {
        const called = calledFile(job.uses);
        if (called) visit(called);
      }
    };
    visit(entry);
    return { entry, files };
  });

const runsOf = (wf: Workflow | undefined): string[] =>
  Object.values(wf?.jobs ?? {}).flatMap((j) => (j.steps ?? []).map((s) => s.run ?? '').filter(Boolean));

// ── The detectors' parts ────────────────────────────────────────────────────────────────────

/** An entry runs `scripts/<script>` in a step, its own or a called workflow's. */
const runs = (script: string): Detector => ({
  kind: 'detect',
  what: `a workflow here that runs scripts/${script}`,
  detect: (repo) => {
    for (const { entry, files } of reach(repo)) {
      const file = files.find((f) => runsOf(repo.workflows.get(f)).some((r) => r.includes(`scripts/${script}`)));
      if (file) return { runs: true, evidence: `.github/workflows/${entry} runs scripts/${script}${file === entry ? '' : ` (through ${file})`}` };
    }
    return { runs: false, evidence: `no workflow here runs scripts/${script}` };
  },
});

/** An entry calls the reusable workflow `lane`, directly or through another. */
const calls = (lane: string): Detector => ({
  kind: 'detect',
  what: `a caller of ${lane}`,
  detect: (repo) => {
    const hit = reach(repo).find(({ entry, files }) => entry !== lane && files.includes(lane));
    return hit ? { runs: true, evidence: `.github/workflows/${hit.entry} calls ${lane}` } : { runs: false, evidence: `no workflow here calls ${lane}` };
  },
});

/** An entry's step uses Kanon's action `name`. */
const action = (name: string): Detector => ({
  kind: 'detect',
  what: `a step that uses Kanon's ${name} action`,
  detect: (repo) => {
    for (const [entry, wf] of repo.workflows) {
      if (!isEntry(entry, wf)) continue;
      const steps = Object.values(wf.jobs ?? {}).flatMap((j) => j.steps ?? []);
      if (steps.some((s) => new RegExp(`^(?:yedeya-labs/kanon/|\\./)actions/${name}(?:@|$)`).test(s.uses ?? ''))) return { runs: true, evidence: `.github/workflows/${entry} uses the ${name} action` };
    }
    return { runs: false, evidence: `no workflow here uses the ${name} action` };
  },
});

/** A test file that CI's unit suite runs: `ci.yml` runs `npm test`, which runs every file. */
const test = (file: string): Detector => ({
  kind: 'detect',
  what: `${file}, in the unit suite ci.yml runs`,
  detect: (repo) => {
    const ci = existsSync(join(repo.root, '.github/workflows/ci.yml')) && runsOf(repo.workflows.get('ci.yml')).some((r) => /\bnpm test\b/.test(r));
    const there = existsSync(join(repo.root, file));
    return { runs: ci && there, evidence: !there ? `${file} doesn't exist` : ci ? `ci.yml runs ${file} with the unit suite` : 'ci.yml runs no `npm test`' };
  },
});

/** A file of the repository's own, such as a declaration a mechanism reads. */
const file = (path: string): Detector => ({
  kind: 'detect',
  what: path,
  detect: (repo) => (existsSync(join(repo.root, path)) ? { runs: true, evidence: `${path} exists` } : { runs: false, evidence: `${path} doesn't exist` }),
});

/**
 * The release the lane callers pin ships the change pull request `pr` made: the CHANGELOG names
 * it in that release's section or an older one. For a mechanism on `main` that no release the
 * callers pin carries yet.
 */
const shipped = (pr: number): Detector => ({
  kind: 'detect',
  what: `a CHANGELOG entry for #${pr} at or below the release the callers pin`,
  detect: (repo) => {
    const pins = new Set<string>();
    for (const wf of repo.workflows.values()) {
      for (const j of Object.values(wf.jobs ?? {})) {
        const m = /^yedeya-labs\/kanon\/\.github\/workflows\/[^@]+@(?:candidate-)?v(\d+\.\d+\.\d+)$/.exec(j.uses ?? '');
        if (m?.[1]) pins.add(m[1]);
      }
    }
    const [pin] = [...pins];
    if (pins.size !== 1 || !pin) return { runs: false, evidence: `the lane callers pin ${pins.size} releases, not one` };
    return listed(repo, pr, pin)
      ? { runs: true, evidence: `the CHANGELOG lists #${pr} at or below ${pin}, the release the callers pin` }
      : { runs: false, evidence: `the CHANGELOG lists #${pr} at no release up to ${pin}, the one the callers pin` };
  },
});

/** The CHANGELOG names pull request or issue `pr` in release `version`'s section or an older one. */
const listed = (repo: Repo, pr: number, version: string): boolean => {
  const log = existsSync(join(repo.root, 'CHANGELOG.md')) ? readFileSync(join(repo.root, 'CHANGELOG.md'), 'utf8') : '';
  const at = log.indexOf(`## [${version}]`);
  return at !== -1 && new RegExp(`/(?:issues|pull)/${pr}\\)`).test(log.slice(at));
};

const semver = (v: string): number[] => v.split('.').map(Number);
const atOrBelow = (a: string, b: string): boolean => {
  const [x, y] = [semver(a), semver(b)];
  const i = x.findIndex((n, k) => n !== y[k]);
  return i === -1 || (x[i] ?? 0) < (y[i] ?? 0);
};

/** The pull request that made the skills' npx lines name their candidate's tag (#1557). */
const CANDIDATE_NPX = 1561;

/**
 * `kanon <command>`, as a person runs it here through Kanon's plugin and its `skill` (#1542). No
 * lane delivers it, so the lane callers' pin says nothing about it: the plugin arrives at the
 * marketplace `ref` `.claude/settings.json` declares, and the skill runs the CLI at the tag its
 * `npx` line names. It runs when both releases ship #`pr`, and that tag is cut.
 *
 * While release-please's `extra-files` moves the skill, each release commit rewrites the `npx`
 * line's `X.Y.Z` and keeps the text around it, and the same commit is tagged
 * `<component><separator>vX.Y.Z` when it merges. So the line names a tag that exists from that
 * merge when its prefix is that tag's, `candidate-v` on Kanon (#1557), and the row's date is the
 * candidate's cut. A line with any other prefix names a tag release-please never cuts: a plain
 * `vX.Y.Z`, which exists only from the promotion, left the skill unresolvable through every soak
 * before #1557. A release PR's own checkout names the tag its merge cuts, which the checkout can't
 * tell from `main` after the merge; a row that ships in that release reads as running on the PR.
 * So the check is one-sided (`lags`): a row marked installed must run, and a row marked
 * `not yet installed` may run, which keeps that release PR green until a person flips the row.
 *
 * The plugin runs the skill as its `ref`'s tag holds it, not as this checkout does, so the `ref`
 * must also ship #`CANDIDATE_NPX`: a plugin tagged before it names the stable `vX.Y.Z`
 * (`candidate-v0.43.0`'s copy names `v0.43.0`), whatever the checkout's skill says.
 *
 * Otherwise nothing here moves the skill, and the checkout can't list tags, so a plain `vX.Y.Z`
 * is read against the latest stable release in the README's install command, which the promotion
 * moves and CI's `doc-pins.mjs check` holds to a published tag: a release at or below it is
 * tagged. Any other tag is one the checkout can't tell is cut.
 */
const cli = (skill: string, command: string, pr: number): Detector => ({
  kind: 'detect',
  lags: true,
  what: `the plugin's ref and skills/${skill}'s npx line at releases that ship #${pr}, the ref one shipping #${CANDIDATE_NPX} too, the npx one a tag that is cut`,
  detect: (repo) => {
    const read = (path: string) => (existsSync(join(repo.root, path)) ? readFileSync(join(repo.root, path), 'utf8') : '');
    const settings = read('.claude/settings.json');
    const ref: unknown = settings ? (JSON.parse(settings) as { extraKnownMarketplaces?: { kanon?: { source?: { ref?: unknown } } } }).extraKnownMarketplaces?.kanon?.source?.ref : undefined;
    const plugin = /^(?:candidate-)?v(\d+\.\d+\.\d+)$/.exec(typeof ref === 'string' ? ref : '')?.[1];
    if (!plugin) return { runs: false, evidence: ".claude/settings.json declares Kanon's plugin at no release" };
    const line = new RegExp(`npx --yes --package github:yedeya-labs/kanon#([\\w.-]*?)v(\\d+\\.\\d+\\.\\d+) kanon ${command}\\b`).exec(read(`skills/${skill}/SKILL.md`));
    const [prefix, npx] = [line?.[1] ?? '', line?.[2]];
    if (!npx) return { runs: false, evidence: `skills/${skill}/SKILL.md has no npx line that runs kanon ${command} at a release` };
    const tag = `${prefix}v${npx}`;
    if (!listed(repo, pr, plugin)) return { runs: false, evidence: `the CHANGELOG lists #${pr} at no release up to ${plugin}, the plugin's ref` };
    if (!listed(repo, CANDIDATE_NPX, plugin)) return { runs: false, evidence: `the CHANGELOG lists #${CANDIDATE_NPX} at no release up to ${plugin}, the plugin's ref: the plugin there ships skills whose npx line names the stable vX.Y.Z, before its candidate's tag (#1557)` };
    if (!listed(repo, pr, npx)) return { runs: false, evidence: `the CHANGELOG lists #${pr} at no release up to ${npx}, the one skills/${skill}'s npx line runs` };
    const config = read('release-please-config.json');
    type Package = { component?: string; 'include-component-in-tag'?: boolean; 'tag-separator'?: string; 'extra-files'?: Array<string | { path?: string }> };
    const mover = Object.values((config ? (JSON.parse(config) as { packages?: Record<string, Package> }).packages : undefined) ?? {}).find((p) =>
      (p['extra-files'] ?? []).some((f) => (typeof f === 'string' ? f : f.path) === `skills/${skill}/SKILL.md`),
    );
    if (mover) {
      const cut = mover.component && mover['include-component-in-tag'] === true ? `${mover.component}${mover['tag-separator'] ?? '-'}` : '';
      if (prefix === cut) return { runs: true, evidence: `the plugin's ref (${String(ref)}) ships #${pr}, and skills/${skill} runs kanon ${command} at ${tag}, the tag release-please cuts on the release commit that wrote it` };
      return { runs: false, evidence: `release-please-config.json's extra-files moves skills/${skill}'s npx line, and each release commit is tagged ${cut}vX.Y.Z, but the line names ${tag}, a tag release-please doesn't cut, so through every candidate's soak the skill runs kanon ${command} at a tag that doesn't exist yet (#1557)` };
    }
    if (prefix) return { runs: false, evidence: `skills/${skill}'s npx line runs ${tag}, and nothing here says that tag is cut` };
    const stable = scanDoc(read('README.md')).flatMap((l) => (l.covered ? l.refs : [])).find((r) => STABLE.test(r))?.slice(1);
    if (!stable || !atOrBelow(npx, stable)) return { runs: false, evidence: `skills/${skill}'s npx line runs v${npx}, not tagged yet: the README's install command names ${stable ? `v${stable}` : 'no stable release'}` };
    return { runs: true, evidence: `the plugin's ref (${String(ref)}) ships #${pr}, and skills/${skill} runs kanon ${command} at v${npx}, tagged at or below the README's v${stable}` };
  },
});

const all = (...ds: Detector[]): Detector => ({
  kind: 'detect',
  lags: ds.some((d) => d.kind === 'detect' && d.lags === true),
  what: ds.map((d) => (d.kind === 'detect' ? d.what : '?')).join(', and '),
  detect: (repo) => {
    const rs = ds.map((d) => (d.kind === 'detect' ? d.detect(repo) : { runs: false, evidence: 'not a detector' }));
    const missing = rs.filter((r) => !r.runs);
    return missing.length ? { runs: false, evidence: missing.map((r) => r.evidence).join('; ') } : { runs: true, evidence: rs.map((r) => r.evidence).join('; ') };
  },
});

const any = (...ds: Detector[]): Detector => ({
  kind: 'detect',
  what: ds.map((d) => (d.kind === 'detect' ? d.what : '?')).join(', or '),
  detect: (repo) => {
    const rs = ds.map((d) => (d.kind === 'detect' ? d.detect(repo) : { runs: false, evidence: 'not a detector' }));
    const hit = rs.find((r) => r.runs);
    return hit ?? { runs: false, evidence: rs.map((r) => r.evidence).join('; ') };
  },
});

const outside = (where: string): Detector => ({ kind: 'outside', where });
const unbuilt = (why: string): Detector => ({ kind: 'unbuilt', why });

// ── THE TABLE: how each mechanism row of the record is detected ─────────────────────────────
// Keyed by how the row's Mechanism cell begins. Add an entry with every new row.
export const DETECTORS: Array<[string, Detector]> = [
  // The workflow skips until the pinned release carries the script (#1257).
  ['The force-push notice, `scripts/force-push-notice.mjs`', all(runs('force-push-notice.mjs'), shipped(1257))],
  ["The release workflow's release-PR guard", all(file('.github/workflows/release.yml'), test('tests/unit/release-pr-guard.test.ts'))],
  ["`actions/agent-run`'s settings that keep a headless run's commands", test('tests/unit/headless-run.test.ts')],
  // The Overseer's lane runs it weekly from the release that carries the step (#1274). The
  // CHANGELOG names pull requests, so this is #1366, the one that closes #1274.
  ['The finding count, `scripts/finding-counts.mjs`', all(runs('finding-counts.mjs'), shipped(1366))],
  // `kanon inbox` runs on a person's machine, through the plugin and its inbox skill, and reads
  // the `decision:needed` label the next `kanon init` creates here (#1497, #1542).
  ['`kanon inbox` and the inbox skill', all(test('tests/library/status-inbox.test.ts'), cli('inbox', 'inbox', 1497))],
  ['The `main` ruleset: pull request required', outside("the `main` ruleset's rules (GitHub's API: `repos/{repo}/rulesets`)")],
  ["The ruleset's required approving review", outside("the `main` ruleset's pull-request rule, and its history")],
  ['The merge queue, with every required check', outside("the `main` ruleset's merge-queue rule; tests/unit/workflows.test.ts holds the checks to `merge_group`")],
  ["The repository's merge settings", calls('release.yml')],
  ['The reusable release workflow', calls('release.yml')],
  ['The `pr-title` action', all(action('pr-title'), test('tests/unit/pr-title.test.ts'))],
  ['The `dco` action', all(action('dco'), test('tests/unit/dco.test.ts'))],
  ['`tests/unit/workflows.test.ts`', test('tests/unit/workflows.test.ts')],
  ['`tests/unit/workflow-security.test.ts`', test('tests/unit/workflow-security.test.ts')],
  ['`tests/unit/rulebook-why.test.ts`', test('tests/unit/rulebook-why.test.ts')],
  ['`tests/unit/app-key-isolation.test.ts`', test('tests/unit/app-key-isolation.test.ts')],
  ['`tests/unit/pr-code-token-isolation.test.ts`', all(test('tests/unit/pr-code-token-isolation.test.ts'), test('tests/unit/lead-shell.test.ts'))],
  ['`kanon apps`, and the test', test('tests/unit/agent-permissions.test.ts')],
  ["The Reviewer App's permission grants", outside("the Judge App's installation and grants (`apps-check`, `kanon doctor`)")],
  ['The review lane, called by `review.yml`', calls('agent-review.yml')],
  ['The Reviewer, through its playbook', all(calls('agent-review.yml'), file('docs/qa/reviewer-playbook.md'))],
  ["Unit tests on Kanon's own lanes", test('tests/unit/lane-workflows.test.ts')],
  ["The brief guard's test against the shipped template", test('tests/library/brief-guard.test.ts')],
  ['`tests/unit/rule-one-home.test.ts`', test('tests/unit/rule-one-home.test.ts')],
  ['`tests/unit/adoption-record.test.ts`', test('tests/unit/adoption-record.test.ts')],
  ['`tests/unit/register-footnote-pointers.test.ts`', test('tests/unit/register-footnote-pointers.test.ts')],
  ['`tests/unit/adoption-mechanisms.test.ts`', test('tests/unit/adoption-mechanisms.test.ts')],
  ['The other agent lanes and their App tokens', all(...['agent-implement.yml', 'agent-implement-revise.yml', 'agent-triage.yml', 'agent-lead.yml', 'agent-lead-revise.yml', 'agent-lead-split.yml', 'agent-lead-reconcile.yml', 'agent-merge.yml', 'agent-code-audit.yml', 'agent-explore-telemetry.yml'].map(calls))],
  ['The conflict lane, called by `rebase.yml`', calls('agent-rebase.yml')],
  ['The test-database block in the lanes', all(action('lane-check'), file('docs/qa/test-database.md'))],
  ["`lane-check`'s reading of the project documents", all(action('lane-check'), file('docs/qa/stack.md'))],
  ["`lane-check`'s caller file names", action('lane-check')],
  ["The review lane running none of the pull request's code", calls('agent-review.yml')],
  ["The Reviewer's and the Lead's user settings", all(calls('agent-review.yml'), calls('agent-lead.yml'))],
  ['Re-delivery and retry logic', calls('agent-review.yml')],
  ["The merge gate: the Merger's verdict function", all(calls('agent-merge.yml'), file('docs/qa/escalation-paths.md'))],
  ['A ruleset bypass list naming only the release bot', outside("the `main` ruleset's bypass list, and its history")],
  ['The red-test check on agent-authored pull requests', calls('red-test.yml')],
  ['The watching agent (Overseer)', all(calls('agent-overseer.yml'), file('docs/qa/overseer-playbook.md'))],
  ["The Explorer's sweep", calls('agent-explore.yml')],
  ["The Explorer's telemetry mode", calls('agent-explore-telemetry.yml')],
  ['The issue-opened automation', calls('agent-issue-backstop.yml')],
  ['The filing skill', all(file('skills/file-issue/SKILL.md'), shipped(1156))],
  // The check reaches Kanon only at a release that carries #1349.
  ["The body check in the filing skill's `plan`", all(file('skills/file-issue/SKILL.md'), test('tests/unit/issue-triage-defaults.test.ts'), shipped(1349))],
  ['The shared milestone classifier', all(runs('backlog-feed.mjs'), runs('gate-candidate-exit.mjs'))],
  ['The label guard', runs('label-guard.mjs')],
  ['The re-dispatch sweep', calls('agent-dispatch-sweep.yml')],
  ['The project reconciler and its closure module', calls('agent-lead-reconcile.yml')],
  ["The intake path's single-label test", unbuilt('Kanon has no intake path for untrusted reports, and no test of one')],
  ['The spec guard', runs('spec-guard.mjs')],
  ['The id allocator and its test', runs('spec-ids.mjs')],
  ['The locked-set ratchet', runs('locked-set.mjs')],
  ['The coverage and acceptance-criteria tools', runs('spec-coverage.mjs')],
  ["The brief guard on this repository's briefs", runs('brief-guard.mjs')],
  // #1259's two lane guards reach Kanon only at a release the callers pin that carries it; its
  // third, doctor's finding, at the release the plugin's skill runs.
  ['The pull-request milestone backstop', all(calls('agent-issue-backstop.yml'), shipped(1259))],
  ['`tests/unit/search-scope.test.ts`', test('tests/unit/search-scope.test.ts')],
  // `kanon doctor` runs on a person's machine, through the plugin's doctor skill (#1542).
  ["`kanon doctor`'s `label.github-default` finding", cli('doctor', 'doctor', 1259)],
  ["The brief guard's warning on a person's decision the Lead answered", all(runs('brief-guard.mjs'), shipped(1444))],
  ["The brief guard's tracking-issue check", all(runs('brief-guard.mjs'), shipped(1259))],
  ['The worktree script', unbuilt('Kanon ships no worktree script')],
  ['The ship command', runs('ship-review-scope.mjs')],
  ['The guard on tracked environment files', unbuilt('Kanon ships no such guard')],
  ['The closing-references check', runs('closing-refs.mjs')],
  ['Deploy, production approval and announcement workflows', any(calls('deploy-release.yml'), calls('deploy.yml'))],
  ['The digest jobs', any(all(calls('agent-project-digest.yml'), file('.github/actions/notify/action.yml')), calls('agent-weekly-digest.yml'))],
  ["The observability document's signal guards", file('docs/observability.md')],
  ["The observability document's hand-created-resource check", unbuilt('Kanon ships no check of the hand-created-resource table')],
  ['The workflow-health check', runs('workflow-health.mjs')],
  ['The notification contract and the `notify` job', all(calls('agent-project-digest.yml'), test('tests/unit/notify-guard.test.ts'), test('tests/library/notify-contract.test.ts'))],
  ['The hosted telemetry store: the collector', calls('telemetry-collect.yml')],
  ["The hosted telemetry store's quality columns", all(runs('agent-quality-columns.mjs'), runs('overseer-telemetry.mjs'))],
  ['The fallback-model test and the fallback lists', unbuilt('the checked-output lanes are not yet held to a fallback of the same tier or cheaper; tests/unit/verdict-fallback-model.test.ts holds only the no-fallback half')],
  ['The lint chain runner, the flag guard and the permissions guard', unbuilt('Kanon ships none of the three')],
  ['The path guard', runs('doc-path-guard.mjs')],
  ["The citation guard on Kanon's own `docs/`", all(runs('citation-guard.mjs'), runs('citation-shift.mjs'))],
  ["The capability ledger's watermark reader", all(runs('runtime-bump.mjs'), file('docs/qa/capability-ledger.md'))],
  ['The calibration record and the run-record writer', unbuilt('Kanon ships neither')],
  ["`lane-check`'s exact-pin and Dependabot-entry checks", all(action('lane-check'), file('.github/dependabot.yml'))],
  ['The installer, `kanon init` with `kanon doctor`', outside("a person's machine: `kanon init` and `kanon doctor` run there, not in a workflow")],
  ["Planned guards the rules name but Kanon hasn't built", unbuilt("they are planned, and the rules say so")],
  ['The sign-off delegation record', all(file('docs/qa/sign-off-delegation.md'), file('.github/actions/project-setup/action.yml'))],
  ['The exemptions file', all(file('docs/qa/exemptions.md'), any(runs('brief-guard.mjs'), runs('doc-path-guard.mjs')))],
];

const short = (cell: string) => (cell.length > 70 ? `${cell.slice(0, 70)}…` : cell);

/** Every row whose status the checkout contradicts, and every row or entry the table can't pair. */
export const problems = (root: string, recordText: string, detectors: Array<[string, Detector]>): string[] => {
  const repo = readRepo(root);
  const rows = mechanismRows(recordText);
  const out: string[] = [];
  if (rows.length === 0) return [`${RECORD} has no mechanism table: the check would go blind`];
  for (const [key] of detectors) {
    const n = rows.filter((r) => r.mechanism.startsWith(key)).length;
    if (n !== 1) out.push(`${THIS}: the detector "${key}" matches ${n} rows of ${RECORD}, not one: key it by how exactly one row's Mechanism cell begins`);
  }
  for (const row of rows) {
    const where = `${RECORD}:${row.line} "${short(row.mechanism)}"`;
    const matched = detectors.filter(([key]) => row.mechanism.startsWith(key));
    if (matched.length !== 1) {
      if (matched.length === 0) out.push(`${where} has no detector: add an entry to DETECTORS in ${THIS}, keyed by how its Mechanism cell begins, saying what runs it here`);
      continue;
    }
    const detector = (matched[0] as [string, Detector])[1];
    const installed = row.status.startsWith('installed ');
    if (detector.kind === 'outside') continue;
    if (detector.kind === 'unbuilt') {
      if (installed) out.push(`${where} is marked "${row.status}", but DETECTORS in ${THIS} says it isn't built (${detector.why}): replace that entry with what runs it here, or flip the row to \`not yet installed\``);
      continue;
    }
    const { runs: ran, evidence } = detector.detect(repo);
    if (installed && !ran) out.push(`${where} is marked "${row.status}", but nothing here runs it (looked for ${detector.what}: ${evidence}): flip its status to \`not yet installed\`, or, if it moved, update its entry in DETECTORS in ${THIS}`);
    if (!installed && ran && !(detector.lags === true && row.status === 'not yet installed')) {
      out.push(row.status === 'not applicable'
        ? `${where} is marked "not applicable", but ${evidence}: flip its status to \`installed YYYY-MM-DD\`, the date the change that runs it merged, and remove its \`Mechanism not applicable\` bullet from ## Choices`
        : `${where} is marked "${row.status}", but ${evidence}: flip its status to \`installed YYYY-MM-DD\`, the date the change that runs it merged, and say in the row what runs it`);
    }
  }
  return out;
};

/**
 * WHERE THE RED-TEST CHECK READS ITS CODE AREAS (#1766). The red-test row says which `## Code
 * areas` the verifier at the release Kanon pins judges with. From #1183 it reads the default
 * branch's, never the pull request's (`K-MERGE-17`), and refuses, red, a pull request that changes
 * them; before #1183 it read the pull request's own. Only the pinned release decides, so the row's
 * sentence is read against the CHANGELOG (`shipped`), as a status is: the pin that moves past
 * #1183 fails here, not on a reader of the record.
 */
const RED_TEST_ROW = 'The red-test check on agent-authored pull requests';
const AREAS_FROM_DEFAULT_BRANCH = 1183;
const SAYS_OWN = /the verifier reads the pull request's own `## Code areas`/;
const SAYS_DEFAULT = /the verifier reads `## Code areas` from the default branch/;
const SAYS_REFUSED = /a pull request that changes them is refused, red,/;

export const redTestAreas = (root: string, recordText: string): string[] => {
  const row = mechanismRows(recordText).find((r) => r.mechanism.startsWith(RED_TEST_ROW));
  if (!row) return [`${RECORD} has no row beginning "${RED_TEST_ROW}"`];
  const where = `${RECORD}:${row.line} "${short(row.mechanism)}"`;
  const pin = shipped(AREAS_FROM_DEFAULT_BRANCH);
  const result = pin.kind === 'detect' ? pin.detect(readRepo(root)) : { runs: false, evidence: 'not a detector' };
  const out: string[] = [];
  if (result.runs) {
    if (SAYS_OWN.test(row.mechanism)) out.push(`${where} says the verifier reads the pull request's own \`## Code areas\`, but ${result.evidence}, so it reads the default branch's`);
    if (!SAYS_DEFAULT.test(row.mechanism)) out.push(`${where} must say the verifier reads \`## Code areas\` from the default branch: ${result.evidence}`);
    if (!SAYS_REFUSED.test(row.mechanism)) out.push(`${where} must say a pull request that changes them is refused, red, by the check: ${result.evidence}`);
  } else {
    if (SAYS_DEFAULT.test(row.mechanism)) out.push(`${where} says the verifier reads \`## Code areas\` from the default branch, but ${result.evidence}`);
    if (!SAYS_OWN.test(row.mechanism)) out.push(`${where} must say the verifier reads the pull request's own \`## Code areas\`: ${result.evidence}`);
  }
  return out;
};

describe("Kanon's adoption record says what runs here (K-ADOPT-9, #1236)", () => {
  it("says where the pinned red-test check reads its code areas (#1766)", () => {
    expect(redTestAreas(ROOT, readFileSync(join(ROOT, RECORD), 'utf8'))).toEqual([]);
  });

  it('has a detector for every mechanism row, and every status agrees with the checkout', () => {
    expect(problems(ROOT, readFileSync(join(ROOT, RECORD), 'utf8'), DETECTORS)).toEqual([]);
  });

  it('detects the mechanisms it says run, on this checkout', () => {
    const repo = readRepo(ROOT);
    const detect = (d: Detector) => (d.kind === 'detect' ? d.detect(repo).runs : null);
    expect(detect(calls('agent-review.yml'))).toBe(true);
    expect(detect(runs('workflow-health.mjs'))).toBe(true);
    expect(detect(action('lane-check'))).toBe(true);
    expect(detect(calls('agent-explore.yml'))).toBe(false);
    // The spec guard runs on this repository's specs since #1237, not only on the smoke's fixture.
    expect(detect(runs('spec-guard.mjs'))).toBe(true);
    expect(detect(runs('locked-set.mjs'))).toBe(false);
  });
});

describe('the check fails each way a row can be wrong', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const repo = (files: Record<string, string>): string => {
    const root = mkdtempSync(join(tmpdir(), 'kanon-mechanisms-'));
    dirs.push(root);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), text);
    }
    return root;
  };
  const record = (...rows: string[]) => ['# Adoption record', '', '## Mechanisms', '', '| Mechanism | Rules | Status |', '|---|---|---|', ...rows, '', '## Choices', ''].join('\n');
  const CI = 'on:\n  pull_request:\njobs:\n  guard:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node scripts/label-guard.mjs\n';
  const LANE = 'on:\n  workflow_call:\njobs:\n  run:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node "$KANON/scripts/workflow-health.mjs"\n';
  const CALLER = 'on:\n  schedule:\n    - cron: "0 6 * * *"\njobs:\n  digest:\n    uses: yedeya-labs/kanon/.github/workflows/agent-digest.yml@v0.42.0\n';
  const SMOKE = 'on:\n  pull_request:\njobs:\n  smoke:\n    runs-on: ubuntu-latest\n    steps:\n      - run: node scripts/spec-guard.mjs\n';
  const table: Array<[string, Detector]> = [
    ['The label guard', runs('label-guard.mjs')],
    ['The health check', runs('workflow-health.mjs')],
    ['The spec guard', runs('spec-guard.mjs')],
    ['The sweep', calls('agent-sweep.yml')],
  ];
  const files = {
    '.github/workflows/ci.yml': CI,
    '.github/workflows/agent-digest.yml': LANE,
    '.github/workflows/digest.yml': CALLER,
    '.github/workflows/agent-blocks-smoke.yml': SMOKE,
  };
  const good = record(
    '| The label guard | `K-A-1` | installed 2026-10-21 |',
    '| The health check | `K-A-2` | installed 2026-10-21 |',
    '| The spec guard | `K-A-3` | not yet installed |',
    '| The sweep | `K-A-4` | not applicable |',
  );

  it('passes rows that agree with the workflows, through a pinned caller, and not counting a smoke run', () => {
    expect(problems(repo(files), good, table)).toEqual([]);
  });

  it('names the row to flip to installed when a guard starts running (the second pull request to merge fixes it)', () => {
    const root = repo({ ...files, '.github/workflows/ci.yml': `${CI}      - run: node scripts/spec-guard.mjs\n` });
    expect(problems(root, good, table)).toEqual([
      `${RECORD}:9 "The spec guard" is marked "not yet installed", but .github/workflows/ci.yml runs scripts/spec-guard.mjs: flip its status to \`installed YYYY-MM-DD\`, the date the change that runs it merged, and say in the row what runs it`,
    ]);
  });

  it('names the row to flip to not yet installed when nothing runs it', () => {
    const root = repo({ ...files, '.github/workflows/digest.yml': CALLER.replace('agent-digest.yml', 'agent-other.yml') });
    expect(problems(root, good, table).join('\n')).toMatch(/adoption\.md:8 "The health check" is marked "installed 2026-10-21", but nothing here runs it .*: flip its status to `not yet installed`/);
  });

  it('names a not-applicable row that something runs, and its bullet', () => {
    const root = repo({ ...files, '.github/workflows/sweep.yml': CALLER.replace('agent-digest.yml', 'agent-sweep.yml'), '.github/workflows/agent-sweep.yml': LANE });
    expect(problems(root, good, table).join('\n')).toMatch(/:10 "The sweep" is marked "not applicable", but \.github\/workflows\/sweep\.yml calls agent-sweep\.yml: .*remove its `Mechanism not applicable` bullet/);
  });

  it('fails a row with no detector, and a detector with no row', () => {
    const extra = good.replace('| The sweep |', '| The new guard | `K-A-5` | not yet installed |\n| The sweep |');
    expect(problems(repo(files), extra, table).join('\n')).toMatch(/"The new guard" has no detector: add an entry to DETECTORS/);
    expect(problems(repo(files), good, [...table, ['The gone guard', runs('gone.mjs')]]).join('\n')).toMatch(/the detector "The gone guard" matches 0 rows/);
  });

  describe("a CLI mechanism is dated by the plugin's ref and the skill's npx line, not the lane pin (#1542)", () => {
    const LOG = '# Changelog\n\n## [0.43.0](https://x) (2026-10-28)\n\n* **status:** add kanon inbox ([#1497](https://github.com/yedeya-labs/kanon/issues/1497))\n\n## [0.42.0](https://x) (2026-10-19)\n\n* older\n';
    // 0.44.0 ships #1561, whose skills name their candidate's tag (#1557).
    const LOG44 = LOG.replace('# Changelog\n\n', '# Changelog\n\n## [0.44.0](https://x) (2026-11-04)\n\n* **release:** candidate tag in skills ([#1561](https://github.com/yedeya-labs/kanon/issues/1561))\n\n');
    const LOG45 = LOG44.replace('# Changelog\n\n', '# Changelog\n\n## [0.45.0](https://x) (2026-11-11)\n\n* newer\n\n');
    const settings = (ref: string) => JSON.stringify({ extraKnownMarketplaces: { kanon: { source: { source: 'github', repo: 'yedeya-labs/kanon', ref } } } });
    const readme = (v: string) => `# Kanon\n\n<!-- x-release-please-start-version -->\n\n\`\`\`sh\nclaude plugin marketplace add yedeya-labs/kanon#${v}\n\`\`\`\n\n<!-- x-release-please-end -->\n`;
    const skill = (v: string) => `# Inbox\n\n\`\`\`sh\nnpx --yes --package github:yedeya-labs/kanon#${v} kanon inbox --json\n\`\`\`\n`;
    const config = (extra: string[]) => JSON.stringify({ packages: { '.': { component: 'candidate', 'include-component-in-tag': true, 'tag-separator': '-', 'extra-files': [...extra, { type: 'json', path: '.claude/settings.json', jsonpath: '$.extraKnownMarketplaces.kanon.source.ref' }] } } });
    // `main` once #1561 merges, in candidate-v0.43.0's soak: the checkout's skill names the
    // candidate's tag, but the plugin at the ref, tagged before #1561, still names v0.43.0.
    const soak43 = {
      ...files,
      // The lane callers pin the candidate, which ships #1497: the old detector read only this.
      '.github/workflows/digest.yml': CALLER.replace('@v0.42.0', '@candidate-v0.43.0'),
      'CHANGELOG.md': LOG,
      '.claude/settings.json': settings('candidate-v0.43.0'),
      'skills/inbox/SKILL.md': skill('candidate-v0.43.0'),
      'README.md': readme('v0.42.0'),
      'release-please-config.json': config(['skills/inbox/SKILL.md']),
    };
    // The release PR of 0.44.0, and `main` after it merges: the ref ships #1561 now.
    const soak = { ...soak43, 'CHANGELOG.md': LOG44, '.claude/settings.json': settings('candidate-v0.44.0'), 'skills/inbox/SKILL.md': skill('candidate-v0.44.0') };
    // The promotion's docs PR moves only the README.
    const docsPR = { ...soak, 'README.md': readme('v0.44.0') };
    // The next release PR moves the npx line, the ref and the CHANGELOG, but not the README.
    const releasePR = { ...docsPR, 'CHANGELOG.md': LOG45, '.claude/settings.json': settings('candidate-v0.45.0'), 'skills/inbox/SKILL.md': skill('candidate-v0.45.0') };
    // Before #1557 the release commit wrote the stable `vX.Y.Z`, which exists only from the promotion.
    const stableNpx = (state: Record<string, string>) => ({ ...state, 'skills/inbox/SKILL.md': state['skills/inbox/SKILL.md']!.replace('#candidate-v', '#v') });
    // Release mechanics that stop moving the skill.
    const unmoved = { ...stableNpx(soak), 'release-please-config.json': config([]) };
    const inbox: Array<[string, Detector]> = [...table, ['`kanon inbox`', cli('inbox', 'inbox', 1497)]];
    const rows = (status: string) => good.replace('| The sweep |', `| \`kanon inbox\` and the inbox skill | \`K-A-5\` | ${status} |\n| The sweep |`);
    const ran = (state: Record<string, string>) => { const d = cli('inbox', 'inbox', 1497); return d.kind === 'detect' && d.detect(readRepo(repo(state))).runs; };

    it("doesn't run while the plugin's ref was tagged before #1561, whatever the checkout's skill names (#1557)", () => {
      expect(ran(soak43)).toBe(false);
      expect(problems(repo(soak43), rows('installed 2026-10-28'), inbox).join('\n')).toMatch(/is marked "installed 2026-10-28", but nothing here runs it .*the CHANGELOG lists #1561 at no release up to 0\.43\.0, the plugin's ref/);
      expect(problems(repo(soak43), rows('not yet installed'), inbox)).toEqual([]);
    });

    it("runs from the cut of the first candidate whose ref ships #1561, and passes an installed row there", () => {
      expect(ran(soak)).toBe(true);
      expect(problems(repo(soak), rows('installed 2026-11-04'), inbox)).toEqual([]);
    });

    it("is one-sided: a row still marked not yet installed passes while it runs, so the release PR that starts it stays green", () => {
      for (const [name, state] of Object.entries({ soak, docsPR, releasePR })) {
        expect([name, ran(state)]).toEqual([name, true]);
        expect([name, problems(repo(state), rows('installed 2026-11-04'), inbox)]).toEqual([name, []]);
        expect([name, problems(repo(state), rows('not yet installed'), inbox)]).toEqual([name, []]);
      }
      // The real inbox row joins the CLI with its library test (`all`), and lags as the CLI does.
      const joined: Array<[string, Detector]> = [...table, ['`kanon inbox`', all(runs('label-guard.mjs'), cli('inbox', 'inbox', 1497))]];
      expect(problems(repo(soak), rows('not yet installed'), joined)).toEqual([]);
      expect(problems(repo(soak43), rows('installed 2026-10-28'), joined).join('\n')).toMatch(/#1561 at no release up to 0\.43\.0/);
      // Only `not yet installed` lags: a row marked not applicable that runs still fails.
      expect(problems(repo(soak), rows('not applicable'), inbox).join('\n')).toMatch(/is marked "not applicable", but the plugin's ref \(candidate-v0\.44\.0\) ships #1497/);
      // And only the CLI rows lag: another detector that runs still names the row to flip.
      const lagless: Array<[string, Detector]> = [...table, ['`kanon inbox`', { ...cli('inbox', 'inbox', 1497), lags: false } as Detector]];
      expect(problems(repo(soak), rows('not yet installed'), lagless).join('\n')).toMatch(/is marked "not yet installed", but the plugin's ref .*: flip its status to `installed YYYY-MM-DD`/);
    });

    it("fails an installed row while the release commit writes a stable tag it doesn't cut, as before #1557", () => {
      const lanePin = shipped(1497);
      expect(lanePin.kind === 'detect' && lanePin.detect(readRepo(repo(stableNpx(soak)))).runs).toBe(true);
      for (const [name, state] of Object.entries({ soak, docsPR, releasePR })) {
        expect([name, problems(repo(stableNpx(state)), rows('installed 2026-10-31'), inbox).join('\n')]).toEqual([name, expect.stringMatching(/is marked "installed 2026-10-31", but nothing here runs it .*release-please-config\.json's extra-files moves skills\/inbox's npx line, and each release commit is tagged candidate-vX\.Y\.Z, but the line names v0\.4[45]\.0, a tag release-please doesn't cut/)]);
        expect([name, problems(repo(stableNpx(state)), rows('not yet installed'), inbox)]).toEqual([name, []]);
      }
    });

    it("once release-please stops moving the skill, dates a stable npx by the README's stable tag, and a candidate one not at all", () => {
      expect(problems(repo(unmoved), rows('installed 2026-10-31'), inbox).join('\n')).toMatch(/skills\/inbox's npx line runs v0\.44\.0, not tagged yet: the README's install command names v0\.42\.0/);
      expect(problems(repo(unmoved), rows('not yet installed'), inbox)).toEqual([]);
      const promoted = { ...unmoved, 'README.md': readme('v0.44.0') };
      expect(ran(promoted)).toBe(true);
      expect(problems(repo(promoted), rows('installed 2026-11-11'), inbox)).toEqual([]);
      const candidate = { ...promoted, 'skills/inbox/SKILL.md': skill('candidate-v0.44.0') };
      expect(problems(repo(candidate), rows('installed 2026-11-11'), inbox).join('\n')).toMatch(/skills\/inbox's npx line runs candidate-v0\.44\.0, and nothing here says that tag is cut/);
    });

    it("fails an installed row when the plugin's ref, or the npx line's release, doesn't ship the change", () => {
      expect(problems(repo({ ...soak, '.claude/settings.json': settings('v0.42.0') }), rows('installed 2026-11-04'), inbox).join('\n')).toMatch(/at no release up to 0\.42\.0, the plugin's ref/);
      expect(problems(repo({ ...soak, 'skills/inbox/SKILL.md': skill('candidate-v0.42.0') }), rows('installed 2026-11-04'), inbox).join('\n')).toMatch(/at no release up to 0\.42\.0, the one skills\/inbox's npx line runs/);
      expect(problems(repo({ ...soak, '.claude/settings.json': '{}' }), rows('installed 2026-11-04'), inbox).join('\n')).toMatch(/declares Kanon's plugin at no release/);
    });
  });

  describe('the red-test row says where the pinned verifier reads its code areas (#1766)', () => {
    const LOG = '# Changelog\n\n## [0.43.0](https://x) (2026-10-28)\n\n* **red-test:** default branch ([#1183](https://github.com/yedeya-labs/kanon/issues/1183))\n\n## [0.42.0](https://x) (2026-10-19)\n\n* older\n';
    const pinned = (v: string) => ({ ...files, 'CHANGELOG.md': LOG, '.github/workflows/digest.yml': CALLER.replace('@v0.42.0', `@${v}`) });
    const head = `| ${RED_TEST_ROW}, called by \`red-test-check.yml\` at a released version.`;
    const own = record(`${head} At the release Kanon pins, the verifier reads the pull request's own \`## Code areas\`, and a pull request that changes them is held (\`K-MERGE-4\`). | \`K-MERGE-13\` | installed 2026-10-21 |`);
    const fromDefault = record(`${head} At the release Kanon pins, the verifier reads \`## Code areas\` from the default branch, never from the pull request, and a pull request that changes them is refused, red, by the check. | \`K-MERGE-13\` | installed 2026-10-21 |`);

    it('fails the old sentence once the pin ships #1183, and passes the new one', () => {
      const root = repo(pinned('candidate-v0.43.0'));
      expect(redTestAreas(root, own).join('\n')).toMatch(/says the verifier reads the pull request's own `## Code areas`, but the CHANGELOG lists #1183 at or below 0\.43\.0/);
      expect(redTestAreas(root, fromDefault)).toEqual([]);
      // Dropping the refusal is drift too.
      expect(redTestAreas(root, fromDefault.replace('is refused, red,', 'is held')).join('\n')).toMatch(/must say a pull request that changes them is refused, red/);
      // So is keeping the refusal but dropping where the areas come from.
      const unsourced = fromDefault.replace(' from the default branch, never from the pull request,', '');
      expect(redTestAreas(root, unsourced)).toEqual([expect.stringMatching(/must say the verifier reads `## Code areas` from the default branch: the CHANGELOG lists #1183 at or below 0\.43\.0/)]);
    });

    it('fails the new sentence while the pin predates #1183, and passes the old one', () => {
      const root = repo(pinned('v0.42.0'));
      expect(redTestAreas(root, fromDefault).join('\n')).toMatch(/says the verifier reads `## Code areas` from the default branch, but the CHANGELOG lists #1183 at no release up to 0\.42\.0/);
      expect(redTestAreas(root, own)).toEqual([]);
      // A row that says neither is drift too.
      const unsourced = own.replace(" the pull request's own `## Code areas`", ' `## Code areas`');
      expect(redTestAreas(root, unsourced)).toEqual([expect.stringMatching(/must say the verifier reads the pull request's own `## Code areas`: the CHANGELOG lists #1183 at no release up to 0\.42\.0/)]);
    });

    it('fails a record with no red-test row', () => {
      expect(redTestAreas(repo(pinned('candidate-v0.43.0')), good)).toEqual([`${RECORD} has no row beginning "${RED_TEST_ROW}"`]);
    });
  });

  it('fails an installed row whose detector says it is not built', () => {
    expect(problems(repo(files), good, table.map(([k, d]): [string, Detector] => [k, k === 'The label guard' ? unbuilt('not yet written') : d])).join('\n')).toMatch(/"The label guard" is marked "installed 2026-10-21", but DETECTORS .* says it isn't built \(not yet written\)/);
  });
});
