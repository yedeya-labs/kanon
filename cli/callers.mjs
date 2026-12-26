// The files `kanon init` writes into an adopter's `.github/` (plan 0005 §5.4, step 3): a caller per
// chosen lane, the `apps-check` caller, `lane-check` in CI, the Dependabot entry and a starting
// project-setup hook, every Kanon reference pinned to one release.
//
// WHAT A CALLER MAPS, GRANTS AND PASSES IS READ FROM THE LANE, through `requirements.json` (the
// requirements file the release ships, built from the lanes and held to them by
// tests/unit/requirements.test.ts), never restated here. What this file holds is the one thing a
// lane can't declare: its caller's triggers (docs/lanes.md, "Which lanes are available"), with
// a name for the caller and a cadence for each schedule. tests/unit/kanon-init-callers-apps.test.ts
// holds TRIGGERS to that table, event by event, and runs `lane-check` on a caller written for
// every lane, which catches a dispatch input the lane doesn't declare and a lane with no template.
//
// Node built-ins only: this runs from a Kanon checkout or through `npx`, with no install.

import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { parseYaml } from './workflow-yaml.mjs';

/**
 * @typedef {{ type: string, description: string }} LaneInput
 * @typedef {{ identities: string[], secrets: string[], inputs: Record<string, LaneInput>, grant: Record<string, string>,
 *   reads: string[], readsWorkflows: string[], hooks: string[], qaStore?: boolean, callerName?: string, callerJob?: string, callerRunNameEndsWith?: string,
 *   optionalSecrets?: string[], optionalVariables?: string[], claude?: string[], turns?: { default: number, ceiling: number }, setupHook?: boolean }} Lane
 * @typedef {{ name: string, permissions: Record<string, string> }} RoleIdentity
 * @typedef {{ name: string, roles: string[], permissions: Record<string, string> }} AppIdentity
 * @typedef {{ lanes: Record<string, Lane>, hook: { path: string, inputs: string[] },
 *   identities: { roles: Record<string, RoleIdentity>, apps: Record<string, AppIdentity> }, labels: string[],
 *   declarations?: Record<string, { baseline: boolean, requiredSections: string[] }>,
 *   release?: { dcoExemptsReleaser?: boolean }, actions?: string[], catalogue?: Catalogue, features?: Feature[],
 *   telemetry?: { collector: string, variables: string[], grant?: Record<string, string>, token?: boolean, inputs?: string[] }, qaStore?: { hook: string, secrets: string[], secretsOnly?: boolean } }} Requirements
 * @typedef {{ name: string, group: string, does: string, needs: string[], cost: string, minutes: string, recommend: 'always' | string[], when: string, mergeQueue?: string, requires?: string[] }} CatalogueEntry
 * @typedef {{ groups: Array<{ id: string, title: string, header: string }>, lanes: Record<string, CatalogueEntry> }} Catalogue
 * @typedef {{ feature: string, title: string, does: string, lanes: string[],
 *   conditional: Record<string, { hook?: string, secret?: string, condition: string }>, leftOut?: Record<string, string>,
 *   apps: string[], steps: string[] }} Feature
 */

/** The requirements file of the Kanon tree this runs from. @returns {Requirements} */
export const loadRequirements = () => JSON.parse(readFileSync(new URL('../requirements.json', import.meta.url), 'utf8'));

/** The release this Kanon tree is, `v<package.json version>`: what `init` pins, or its candidate (`releasePin`). */
export const kanonRelease = () => `v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version}`;

/** Kanon's repository, which holds its release tags and every workflow a caller calls. */
const KANON = 'yedeya-labs/kanon';

/**
 * The tag `init` pins every reference to (plan 0012 decision 5, `CLI-1`): the release this tree
 * is, `vX.Y.Z`, when that tag exists on Kanon; else its candidate, `candidate-vX.Y.Z`, the same
 * code before it is promoted (plan 0009), when that tag exists; else none. A tree run from a
 * candidate's commit carries the version it will be promoted to, a tag that doesn't exist yet,
 * so pinning `vX.Y.Z` there would write callers that call nothing. Each tag is looked for with
 * `gh api`, as everything `init` reads from GitHub: a 404 says it is absent. A token GitHub
 * refuses on Kanon's repository (401 or 403) is not a reason to stop (#1551): an organisation
 * can refuse a fine-grained token by its policy, such as one whose lifetime is over 366 days,
 * while it works on the person's own repository. Kanon's repository is public, so the tag is
 * then read anonymously, with `git ls-remote` and no credential (`anonymous`). Any other failure,
 * or an anonymous read that fails too, leaves it unknown, so `init` refuses rather than guess.
 * @param {(args: string[]) => Promise<{ status: number | null, stdout: string, stderr: string }>} gh
 * @param {string} release `vX.Y.Z`, as `kanonRelease` names it
 * @param {((args: string[]) => { status: number | null, stdout: string, stderr: string }) | null} [git] runs `git`, for the anonymous read; null reads through `gh` alone
 * @returns {Promise<{ pin: string, refusal: null } | { pin: null, refusal: string }>}
 */
export const releasePin = async (gh, release, git = null) => {
  const tags = [release, `candidate-${release}`];
  for (const tag of tags) {
    const r = await gh(['api', `repos/${KANON}/git/ref/tags/${encodeURIComponent(tag)}`, '--jq', '.ref']);
    if (r.status === 0) return { pin: tag, refusal: null };
    if (/HTTP 404|Not Found/i.test(r.stderr)) continue;
    const why = r.stderr.trim() || `exit ${r.status}`;
    if (git && /HTTP 40[13]\b/.test(r.stderr)) {
      const a = anonymousTag(git, tag);
      if (a.found === true) return { pin: tag, refusal: null };
      if (a.found === false) continue;
      return { pin: null, refusal: `could not tell whether ${KANON} has the tag ${tag}: GitHub refused the token (${why}), and reading it anonymously failed too (${a.why}), so it can't tell which release to pin. Nothing was changed.` };
    }
    return { pin: null, refusal: `could not tell whether ${KANON} has the tag ${tag} (${why}), so it can't tell which release to pin. Nothing was changed.` };
  }
  return {
    pin: null,
    refusal: `this is Kanon ${release}, and ${KANON} has neither the tag ${tags[0]} nor ${tags[1]}, so every reference init would write would call a release that doesn't exist. Run the init of a Kanon release or candidate tag, as docs/install.md runs it. Nothing was changed.`,
  };
};

/**
 * Whether Kanon's public repository has the tag, read with no credential at all: `git ls-remote`
 * over HTTPS with every credential helper turned off, so neither the person's token nor `gh`'s
 * login is sent. `--exit-code` exits 2 when no ref matches. `found` is null when git failed.
 * @param {(args: string[]) => { status: number | null, stdout: string, stderr: string }} git @param {string} tag
 * @returns {{ found: boolean | null, why: string }}
 */
export const anonymousTag = (git, tag) => {
  const r = git(['-c', 'credential.helper=', 'ls-remote', '--exit-code', '--tags', '--refs', `https://github.com/${KANON}.git`, `refs/tags/${tag}`]);
  if (r.status === 0) return { found: r.stdout.includes(`refs/tags/${tag}`), why: '' };
  if (r.status === 2) return { found: false, why: '' };
  return { found: null, why: r.stderr.trim() || `git ls-remote exited ${r.status}` };
};

/**
 * Each lane's caller: its `name`, its job's id, and its triggers. `dispatch` lists the
 * `workflow_dispatch` inputs, each the lane's own input passed through by name, `true` when a
 * dispatch must give it. `ci` adds a `workflow_run` of the adopter's CI (`'default'` limits it to
 * the default branch); `schedule` is the cron the caller suggests, which the adopter may change.
 * `pinMoved` adds the Overseer's runtime-version trigger (kanon#423, #1913): a `workflow_run` of
 * `overseerTriggerFile`'s workflow, which runs on a push to the default branch that changed this
 * caller file, the one place the adopter's agent runtime moves (it is pinned per Kanon release).
 * The lane audits on it only when the runtime changed and the adoption record turns the capability
 * watch on (kanon#477), so it costs two short jobs on any other Kanon upgrade. `deployRun` (plan 0010 D8) is a `workflow_run` of
 * the deploy lane's caller, by its name, `DEPLOY_CALLER_NAME`, on every conclusion: the lane acts
 * on a failure only. Such a caller has no `workflow_dispatch`, since the lane reads the failed run
 * from the event and a dispatch carries none. `reask` (kanon#813, #833) is a `workflow_run` of the
 * callers of the lanes it lists, by their names here, or by the names of the callers the
 * repository already has (`callerFile`'s `names`, #1023), on every conclusion: the dispatch sweep and
 * the reconciler recover those lanes' runs, so a real run of one asks for them besides the
 * schedule (docs/lanes.md, "Schedules are best effort"). The lane admits no run that skipped and
 * none of its own caller, and acts only when it hasn't inside its window. `release` (kanon#1190) is a
 * `release` of the repository, `published` only: a stable release and a pre-release alike, never a draft.
 * `comments` (kanon#1649) is an `issue_comment` of the types it lists: a reply on an issue, which the
 * implement lane acts on only as a reply to the Implementer's scope-first bail, restarting the run.
 * `openers` (kanon#1427) adds the callers of the lanes it lists, named as `reask` names them, to the
 * `ci` trigger's `workflow_run`: a pull request one of them opens may already conflict, and the merges
 * that made it conflict started the lane before it existed. The lane admits no run that skipped.
 * @type {Record<string, { name: string, job: string, dispatch: Record<string, boolean>, issues?: string[], comments?: string[], pr?: string[], prTarget?: string[], review?: boolean, ci?: 'any' | 'default', openers?: string[], schedule?: string, pinMoved?: boolean, deployRun?: boolean, reask?: string[], release?: boolean }>}
 */
export const TRIGGERS = {
  'agent-triage': { name: 'Triage (Implementer)', job: 'triage', issues: ['labeled'], dispatch: { issue_number: true } },
  'agent-implement': { name: 'Implement (Implementer)', job: 'implement', issues: ['labeled'], comments: ['created'], dispatch: { issue_number: true } },
  'agent-implement-revise': { name: 'Implement (Implementer) — revise', job: 'revise', review: true, pr: ['labeled'], dispatch: { pr_number: true, reset: false } },
  'agent-lead-revise': { name: 'Lead (Lead) — revise', job: 'revise', review: true, pr: ['labeled'], dispatch: { pr_number: true, reset: false } },
  'agent-merge-reconcile': { name: 'Merge Reconcile (Reviewer)', job: 'reconcile', pr: ['closed'], review: true, dispatch: { pr_number: true } },
  'agent-review': { name: 'Review (Reviewer)', job: 'review', ci: 'any', prTarget: ['opened', 'labeled', 'ready_for_review'], dispatch: { pr_number: true } },
  'agent-verify-acs': { name: 'Verify acceptance criteria (Explorer)', job: 'verify', issues: ['labeled'], dispatch: { project: false, ref: false } },
  'agent-lead': { name: 'Lead (Lead) — brief', job: 'brief', dispatch: { mandate: true, context: true } },
  'agent-lead-split': { name: 'Lead (Lead) — split', job: 'split', issues: ['labeled'], dispatch: { issue: true } },
  'agent-rebase': { name: 'Rebase (Implementer)', job: 'rebase', ci: 'default', openers: ['agent-implement', 'agent-triage'], schedule: '17 5 * * *', dispatch: { pr_number: false } },
  'agent-lead-reconcile': { name: 'Lead (Lead) — reconcile', job: 'reconcile', pr: ['closed'], issues: ['closed'], schedule: '7 * * * *', dispatch: { project: false, apply: false },
    reask: ['agent-review', 'agent-implement-revise', 'agent-lead-revise', 'agent-implement'] },
  'agent-merge': { name: 'Merge (Merger)', job: 'merge', review: true, ci: 'default', schedule: '37 * * * *', dispatch: { pr_number: false, apply: false } },
  'agent-project-digest': { name: 'Daily project digest', job: 'digest', schedule: '0 7 * * *', dispatch: { dry_run: false } },
  'agent-weekly-digest': { name: 'Weekly digest', job: 'digest', schedule: '0 8 * * 1', dispatch: { week_end: false, dry_run: false } },
  'agent-explore': { name: 'Explore (Explorer)', job: 'explore', schedule: '0 3 * * *', dispatch: { tier: false } },
  'agent-dispatch-sweep': { name: 'Dispatch sweep (Lead)', job: 'sweep', schedule: '30 4 * * *', dispatch: { apply: false }, reask: ['agent-implement', 'agent-triage'] },
  'agent-issue-backstop': { name: 'Issue backstop (Lead)', job: 'backstop', issues: ['opened'], prTarget: ['milestoned'], dispatch: { issue_number: true, apply: false } },
  'agent-code-audit': { name: 'Code audit (Explorer)', job: 'audit', schedule: '30 7 */3 * *', dispatch: {} },
  'agent-explore-telemetry': { name: 'Explore the telemetry (Explorer)', job: 'explore', schedule: '30 6 * * 2', dispatch: {} },
  'agent-overseer': { name: 'Overseer (Overseer)', job: 'oversee', schedule: '0 6 * * 1', dispatch: {}, pinMoved: true },
  'agent-deploy-diagnose': { name: 'Deploy diagnose (Explorer)', job: 'diagnose', deployRun: true, dispatch: {} },
  'agent-release-announce': { name: 'Release announcement', job: 'announce', release: true, dispatch: { tag: true, dry_run: false } },
  'agent-upgrade': { name: 'Upgrade (Lead)', job: 'upgrade', schedule: '50 4 * * *', dispatch: { apply: false } },
};

/** The deploy lane's caller's `name:`, which `kanon init` writes and the diagnose lane's caller follows by it. */
export const DEPLOY_CALLER_NAME = 'Deploy';

/** The workflow that starts the Overseer's runtime-version trigger, and its `name:` (kanon#1913). */
export const OVERSEER_TRIGGER_PATH = '.github/workflows/overseer-trigger.yml';
export const OVERSEER_TRIGGER_NAME = 'Overseer trigger';

/**
 * The workflow a push to the default branch that changes the Overseer's caller starts, and whose
 * finished run starts the lane (kanon#1913). A `push` can't start the lane itself: claude-code-action
 * refuses that event. It holds no permission and no secret, checks out nothing, and hands the lane
 * nothing: the lane's gate reads from GitHub who merged.
 * @param {string} defaultBranch @param {string} caller the Overseer's caller, by its path
 */
export const overseerTriggerFile = (defaultBranch, caller) => `${[
  "# Starts the Overseer's caller when a merge changes it, such as one that moves its Kanon pin",
  '# (docs/lanes.md, "The Overseer"). It does nothing but run: the caller follows its completion, by',
  '# the name below.',
  `name: ${yamlScalar(OVERSEER_TRIGGER_NAME)}`, '',
  'on:', '  push:', `    branches: [${yamlScalar(defaultBranch)}]`, '    paths:', `      - ${caller}`, '',
  'permissions: {}', '',
  'jobs:', '  caller-changed:', '    runs-on: ubuntu-latest', '    timeout-minutes: 5', '    steps:', "      - run: echo \"The Overseer's caller changed.\"",
].join('\n')}\n`;

/**
 * The Claude credential each answer of `kanon init --claude-auth` maps (plan 0009 §9, §10): the
 * subscription's token, made with `claude setup-token`, or an API key from the Claude Console.
 * A model lane declares both under its `# ONE OF SECRETS:` marker, `requirements.json`'s `claude`,
 * and its caller maps exactly one.
 * @type {Record<'subscription' | 'api-key', string>}
 */
export const CLAUDE_SECRETS = { subscription: 'CLAUDE_CODE_OAUTH_TOKEN', 'api-key': 'ANTHROPIC_API_KEY' };

/**
 * The secrets a lane's caller maps: the lane's `secrets`, with its Claude pair (`claude`) as the
 * one credential `claudeAuth` names, in the place the pair's first name held, and never both. A
 * lane that runs no model has no pair, and maps its secrets as they are.
 * @param {Lane} spec @param {'subscription' | 'api-key'} [claudeAuth]
 */
export const callerSecrets = (spec, claudeAuth = 'subscription') => {
  const pair = spec.claude ?? [];
  if (!pair.length) return spec.secrets;
  const chosen = CLAUDE_SECRETS[claudeAuth];
  if (!chosen || !pair.includes(chosen)) throw new Error(`the lane's Claude pair (${pair.join(', ')}) has no ${chosen ?? claudeAuth}`);
  const at = spec.secrets.findIndex((n) => pair.includes(n));
  const rest = spec.secrets.filter((n) => !pair.includes(n));
  rest.splice(at < 0 ? 0 : at, 0, chosen);
  return rest;
};

/** A YAML scalar, double-quoted when plain would be read as something else. @param {string} s */
export const yamlScalar = (s) => (/^[A-Za-z0-9_][A-Za-z0-9_ ./()—-]*$/.test(s) && !/[ ]$/.test(s) ? s : JSON.stringify(s));
const y = yamlScalar;

/**
 * One lane's caller, as `lane-check` holds it: `name` (and `run-name` when the lane asks), `on`,
 * `permissions` and one job that passes its inputs through, maps exactly the lane's secrets and
 * names the lane at `release`. Of a model lane's Claude pair it maps the one `claudeAuth` names
 * (plan 0009 §10), the subscription's token unless it says the API key.
 * @param {string} lane the lane's file name without `.yml` @param {Lane} spec
 * @param {{ release: string, ciName: string, defaultBranch: string, claudeAuth?: 'subscription' | 'api-key', names?: Map<string, string> }} o
 *   `names`: the `name:` of each lane's caller the repository already has, by lane, which the
 *   re-ask names in place of the template's (#1023): a covered caller named otherwise is never
 *   matched by the template's name, and its re-ask would never fire
 */
export const callerFile = (lane, spec, { release, ciName, defaultBranch, claudeAuth = 'subscription', names = new Map() }) => {
  const t = TRIGGERS[lane];
  if (!t) throw new Error(`no caller template for the lane ${lane}: add its triggers to TRIGGERS in cli/callers.mjs`);
  if ([t.ci, t.deployRun, t.reask, t.pinMoved].filter(Boolean).length > 1) throw new Error(`the caller template of ${lane} writes \`workflow_run\` twice`);
  const out = [`# The caller of Kanon's ${lane} lane, written by \`kanon init\` (docs/lanes.md). The triggers are yours;`, '# the rest is the lane\'s, and `lane-check` holds this file to it.'];
  out.push(`name: ${y(spec.callerName ?? t.name)}`, '');
  if (spec.callerRunNameEndsWith) out.push(`run-name: ${t.name.split(' ')[0]} ${spec.callerRunNameEndsWith}`, '');
  out.push('on:');
  /** A covered lane's caller, by the name the repository already gives it, else the template's. @param {string} l */
  const callerName = (l) => {
    const covered = TRIGGERS[l];
    if (!covered) throw new Error(`the caller template of ${lane} names ${l}, which has no caller template`);
    return y(names.get(l) ?? covered.name);
  };
  if (t.ci) {
    if (t.openers) out.push('  # CI, and a run of a lane that opens a pull request, which may conflict already (docs/lanes.md).');
    out.push('  workflow_run:', `    workflows: [${[y(ciName), ...(t.openers ?? []).map(callerName)].join(', ')}]`, '    types: [completed]');
    if (t.ci === 'default') out.push(`    branches: [${y(defaultBranch)}]`);
  }
  if (t.deployRun) {
    out.push("  # A run of the deploy lane's caller, by its name. The lane diagnoses a failed one only.",
      '  workflow_run:', `    workflows: [${y(DEPLOY_CALLER_NAME)}]`, '    types: [completed]');
  }
  if (t.review) out.push('  pull_request_review:', '    types: [submitted]');
  if (t.pr) out.push('  pull_request:', `    types: [${t.pr.join(', ')}]`);
  if (t.prTarget) out.push('  pull_request_target:', `    types: [${t.prTarget.join(', ')}]`);
  if (t.issues) out.push('  issues:', `    types: [${t.issues.join(', ')}]`);
  if (t.comments) {
    out.push('  # A reply to the Implementer\'s scope-first bail restarts the run; the lane turns every other', '  # comment away before a runner starts (docs/lanes.md).',
      '  issue_comment:', `    types: [${t.comments.join(', ')}]`);
  }
  if (t.release) out.push('  release:', '    types: [published]');
  if (t.schedule) out.push('  schedule:', `    - cron: "${t.schedule}"`);
  if (t.reask) {
    out.push('  # The re-ask: a real run of a lane this one recovers asks for it too, since a schedule runs late',
      '  # and drops ticks. The lane admits no run that skipped and none of this caller (docs/lanes.md).',
      '  workflow_run:', `    workflows: [${t.reask.map(callerName).join(', ')}]`, '    types: [completed]');
  }
  // A RAISED TURN LIMIT IS A DISPATCH INPUT, NEVER A SETTING (kanon#891; ADR 0005 §2, amended
  // 2026-10-15): a lane whose limit can be raised (`turns`) gets `max_turns` and the `reason` it
  // needs on its dispatch, both optional, passed through, so a person raises it for one run.
  const dispatch = [...Object.entries(t.dispatch), ...(spec.turns && !t.deployRun ? /** @type {Array<[string, boolean]>} */ ([['max_turns', false], ['reason', false]]) : [])];
  // No dispatch for a `deployRun` lane: it reads the failed run from the event.
  if (!dispatch.length) { if (!t.deployRun) out.push('  workflow_dispatch:'); }
  else {
    out.push('  workflow_dispatch:', '    inputs:');
    for (const [k, required] of dispatch) {
      const input = spec.inputs[k];
      if (!input) throw new Error(`the caller template of ${lane} passes "${k}", which the lane does not declare`);
      out.push(`      ${k}:`, `        description: ${JSON.stringify(input.description)}`, `        required: ${required}`);
      if (input.type === 'boolean') out.push('        type: boolean', '        default: false');
    }
  }
  if (t.pinMoved) {
    out.push(`  # The runtime-version trigger: a run of ${OVERSEER_TRIGGER_PATH}, which a merged`,
      '  # pull request that moves this file\'s Kanon pin starts. It audits',
      '  # only where docs/qa/adoption.md turns the capability watch on, under ## Choices:',
      '  # `- **Capability watch:** `on``. Off, Kanon\'s default, it runs a short gate job and skips (kanon#477).',
      '  workflow_run:', `    workflows: [${y(OVERSEER_TRIGGER_NAME)}]`, '    types: [completed]', `    branches: [${y(defaultBranch)}]`);
  }
  out.push('', 'permissions:');
  for (const [k, v] of Object.entries(spec.grant)) out.push(`  ${k}: ${v}`);
  out.push('', 'jobs:', `  ${spec.callerJob ?? t.job}:`, `    uses: yedeya-labs/kanon/.github/workflows/${lane}.yml@${release}`);
  if (dispatch.length) {
    out.push('    with:');
    for (const [k] of dispatch) out.push(`      ${k}: \${{ inputs.${k} }}`);
  }
  out.push('    secrets:');
  // App secrets first, then the others, as docs/lanes.md writes them.
  const mapped = callerSecrets(spec, claudeAuth);
  const secrets = [...mapped.filter((s) => /_APP_(ID|PRIVATE_KEY)$/.test(s)), ...mapped.filter((s) => !/_APP_(ID|PRIVATE_KEY)$/.test(s))];
  for (const s of secrets) out.push(`      ${s}: \${{ secrets.${s} }}`);
  return `${out.join('\n')}\n`;
};

/** An event's `types:`, as a list, or `null` when it gives none. @param {unknown} v @returns {string[] | null} */
const typesOf = (v) => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.map(String) : null);
/** @param {unknown} v @returns {v is Record<string, any>} */
const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The activity types a caller's events lack that the caller `kanon init` writes for its lane gives
 * them (#1652), such as the review caller's `ready_for_review` on `pull_request_target`. A caller
 * written before the template gained a type keeps its old list, because an upgrade only moves the
 * pin, and the lane then never hears of that activity. READ FROM THE CALLER `callerFile` WRITES,
 * never listed here, so a type the template gains later is checked too; `doctor` and `lane-check`
 * report what this returns. An event the caller takes with a `types:` list is compared type by
 * type; one it takes with GitHub's default types (no list) is the caller's choice, and isn't. An
 * event the template writes and the caller doesn't take at all is reported whole, `absent`, with
 * every type the template lists (kanon#1649: a caller written before the implement lane's
 * `issue_comment` has none). None when the lane has no caller template, or the template can't be
 * written for it.
 * @param {string} lane @param {Lane} spec @param {unknown} on the caller's `on:`
 * @returns {Array<{ event: string, have: string[], missing: string[], absent?: true }>}
 */
export const missingEventTypes = (lane, spec, on) => {
  if (!TRIGGERS[lane] || !isMap(on)) return [];
  /** @type {unknown} */
  let written;
  try {
    written = parseYaml(callerFile(lane, spec, { release: 'v0.0.0', ciName: 'CI', defaultBranch: 'main' }));
  } catch {
    return [];
  }
  if (!isMap(written) || !isMap(written.on)) return [];
  /** @type {Array<{ event: string, have: string[], missing: string[], absent?: true }>} */
  const gaps = [];
  for (const [event, trigger] of Object.entries(written.on)) {
    const want = isMap(trigger) ? typesOf(trigger.types) : null;
    if (!want) continue;
    if (!Object.hasOwn(on, event)) {
      // A missing `workflow_run` is `caller.workflow-run-missing`'s, which names the workflows (#1461).
      if (event !== 'workflow_run') gaps.push({ event, have: [], missing: want, absent: true });
      continue;
    }
    const have = isMap(on[event]) ? typesOf(on[event].types) : null;
    if (!have) continue;
    const missing = want.filter((x) => !have.includes(x));
    if (missing.length) gaps.push({ event, have, missing });
  }
  return gaps;
};

/** Where `init` writes the telemetry collector's caller: Kanon's own caller's name (docs/telemetry.md). */
export const TELEMETRY_CALLER_PATH = '.github/workflows/telemetry.yml';

/**
 * The caller of Kanon's telemetry collector, exactly as docs/telemetry.md's "The caller" gives it
 * (tests/unit/kanon-init.test.ts holds the two byte for byte), pinned to `release`. `kanon init`
 * writes it only on an explicit yes (`--telemetry`, #428): it sends this repository's telemetry rows to
 * Kanon's hosted store. It reads no variable and maps no secret: the collector carries the hosted
 * store's URL, and its first run registers the repository (plan 0008 §8, step J5). Two dispatch
 * inputs erase what was sent and come back after an erasure.
 * @param {string} release
 */
export const telemetryCallerFile = (release) =>
  [
    "# Sends this repository's telemetry rows (agent-run, work-item, deploy and notify rows) to Kanon's hosted telemetry store (docs/telemetry.md).",
    '# Its first run registers the repository. Delete this file to stop; dispatch it with erase: yes first to erase what was sent.',
    'name: Telemetry',
    'on:',
    '  schedule:',
    '    - cron: "40 * * * *"',
    '  workflow_dispatch:',
    '    inputs:',
    '      window_minutes:',
    '        description: Force an exact sweep span, in minutes. Leave empty to sweep back to the last successful sweep.',
    '        required: false',
    '        default: ""',
    '      erase:',
    "        description: Erase this repository's rows and registration from the store, and send nothing.",
    '        type: choice',
    '        options: ["no", "yes"]',
    '        default: "no"',
    '      register:',
    '        description: Register this repository again after an erasure.',
    '        type: choice',
    '        options: ["no", "yes"]',
    '        default: "no"',
    'permissions:',
    '  actions: read',
    '  contents: read',
    '  id-token: write',
    '  issues: read',
    '  pull-requests: read',
    'jobs:',
    '  collect:',
    `    uses: yedeya-labs/kanon/.github/workflows/telemetry-collect.yml@${release}`,
    '    with:',
    '      window_minutes: ${{ inputs.window_minutes }}',
    '      erase: ${{ inputs.erase }}',
    '      register: ${{ inputs.register }}',
    '',
  ].join('\n');

/** The `<NAME>_APP_ID` and `<NAME>_APP_PRIVATE_KEY` secrets of an identity. @param {string} identity */
export const appSecrets = (identity) => [`${identity.toUpperCase()}_APP_ID`, `${identity.toUpperCase()}_APP_PRIVATE_KEY`];

/** The `apps-check` caller (docs/apps.md), mapping the secrets of each identity the lanes run as. @param {string[]} identities @param {string} release */
export const appsCheckFile = (identities, release) =>
  [
    '# Checks each agent App in the register against its installation (docs/apps.md). Run it by hand:',
    '#   gh workflow run apps-check.yml',
    'name: apps-check',
    '',
    'on:',
    '  workflow_dispatch:',
    '',
    'permissions: {}',
    '',
    'jobs:',
    '  apps:',
    '    permissions:',
    '      contents: read',
    `    uses: yedeya-labs/kanon/.github/workflows/apps-check.yml@${release}`,
    '    secrets:',
    ...identities.flatMap(appSecrets).map((s) => `      ${s}: \${{ secrets.${s} }}`),
    '',
  ].join('\n');

/** The `lane-check` job (actions/lane-check/README.md), as its own job in a workflow. @param {string} release */
const laneCheckJob = (release) => [
  '  lanes:',
  '    name: Lane check',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 5',
  '    steps:',
  '      - uses: actions/checkout@v7',
  `      - uses: yedeya-labs/kanon/actions/lane-check@${release}`,
];

/**
 * The Lead's lanes, each of which writes, edits or files from a brief under `docs/projects/`: where
 * one is chosen, `ci.yml` runs Kanon's brief guard on every pull request (#1608).
 */
export const LEAD_LANES = ['agent-lead', 'agent-lead-revise', 'agent-lead-split', 'agent-lead-reconcile'];

/**
 * The `Brief guard` job (actions/brief-guard/README.md): Kanon's brief guard at the pinned release,
 * on the briefs under `docs/projects/` (`K-PROJ-3`, `K-PROJ-5`, `K-LAYOUT-12`, `K-LAYOUT-13`). It reads
 * each brief's tracking issue, so the job grants `issues: read` (#1608).
 * @param {string} release
 */
export const briefGuardJob = (release) => [
  '  brief-guard:',
  '    name: Brief guard',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 5',
  '    permissions:',
  '      contents: read',
  '      issues: read',
  '    steps:',
  '      - uses: actions/checkout@v7',
  '        with:',
  '          persist-credentials: false',
  `      - uses: yedeya-labs/kanon/actions/brief-guard@${release}`,
];

/** A step that runs Kanon's brief guard: its action at a pin, or its script, as Kanon's own `kanon-path` jobs run it. */
const BRIEF_GUARD_STEP = (/** @type {any} */ step) =>
  /^yedeya-labs\/kanon\/actions\/brief-guard@/i.test(String(step?.uses ?? '').trim()) || /\bscripts\/brief-guard\.mjs\b/.test(String(step?.run ?? ''));

/**
 * The jobs that run Kanon's brief guard on pull requests (#1608): each job of a workflow triggered on
 * `pull_request` with a step that runs it, as `<workflow> job <job>`.
 * @param {Map<string, Record<string, any>>} workflows parsed, by path
 */
export const briefGuardJobs = (workflows) => pullRequestJobs(workflows, BRIEF_GUARD_STEP);

/**
 * The jobs that call the project-setup hook on pull requests, such as the `Gates` job (#1607 point
 * 12): each job of a workflow triggered on `pull_request` with a step `uses: ./.github/actions/project-setup`.
 * @param {Map<string, Record<string, any>>} workflows parsed, by path
 */
export const setupHookJobs = (workflows) => pullRequestJobs(workflows, (step) => String(step?.uses ?? '').trim().replace(/\/$/, '') === './.github/actions/project-setup');

/**
 * Each job, as `<workflow> job <job>`, of a workflow triggered on `pull_request` with a step `has` matches.
 * @param {Map<string, Record<string, any>>} workflows @param {(step: any) => boolean} has
 */
const pullRequestJobs = (workflows, has) =>
  [...workflows].flatMap(([path, wf]) => {
    const on = wf.on;
    const onPr = typeof on === 'string' ? on === 'pull_request' : Array.isArray(on) ? on.includes('pull_request') : on !== null && typeof on === 'object' && 'pull_request' in on;
    if (!onPr || wf.jobs === null || typeof wf.jobs !== 'object') return [];
    return Object.entries(wf.jobs).filter(([, j]) => Array.isArray(j?.steps) && j.steps.some(has)).map(([job]) => `${path} job ${job}`);
  });

/**
 * The `Gates` job (#1607 point 12): the project-setup hook, then each gate of the stack document's
 * `## Gates` in its order, so CI runs what the lanes run. The hook is the project's, and installs its
 * toolchain: the job sets up no language of its own (#15).
 * @param {string[]} gates @param {boolean} database whether the project declares a test database
 */
export const gatesJob = (gates, database) => [
  '  gates:',
  '    name: Gates',
  '    runs-on: ubuntu-latest',
  '    timeout-minutes: 30',
  '    steps:',
  '      - uses: actions/checkout@v7',
  '        with:',
  '          persist-credentials: false',
  '      - uses: ./.github/actions/project-setup',
  '        with:',
  '          lane: ci',
  '          install: "true"',
  `          database: ${database ? '"true"' : '"false"'}`,
  ...gates.flatMap((g) => [`      - name: ${y(g)}`, `        run: ${y(g)}`]),
];

/**
 * A new `ci.yml`, for a repository with none: the review lane, the reconciler and the dispatch sweep
 * (every lane whose workflow carries `# READS WORKFLOW: ci.yml`) read CI's runs by that file name
 * (`K-LAYOUT-18`), and `lane-check` is its first job. Then the `Gates` job, where the stack document
 * names gates, and the `Brief guard` job, where a Lead lane is chosen.
 * @param {string} release @param {string} defaultBranch
 * @param {{ gates?: string[], database?: boolean, briefGuard?: boolean }} [jobs]
 */
export const ciFile = (release, defaultBranch, { gates = [], database = false, briefGuard = false } = {}) =>
  [
    '# The project\'s CI (K-LAYOUT-18): the review lane, the reconciler and the dispatch sweep read its',
    '# runs by this file name. `kanon init` started it with Kanon\'s lane check, the gates of',
    '# docs/qa/stack.md after the project-setup hook, and, with a Lead lane, Kanon\'s brief guard.',
    'name: CI',
    '',
    'on:',
    '  pull_request:',
    '  merge_group:',
    '  push:',
    `    branches: [${y(defaultBranch)}]`,
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    ...laneCheckJob(release),
    ...(gates.length ? ['', ...gatesJob(gates, database)] : []),
    ...(briefGuard ? ['', ...briefGuardJob(release)] : []),
    '',
  ].join('\n');

/** `lane-check` as a workflow of its own, beside a CI the project already has. @param {string} release */
export const laneCheckFile = (release) =>
  ['# Kanon\'s lane check (actions/lane-check/README.md), written by `kanon init`.', 'name: Lane check', '', 'on:', '  pull_request:', '  merge_group:', '', 'permissions:', '  contents: read', '', 'jobs:', ...laneCheckJob(release), ''].join('\n');

/**
 * The Dependabot entry that proposes Kanon upgrades (`K-ADOPT-11`), cooldown written out: the
 * entry actions/pr-title/README.md gives adopters ("Upgrades: Dependabot"), which
 * tests/unit/kanon-init.test.ts holds this to. Daily, since a weekly entry reaches a Kanon release
 * up to a week late (#332), and allowing only Kanon's dependencies, so it proposes no third-party
 * action (#360). For `/` and every composite action under `.github/actions/`: from `/` Dependabot
 * reads only `.github/workflows/`, and a hook that pins Kanon, the project-setup hook among them,
 * would stay behind on every upgrade pull request, which lane-check then fails (#1105).
 */
export const DEPENDABOT_ENTRY = [
  '  - package-ecosystem: github-actions',
  '    directories:',
  '      - /',
  '      - /.github/actions/*',
  '    schedule:',
  '      interval: daily',
  '    allow:',
  '      - dependency-name: "yedeya-labs/kanon*"',
  '    groups:',
  '      kanon:',
  '        patterns:',
  '          - "yedeya-labs/kanon*"',
  '    cooldown:',
  '      default-days: 3',
  '      exclude:',
  '        - "yedeya-labs/kanon*"',
  '    commit-message:',
  '      prefix: ci',
  '      include: scope',
];

export const dependabotFile = () => ['version: 2', 'updates:', ...DEPENDABOT_ENTRY, ''].join('\n');

/** The one step of the starting hook `hookFile` writes, which installs nothing. */
const STUB_STEP = 'echo "No project setup yet (.github/actions/project-setup/action.yml)."';

/**
 * Whether a project-setup hook is still the starting point `hookFile` writes: its steps are that
 * one `echo` and nothing else, whatever its comments and inputs (#1607 point 12). A hook that
 * doesn't parse is not called a stub.
 * @param {string | null} text @param {(t: string) => unknown} parse a YAML parser
 */
export const isStubHook = (text, parse) => {
  if (text === null) return false;
  /** @type {any} */
  let doc;
  try {
    doc = parse(text);
  } catch {
    return false;
  }
  const steps = doc?.runs?.steps;
  return Array.isArray(steps) && steps.length === 1 && String(steps[0]?.run ?? '').trim() === STUB_STEP;
};

/**
 * A starting project-setup hook (docs/lanes.md, "The project-setup hook"): a composite action that
 * declares every input the lanes pass it and installs nothing yet. The review lane never calls it;
 * the lanes that check out a branch do, so the project fills it in before installing them.
 * @param {string[]} inputs
 */
export const hookFile = (inputs) =>
  [
    '# The project-setup hook (docs/lanes.md): every lane that checks out calls it before the agent.',
    '# `kanon init` wrote this starting point, which installs nothing; add the steps that install',
    '# your toolchain and dependencies before you install a lane that checks out a branch.',
    'name: Project setup',
    'description: Installs the project for an agent lane.',
    'inputs:',
    ...inputs.flatMap((k) => [`  ${k}:`, `    description: Passed by Kanon's lanes (docs/lanes.md).`, '    default: ""']),
    'runs:',
    '  using: composite',
    '  steps:',
    '    - shell: bash',
    `      run: ${STUB_STEP}`,
    '',
  ].join('\n');
