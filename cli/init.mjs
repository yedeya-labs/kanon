// `kanon init` (plan 0005 §5.4, step L9): installs Kanon in a repository, from its checkout.
//
// 1. INSPECTS, read-only: whether the owner is a personal account or an organisation, whether the
//    repository is public or private, which plan features it has (rulesets, the merge queue;
//    environments are not needed, decision 4), its labels, milestones, rulesets, secret names,
//    declaration files, callers and App register.
// 2. ASKS three questions (plan 0007 §3): the feature, a fixed set of lanes (or the lanes one by
//    one), whether the repository holds private or sensitive material, and one consent question
//    for sharing; and, only when the chosen lanes post to a chat channel and no notify hook
//    answers it already, which hook posts them (plan 0011 §10). Everything else it infers or defaults (§4), and it shows every value in one
//    summary, with where each came from, which the person confirms, changes or stops at (`--yes`
//    takes the defaults and confirms).
// 3. WRITES the declarations, only the sections that differ from their documented defaults (an
//    omitted section means its default, plan 0005 §5.2), the lane callers, the `apps-check`
//    caller, `lane-check` in CI, the Dependabot entry, a starting project-setup hook, the Lead's
//    brief template beside the Lead's caller (#749), the notify hook the chat answer names (plan
//    0011 §10.2), the deploy lane's caller and hook stubs for declared environments (plan 0010
//    D6), the release workflow and release-please's starting configuration where the person
//    chooses releases or a deploy environment and the repository has none (kanon#1553) and, when
//    the person says yes, the kanon plugin's declaration in `.claude/settings.json` (#376), every
//    Kanon reference pinned to the release it runs from, and prints the diff. It commits nothing.
// 4. CREATES the taxonomy's labels (rulebook/labels.json), the bucket milestones (`kanon
//    milestones`), the squash-only merge setting and, where the plan has rulesets and the token
//    can administer the repository, the default branch's ruleset. The ruleset requires the
//    `Lane check` status check only once a job on the default branch reports it (#444): before
//    that, every other pull request would wait on it, so the rule is a step for after the merge.
//    To an existing ruleset, init adds that rule alone, and nothing else.
// 5. DRIVES `kanon apps` for the Apps the chosen lanes run as (the Author and the Judge), and the
//    optional Releaser when the person asks for releases (kanon#1553).
// 6. SAYS PLAINLY what the plan can't enforce: on a private repository without rulesets, nothing
//    on the platform refuses a merge without the Reviewer's approval (decision 3, K-ADOPT-3).
//
// Whatever the token can't do is printed as an exact manual step. Re-running it is safe: it
// changes nothing that is already right, never overwrites a file, and names what differs.
// `--dry-run` reads everything and changes nothing.
//
// SCRIPTABLE (ADR 0014 decision 2). Every question has a flag that answers it, and `--yes` takes
// the default of each question no flag answers, so a program can run `init` with no terminal
// (#367). `--json` prints one JSON document on standard output, `kanon-init/v1` (docs/init.md,
// following docs/cli-json.md's convention), and moves the prose to standard error: the same run,
// the same exit code, read by the agent skills of plan 0005's L11 (#365). Its shape is a promise
// each release keeps: a change to it is a breaking change.
//
// THE APPS. Which Apps a lane runs as is read from the secrets it declares, through the
// requirements file (`<NAME>_APP_ID` names the identity). Since plan 0005's L4 those are the
// Author (`AUTHOR_APP_ID`: the Implementer's, Lead's, Explorer's and Overseer's lanes) and the
// Judge (`JUDGE_APP_ID`: the Reviewer's and Merger's), and `kanon apps --apps` creates them,
// each with its roles' register rows and the Author's broadened Commit statuses write. The
// optional Releaser, which no lane takes, is offered to every repository: Kanon's release
// workflow (`.github/workflows/release.yml`, docs/release.md) maps it, and `init` writes that
// workflow, with release-please's starting configuration, where the repository has none and the
// person chooses releases or a deploy environment (kanon#1553). An App another repository of the
// owner already has is added with `kanon apps --reuse`, from a key generated on its page.
//
// Node built-ins only: this runs from a Kanon checkout or through `npx`, with no install.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { URL } from 'node:url';
import { NEW_KEY, REGISTER_PATH, apps as runApps, checkoutCheck, ownerInstallations, ownerKanonApps, ownersOwn, remoteRepo } from './apps.mjs';
import {
  appSecrets,
  appsCheckFile,
  callerFile,
  callerSecrets,
  CLAUDE_SECRETS,
  ciFile,
  dependabotFile,
  DEPENDABOT_ENTRY,
  DEPLOY_CALLER_NAME,
  hookFile,
  isStubHook,
  kanonRelease,
  setupHookJobs,
  LEAD_LANES,
  releasePin,
  laneCheckFile,
  loadRequirements,
  OVERSEER_TRIGGER_PATH,
  overseerTriggerFile,
  TELEMETRY_CALLER_PATH,
  telemetryCallerFile,
  TRIGGERS,
} from './callers.mjs';
import { branchWorkflows, checkJobs, checkReporters, mergeQueueOn } from './check-reporters.mjs';
import { failureCause, firstLine, transient, TRANSIENT_WHY, withRetry } from './gh-retry.mjs';
import { skillTokenNeeds, whoami } from './gh-token.mjs';
import { AUTO_UPDATE, declaresAutoUpdate, KANON_MARKETPLACE_REPO, pluginInstallOnly, pluginSettings, pluginSettingsFile, readPluginDeclaration, SETTINGS_PATH } from './plugin.mjs';
import { coveringRulesets, rulesetUrl } from './ruleset-bypass.mjs';
import { BUCKETS, milestones as runMilestones, RATE_LINE as MILESTONES_RATE_LINE } from './milestones.mjs';
import { parseYaml } from './workflow-yaml.mjs';
import { DEFAULT_VALUE as UPSTREAM_DEFAULT, LABEL as UPSTREAM_LABEL, sends } from '../scripts/lib/upstream-findings.mjs';
import { HOSTED_INGEST_URL } from '../scripts/lib/telemetry-token.mjs';
import { OTHER_APP } from '../scripts/app-register.mjs';
import { registerAppIds } from './app-register.mjs';
import { hookKind, HOOK_PATH as NOTIFY_HOOK_PATH } from '../actions/notify/notify.mjs';
import { TARGETS_VARIABLE } from '../scripts/lib/deploy-targets.mjs';
import { RELEASE_CALLER_PATH, releaseFiles } from './release-files.mjs';
import { LOCKED_SET, serialiseLockedSet } from '../scripts/locked-set.mjs';
import { ADOPTION_RECORD as DEPLOY_RECORD, CHAIN_LABELS, CHOICES_HEADING, DeclarationError, DEPLOY_HEADING, LABELS as REFERENCE_LABELS, parseDeployDeclaration } from '../scripts/lib/deploy-declaration.mjs';
import { LABEL as OVERSEER_LABEL, OVERSEER_CALLER, parseOverseerInstall } from '../scripts/lib/overseer-install.mjs';
import { fencedLines } from '../scripts/spec-lib.mjs';
import { HOLDER_LABEL, readWaivers, WAIVER_LABEL } from '../scripts/lib/waivers.mjs';

/** @typedef {import('./callers.mjs').Requirements} Requirements */
/** @typedef {{ status: number | null, stdout: string, stderr: string }} GhResult */

/** The lanes installed when nobody says otherwise: the Reviewer, the first lane (docs/lanes.md). */
export const DEFAULT_LANES = ['agent-review'];
/** The ruleset `init` creates and recognises as its own. */
export const RULESET_NAME = 'Kanon: default branch';
/** The check `lane-check`'s job reports, which the ruleset requires. */
export const LANE_CHECK = 'Lane check';
/** GitHub's default labels, which `init` offers to delete when the taxonomy doesn't hold them (K-WORK-12). */
export const GITHUB_DEFAULT_LABELS = ['bug', 'documentation', 'duplicate', 'enhancement', 'good first issue', 'help wanted', 'invalid', 'question', 'wontfix'];
/**
 * Where a person runs a `gh secret set` that reads a real secret's value on standard input
 * (#625). With `!` at the Claude Code prompt it runs in the session, whose standard input isn't a
 * terminal, so gh asks for nothing and stores an empty secret without a word, and GitHub never
 * shows a secret's value to tell. A value that isn't secret goes on the line with `--body`.
 */
export const OWN_TERMINAL = 'in your own terminal, pasting the value when gh asks for it: never with `!` at the Claude Code prompt, where gh reads no value and stores an empty secret without a word. Or read it from a file, with `< <file>` at the end of the line';
/** The note on a line that reads a real secret on standard input (#625). */
export const OWN_TERMINAL_NOTE = '# in your own terminal, never with ! at the Claude Code prompt';
/** Where an Anthropic API key is made: the Claude Console's keys page (plan 0009 §9, step R5). */
export const CLAUDE_CONSOLE_KEYS = 'https://console.anthropic.com/settings/keys';

export const USAGE = `Usage: kanon init [options]

Installs Kanon in the repository whose checkout you run it from: inspects the repository,
asks what it can't infer (each question has a default), writes the declarations and the lane
callers pinned to this release, creates the labels, the bucket milestones and, where the plan
has rulesets, the default branch's ruleset, and runs \`kanon apps --apps\` for the Apps the
lanes run as: the Author and the Judge, and the optional Releaser if you ask for releases,
for which it writes Kanon's release workflow where the repository has none (with a deploy
environment too, since the deploy lane runs on a release). It commits nothing, and prints
as exact steps whatever its token can't do. The ruleset requires the "Lane check" status
check only once a job on the default branch reports it; until then, that rule is a step for
after the merge.
Safe to run again.

Options:
  --repo <owner>/<repo>  the repository (default: the checkout's origin remote)
  --dir <path>           the checkout (default: here)
  --yes                  take the default of every question no flag below answers
  --dry-run              read everything, change nothing, print what it would do
  --replace-uncommitted  replace each file that differs from what init writes and was never
                         committed (git shows it untracked), printing its diff: for files an
                         earlier kanon init wrote that nobody edited since. Passing it says
                         nobody did, which init can't tell
  --json                 print one JSON document (docs/init.md) on standard output and the
                         prose on standard error; asks nothing, as --yes
  -h, --help             this text

Without --yes it asks three questions, what Kanon should do here, whether the repository holds
private or sensitive material, and whether to share with Kanon, and, when the chosen lanes
post to a chat channel and no notify hook answers it, which hook posts them; then shows one summary of
every value, asked, inferred or defaulted, and asks whether to install, change something or
stop. The flags below answer the questions and set the values the summary shows.

The questions:
  --feature <which>      what Kanon does here, a fixed set of lanes (docs/lanes.md, "The
                         features"): review, build (Review + build) or full (Full pipeline);
                         --lanes is the advanced choice, lane by lane, and not with it
                         (default: the feature the lanes already called make up, or review)
  --review-trigger <which>  which pull requests the Reviewer reviews: labelled, only those
                         labelled review:please (the default); every-pr isn't built yet
  --sensitive-data       record that the repository holds private or sensitive material, in
                         the adoption record's ## Data
  --no-sensitive-data    record that it holds none (default: not declared)
  --consent <level>      share with Kanon (docs/sharing.md): yes, run data and scrubbed bug
                         evidence; codes, run data and Kanon bugs as codes; or no (the
                         default); not with --telemetry or --upstream-findings
  --chat <which>         the hook the digests post through (docs/notifications.md), only for
                         lanes that post to a chat channel: slack, Kanon's Slack hook;
                         webhook, Kanon's generic JSON webhook hook; hook, a stub of your
                         own that fails until you fill it; or none, which writes no hook and
                         leaves the weekly digest out (default: the kind of the hook at
                         .github/actions/notify/action.yml, else none)

The other values, each inferred or defaulted, as the summary shows:
  --project-owner <who>  the project's Owner (K-ADOPT-1 step 2), a GitHub login or a name
                         (default: the one user CODEOWNERS names for *, else the token's
                         login); --owner is kanon apps' account
  --maintainer <who>     the Maintainer (default: the Owner)
  --stakeholder <who>    the Stakeholder (default: the Owner)
  --claude-auth <which>  the Claude credential every caller maps (docs/init.md): subscription,
                         the subscription's token CLAUDE_CODE_OAUTH_TOKEN, or api-key, an
                         Anthropic API key ANTHROPIC_API_KEY (default: the one the installed
                         model lanes' callers map, when they all map the same one; else
                         api-key when the repository holds ANTHROPIC_API_KEY and not
                         CLAUDE_CODE_OAUTH_TOKEN, else subscription)
  --lanes <list>         comma-separated lanes to install, e.g. review,implement, the
                         Customise choice (default: the feature's lanes; the lanes are
                         listed below)
  --gates <list>         the stack's gates, comma-separated commands, or none
                         (default: suggested from what the repository holds)
  --test-database <how>  none, or hook: the project-setup hook starts one (default: hook
                         when a compose file has a database service, an example environment
                         file sets DATABASE_URL, a migrations directory exists, or AGENTS.md,
                         CLAUDE.md or .claude/CLAUDE.md names a database, else none)
  --delegation           record a sign-off delegation (K-AGENT-44) (the default when a lane
                         runs as the Author and a workflow runs Kanon's DCO check)
  --no-delegation        don't
  --delegate-name <name> the delegate, as their sign-off writes their name; implies
                         --delegation (default: git config user.name)
  --delegate-email <e>   the delegate's email; implies --delegation (default: user.email)
  --delete-default-labels  delete GitHub's default labels outside Kanon's taxonomy (the
                         default on a repository with no commit yet)
  --keep-default-labels  keep them (the default otherwise)
  --releaser             release with Kanon's release workflow and the optional Releaser
                         App: writes the workflow and release-please's configuration where
                         the repository has none (the default where it calls the workflow,
                         or with a deploy environment)
  --no-releaser          no Releaser (the default otherwise); with a deploy environment the
                         release workflow is still written, without it
  --releases             the same as --releaser
  --no-releases          the same as --no-releaser
  --plugin               declare the kanon plugin in .claude/settings.json, pinned to this
                         release, for everyone who uses Claude Code here (the default)
  --no-plugin            don't
  --telemetry            send this repository's telemetry rows to Kanon's
                         hosted telemetry store: writes the collector's caller
                         (docs/telemetry.md)
  --no-telemetry         don't (the default)
  --upstream-findings <where>  where findings only Kanon can act on go: drafted (the
                         default), filed-here, or, with --telemetry, sent or
                         sent-with-evidence (docs/init.md)
  --deploy-environments <list>  the deploy lane's environments, comma-separated, in deploy
                         order, the last being production, e.g. preview,production, or
                         none: writes the adoption record's ## Deploy section, the deploy
                         caller and three hook stubs that fail until you fill them
                         (docs/lanes.md, "The deploy lane") (default: the record's ## Deploy
                         list, else none)
  --accept-id-token-holder <workflow>.yml#<job>=<why>
                         accept a job of your workflows that holds id-token: write, which
                         could assume the QA store's role and the telemetry writer: a bullet
                         in the adoption record, with why (docs/doctor.md); once per job, and
                         only for a job that holds it (default: none, each one a finding)
  --reuse-apps           where the owner already has an App the lanes lack (an installation
                         with exactly its permissions), reuse it with kanon apps --reuse
                         rather than create a second one (the default)
  --no-reuse-apps        create it anyway
  --create-apps          run \`kanon apps\` for the Apps the lanes lack (the default)
  --no-apps              don't run \`kanon apps\`; print the command instead

A flag init doesn't know, a value flag given twice or followed by a flag instead of its value,
or two flags that contradict each other (--help with --json among them) fail by name, and
change nothing. A value that begins with "-" is given as --flag=<value>.

Needs \`gh\`. Reading needs a token that can read the repository; creating labels and
milestones needs Issues: write; the merge setting and the ruleset need Administration: write; finding the owner's Apps needs an organisation owner's
token with Administration: read (on a personal account gh's token can't list them).
gh takes its token from GH_TOKEN, then GITHUB_TOKEN, then its stored login; the command prints
which one it uses and whose it is.`;

/**
 * The lane catalogue (docs/lanes.json, kanon#428) as the adopt skill asks it: a group at a
 * time, each lane with what it does, what it needs and costs, when it is recommended, and
 * whether it is recommended for this repository. What the release's requirements derive from
 * the lane itself (its App, its secrets, the QA store, its hooks, the documents it reads) comes
 * from them, never from the catalogue; of the documents, those Kanon has a baseline of are kept
 * apart from those the repository must hold (#1570). A lane is recommended when the repository
 * already calls it, when the catalogue recommends it always (the review lane), or when it
 * recommends it with a lane that is itself recommended. A lane's secrets are those its caller
 * maps, the Claude credential `claudeAuth` names among them (plan 0009 §9).
 * @param {Requirements} req @param {string[]} installed @param {ClaudeAuth} [claudeAuth]
 */
export const laneCatalogue = (req, installed, claudeAuth = 'subscription') => {
  const cat = req.catalogue;
  if (!cat) return [];
  const entries = Object.entries(cat.lanes).filter(([lane]) => req.lanes[lane]);
  const recommended = new Set([...installed, ...entries.filter(([, e]) => e.recommend === 'always').map(([lane]) => lane)]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const [lane, e] of entries) {
      if (!recommended.has(lane) && Array.isArray(e.recommend) && e.recommend.some((w) => recommended.has(w))) {
        recommended.add(lane);
        grew = true;
      }
    }
  }
  return cat.groups.map((g) => ({
    group: g.id,
    title: g.title,
    header: g.header,
    lanes: entries
      .filter(([, e]) => e.group === g.id)
      .map(([lane, e]) => {
        const spec = /** @type {import('./callers.mjs').Lane} */ (req.lanes[lane]);
        return {
          lane,
          name: e.name,
          does: e.does,
          app: spec.identities[0] ?? null,
          // The QA store's secrets are the lane's optional ones (kanon#433), under `qaStore`.
          secrets: callerSecrets(spec, claudeAuth).filter((n) => !(spec.optionalSecrets ?? []).includes(n)),
          // From the lane (kanon#471); a requirements file from before it says so by the grant alone.
          qaStore: spec.qaStore ?? spec.grant['id-token'] === 'write',
          hooks: spec.hooks,
          reads: spec.reads,
          // Of those, a playbook the repository lacks is Kanon's baseline at run time (#1570).
          readsRequired: spec.reads.filter((r) => !req.declarations?.[r]?.baseline),
          readsBaseline: spec.reads.filter((r) => req.declarations?.[r]?.baseline === true),
          schedule: TRIGGERS[lane]?.schedule ?? null,
          needs: e.needs,
          cost: e.cost,
          minutes: e.minutes,
          when: e.when,
          mergeQueue: e.mergeQueue ?? null,
          recommendedWith: e.recommend === 'always' ? [] : e.recommend,
          recommended: recommended.has(lane),
          installed: installed.includes(lane),
        };
      }),
  }));
};

/**
 * The usage text, with the lane catalogue's groups and lanes after the options, one line each.
 * @param {Requirements} req
 */
export const usage = (req) => {
  const groups = laneCatalogue(req, []);
  if (!groups.length) return USAGE;
  const lines = ['', 'The lanes, by group (docs/lanes.md, "The lane catalogue"); --lanes takes their names:'];
  for (const g of groups) {
    lines.push(`  ${g.title}`);
    for (const l of g.lanes) lines.push(`    ${l.lane.slice('agent-'.length).padEnd(18)} ${l.does}${l.recommendedWith.length ? ` (recommended with ${l.recommendedWith.map((w) => w.slice('agent-'.length)).join(' or ')})` : l.recommended ? ' (recommended)' : ''}`);
  }
  return `${USAGE}\n${lines.join('\n')}`;
};

/**
 * @typedef {{
 *   gh: (args: string[], input?: string) => Promise<GhResult>,
 *   git: (args: string[]) => GhResult,
 *   env: Record<string, string | undefined>,
 *   out: (line: string) => void,
 *   err: (line: string) => void,
 *   readFile: (path: string) => string | null,
 *   listDir: (path: string) => string[],
 *   writeFile: (path: string, text: string) => void,
 *   removeFile: (path: string) => void,
 *   ask: (question: string, fallback: string) => Promise<string>,
 *   apps: (argv: string[], io?: { out: (line: string) => void, err: (line: string) => void }) => Promise<number>,
 *   milestones: (argv: string[], io?: { out: (line: string) => void, err: (line: string) => void }) => Promise<number>,
 *   today: () => string,
 *   requirements: () => Requirements,
 *   release: () => string,
 * }} Deps
 */

/** @type {import('node:readline/promises').Interface | null} */
let rl = null;

/** @type {Deps} */
export const realDeps = {
  // Writes spaced out, and a rate limit or a 5xx asked again, so a burst such as the label
  // creates doesn't fail on GitHub's secondary rate limit (cli/gh-retry.mjs, kanon#1607).
  gh: withRetry(
    (args, input) =>
      new Promise((done) => {
        const child = spawn('gh', args, { stdio: ['pipe', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => (stdout += d));
        child.stderr.on('data', (d) => (stderr += d));
        child.on('error', (e) => done({ status: null, stdout, stderr: String(e.message) }));
        child.on('close', (status) => done({ status, stdout, stderr }));
        child.stdin.on('error', () => {});
        child.stdin.end(input ?? '');
      }),
    { progress: (line) => process.stderr.write(`kanon init: ${line}\n`) },
  ),
  git: (args) => {
    // Never a prompt: the anonymous read of Kanon's tags (`anonymousTag`) must fail, not wait.
    const r = spawnSync('git', args, { encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.error ? String(r.error.message) : (r.stderr ?? '') };
  },
  env: process.env,
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
  readFile: (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null),
  listDir: (path) => (existsSync(path) && statSync(path).isDirectory() ? readdirSync(path) : []),
  writeFile: (path, text) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  },
  removeFile: (path) => rmSync(path, { force: true }),
  ask: async (question, fallback) => {
    rl ??= createInterface({ input: process.stdin, output: process.stdout });
    const a = (await rl.question(`${question} [${fallback}] `)).trim();
    return a || fallback;
  },
  apps: (argv, io) => runApps(argv, io),
  milestones: (argv, io) => runMilestones(argv, io),
  today: () => new Date().toISOString().slice(0, 10),
  requirements: loadRequirements,
  release: kanonRelease,
};

/**
 * The answer flags (#367), one per question `askAll` asks, and the Apps' question. Unset means
 * "not answered": the question takes its default with `--yes`, and is asked without it.
 * @typedef {{
 *   projectOwner?: string, maintainer?: string, stakeholder?: string, gates?: string, testDatabase?: 'none' | 'hook',
 *   delegation?: boolean, delegateName?: string, delegateEmail?: string, deleteDefaults?: boolean,
 *   releaser?: boolean, reuseApps?: boolean, plugin?: boolean, telemetry?: boolean, createApps?: boolean,
 *   upstreamFindings?: import('../scripts/lib/upstream-findings.mjs').Value,
 *   feature?: 'review' | 'build' | 'full', reviewTrigger?: 'labelled', sensitiveData?: boolean, consent?: Consent,
 *   claudeAuth?: ClaudeAuth, acceptHolders?: AcceptedHolder[], deployEnvironments?: string[], chat?: Chat,
 * }} Given
 */

/** The one value flag given once per value (#631): each accepts one id-token holder. */
const ACCEPT_FLAG = '--accept-id-token-holder';

/** The flags that take a value. */
const VALUE_FLAGS = ['--repo', '--dir', '--lanes', '--project-owner', '--maintainer', '--stakeholder', '--gates', '--test-database', '--delegate-name', '--delegate-email', '--upstream-findings', '--feature', '--review-trigger', '--consent', '--claude-auth', '--deploy-environments', '--chat', ACCEPT_FLAG];

/** Pairs of flags that contradict each other, refused by name when both are given. */
/** @type {Array<[string, string]>} */
export const CONFLICTS = [
  ['--delegation', '--no-delegation'],
  ['--delegate-name', '--no-delegation'],
  ['--delegate-email', '--no-delegation'],
  ['--delete-default-labels', '--keep-default-labels'],
  ['--releaser', '--no-releaser'],
  ['--reuse-apps', '--no-reuse-apps'],
  ['--plugin', '--no-plugin'],
  ['--telemetry', '--no-telemetry'],
  ['--create-apps', '--no-apps'],
  // Plan 0007 §6. `--releases` is `--releaser` by another name, so either of one pair contradicts
  // either of the other; `--consent` sets what the telemetry and upstream-findings flags set, and
  // `--feature` chooses the lanes `--lanes` chooses one by one.
  ['--releases', '--no-releases'],
  ['--releaser', '--no-releases'],
  ['--releases', '--no-releaser'],
  ['--sensitive-data', '--no-sensitive-data'],
  ['--consent', '--telemetry'],
  ['--consent', '--no-telemetry'],
  ['--consent', '--upstream-findings'],
  ['--feature', '--lanes'],
  // `--help` prints the usage, which is no document: with `--json` it would leave standard
  // output empty, so the pair is refused, and the refusal is the error document (#372).
  ['--help', '--json'],
];

/**
 * Parses `kanon init`'s arguments. Throws with a message naming the problem: an unknown flag, a
 * value flag given twice, a bad value, or two flags that contradict each other.
 * @param {string[]} argv @param {Requirements} req
 * @param {(dir: string) => string[]} [declaredOf] the deploy environments the adoption record in
 *   the checkout at `dir` declares, for `--chat` without `--deploy-environments`: a record that
 *   declares the deploy lane already posts its announcements (plan 0011 N9)
 */
export const parseArgs = (argv, req, declaredOf = () => []) => {
  /** @type {{ repo: string, dir: string, lanes: string[] | null, yes: boolean, dryRun: boolean, json: boolean, apps: boolean, help: boolean, replaceUncommitted: boolean, given: Given }} */
  const opts = { repo: '', dir: process.cwd(), lanes: null, yes: false, dryRun: false, json: false, apps: true, help: false, replaceUncommitted: false, given: {} };
  const g = opts.given;
  /** @type {Set<string>} */
  const seen = new Set();
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    const [flag, inline] = arg.startsWith('--') && arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    const value = (once = true) => {
      if (once && seen.has(flag)) throw new Error(`${flag} is given twice`);
      const v = inline ?? argv[++i];
      if (v === undefined || v === '') throw new Error(`${flag} needs a value`);
      // The next argument is a flag, not this one's value: an unset, unquoted variable leaves
      // `--project-owner --yes`, which would record "--yes" as the Owner (#372). A value that
      // does begin with "-" is given inline, `--gates=-x`.
      if (inline === undefined && v.startsWith('-')) throw new Error(`${flag} needs a value, not the flag "${v}"; to give a value that begins with "-", write ${flag}=<value>`);
      return v;
    };
    if (flag === '-h' || flag === '--help') opts.help = true;
    else if (flag === '--repo') opts.repo = value();
    else if (flag === '--dir') opts.dir = value();
    else if (flag === '--lanes') opts.lanes = parseLanes(value(), req);
    else if (flag === '--yes') opts.yes = true;
    else if (flag === '--dry-run') opts.dryRun = true;
    else if (flag === '--json') opts.json = true;
    else if (flag === '--replace-uncommitted') opts.replaceUncommitted = true;
    else if (flag === '--no-apps') opts.apps = false;
    else if (flag === '--create-apps') g.createApps = true;
    else if (flag === '--project-owner') g.projectOwner = value();
    else if (flag === '--maintainer') g.maintainer = value();
    else if (flag === '--stakeholder') g.stakeholder = value();
    else if (flag === '--gates') g.gates = value();
    else if (flag === '--test-database') {
      const v = value();
      if (v !== 'none' && v !== 'hook') throw new Error(`--test-database takes none or hook, not "${v}"`);
      g.testDatabase = v;
    } else if (flag === '--delegation') g.delegation = true;
    else if (flag === '--no-delegation') g.delegation = false;
    else if (flag === '--delegate-name') g.delegateName = value();
    else if (flag === '--delegate-email') g.delegateEmail = value();
    else if (flag === '--delete-default-labels') g.deleteDefaults = true;
    else if (flag === '--keep-default-labels') g.deleteDefaults = false;
    else if (flag === '--releaser' || flag === '--releases') g.releaser = true;
    else if (flag === '--no-releaser' || flag === '--no-releases') g.releaser = false;
    else if (flag === '--feature') {
      const v = value();
      if (v !== 'review' && v !== 'build' && v !== 'full') throw new Error(`--feature takes review, build or full, not "${v}"; to choose lane by lane, give --lanes instead`);
      g.feature = v;
    } else if (flag === '--review-trigger') {
      const v = value();
      // The review lane reviews only a labelled pull request until plan 0007's step G7 is built,
      // so init never writes a trigger the pinned lane doesn't read (K-LAYOUT-10).
      if (v === 'every-pr') throw new Error('--review-trigger every-pr is not built yet (plan 0007 step G7): the review lane reviews only a pull request labelled review:please. Give --review-trigger labelled, or leave it out');
      if (v !== 'labelled') throw new Error(`--review-trigger takes labelled or every-pr, not "${v}"`);
      g.reviewTrigger = v;
    } else if (flag === '--sensitive-data') g.sensitiveData = true;
    else if (flag === '--no-sensitive-data') g.sensitiveData = false;
    else if (flag === '--consent') {
      const v = value();
      if (v !== 'yes' && v !== 'codes' && v !== 'no') throw new Error(`--consent takes yes, codes or no, not "${v}"`);
      g.consent = v;
    }
    else if (flag === '--claude-auth') {
      const v = value();
      if (v !== 'subscription' && v !== 'api-key') throw new Error(`--claude-auth takes subscription or api-key, not "${v}"`);
      g.claudeAuth = v;
    }
    else if (flag === '--deploy-environments') g.deployEnvironments = parseDeployEnvironments(value());
    else if (flag === '--chat') {
      const v = value();
      if (!CHAT_OPTIONS.some((o) => o.value === v)) throw new Error(`--chat takes slack, webhook, hook or none, not "${v}"`);
      g.chat = /** @type {Chat} */ (v);
    }
    else if (flag === '--accept-id-token-holder') {
      const h = parseHolder(value(false));
      const holders = (g.acceptHolders ??= []);
      if (holders.some((x) => x.workflow === h.workflow && x.job === h.job)) throw new Error(`${flag} accepts ${h.workflow}'s job ${h.job} twice; give one reason`);
      holders.push(h);
    } else if (flag === '--reuse-apps') g.reuseApps = true;
    else if (flag === '--no-reuse-apps') g.reuseApps = false;
    else if (flag === '--plugin') g.plugin = true;
    else if (flag === '--no-plugin') g.plugin = false;
    else if (flag === '--telemetry') g.telemetry = true;
    else if (flag === '--no-telemetry') g.telemetry = false;
    else if (flag === '--upstream-findings') {
      const v = value();
      const where = UPSTREAM_FLAG_VALUES[v];
      if (!where) throw new Error(`--upstream-findings takes ${Object.keys(UPSTREAM_FLAG_VALUES).join(', ').replace(/, (?=[^,]*$)/, ' or ')}, not "${v}"`);
      g.upstreamFindings = where;
    }
    // `--owner` names the GitHub account everywhere else (`kanon apps --owner`), so init's Owner
    // question is `--project-owner`, and a bare `--owner` is refused with that name (Owner, 2026-10-06).
    else if (flag === '--owner') throw new Error('unknown argument "--owner": the project\'s Owner is --project-owner; --owner names the GitHub account, in kanon apps');
    else throw new Error(`unknown argument "${arg}"`);
    if (inline !== undefined && !VALUE_FLAGS.includes(flag)) {
      throw new Error(`${flag} takes no value, not "${inline}"`);
    }
    seen.add(flag === '-h' ? '--help' : flag);
  }
  for (const [x, y] of CONFLICTS) if (seen.has(x) && seen.has(y)) throw new Error(`${x} and ${y} contradict each other; give one`);
  if (g.delegateName !== undefined || g.delegateEmail !== undefined) g.delegation = true;
  // Sent findings travel over the telemetry channel (plan 0006 §3.1), so `sent` is offered only on
  // a telemetry yes, and a flag that sends them needs `--telemetry` beside it.
  if (sends(g.upstreamFindings) && g.telemetry !== true) {
    const flag = Object.entries(UPSTREAM_FLAG_VALUES).find(([, v]) => v === g.upstreamFindings)?.[0];
    throw new Error(`--upstream-findings ${flag} needs --telemetry: sent findings travel over the telemetry channel (plan 0006 §3.1). Give --telemetry too, or choose drafted or filed-here`);
  }
  // A review trigger without the review lane is no answer (plan 0007 §6).
  if (g.reviewTrigger && opts.lanes && !opts.lanes.includes(REVIEW_LANE)) throw new Error(`--review-trigger is for a lane set with the review lane, and --lanes ${opts.lanes.map((l) => l.slice('agent-'.length)).join(',')} has none`);
  // A chat answer without a lane that posts is no answer (plan 0011 §10.1).
  if (g.chat) {
    const chosen = opts.lanes ?? (g.feature ? req.features?.find((f) => f.feature === g.feature)?.lanes : null);
    if (chosen && !postsToChat(chosen, g.deployEnvironments ?? declaredOf(opts.dir), req)) {
      throw new Error(`--chat is for lanes that post to a chat channel (${notifyingLanes(req).map((l) => l.slice('agent-'.length)).join(', ')}), and ${opts.lanes ? `--lanes ${opts.lanes.map((l) => l.slice('agent-'.length)).join(',')}` : `--feature ${g.feature}`} has none`);
    }
  }
  if (opts.repo && !/^[\w.-]+\/[\w.-]+$/.test(opts.repo)) throw new Error(`--repo takes <owner>/<repo>, not "${opts.repo}"`);
  // `--json` asks nothing (docs/cli-json.md): each question takes its flag or its default.
  if (opts.json) opts.yes = true;
  return opts;
};

/**
 * A job accepted as an id-token holder (#631): its workflow's file name, its key, and why it
 * holds the grant, the person's own words.
 * @typedef {{ workflow: string, job: string, reason: string }} AcceptedHolder
 */

// The bullet's bold label that accepts an id-token holder, under the adoption record's `## Choices`
// (`K-LAYOUT-10`). It lives with doctor's waiver reader in `scripts/lib/waivers.mjs` (kanon#1345).
export { HOLDER_LABEL };

/** The adoption record's bullet that accepts a holder, as `kanon doctor` reads it. @param {string} file the workflow's file name @param {string} job @param {string} reason */
export const holderBullet = (file, job, reason) => `- **${HOLDER_LABEL}:** \`${file}\` job \`${job}\` (${reason})`;

/**
 * `--accept-id-token-holder`'s value, `<workflow>.yml#<job>=<why>`: the file name alone, as the
 * bullet names it, and a reason on one line, which the bullet's parentheses hold.
 * @param {string} v @returns {AcceptedHolder}
 */
export const parseHolder = (v) => {
  const m = /^([^\s/#=`]+\.ya?ml)#([A-Za-z0-9_-]+)=([^\n]*\S[^\n]*)$/.exec(v);
  if (!m) throw new Error(`${ACCEPT_FLAG} takes <workflow>.yml#<job>=<why it holds the grant>, the workflow's file name in .github/workflows/, not "${v}"`);
  return { workflow: /** @type {string} */ (m[1]), job: /** @type {string} */ (m[2]), reason: /** @type {string} */ (m[3]).trim() };
};

/**
 * A comma-separated list of lanes, each with or without its `agent-` prefix and `.yml`.
 * @param {string} list @param {Requirements} req
 */
export const parseLanes = (list, req) => {
  const lanes = [...new Set(list.split(',').map((l) => l.trim().replace(/\.yml$/, '')).filter(Boolean).map((l) => (l.startsWith('agent-') ? l : `agent-${l}`)))];
  for (const l of lanes) {
    if (!req.lanes[l]) throw new Error(`"${l}" is not a Kanon lane; the lanes are ${Object.keys(req.lanes).map((k) => k.slice('agent-'.length)).join(', ')}`);
  }
  if (!lanes.length) throw new Error('--lanes names no lane');
  return lanes;
};

/**
 * The identities the chosen lanes run as, read from the secrets each declares.
 * @param {string[]} lanes @param {Requirements} req
 */
export const identitiesOf = (lanes, req) => [...new Set(lanes.flatMap((l) => req.lanes[l]?.identities ?? []))].sort();

/**
 * The register rows (`K-LAYOUT-6`, a row per role) an identity needs: a role's own row, or every
 * row of an App's roles.
 * @param {string} identity @param {Requirements} req
 */
export const registerRolesOf = (identity, req) => {
  const role = req.identities.roles[identity];
  if (role) return [role.name];
  const app = req.identities.apps[identity];
  if (app) return app.roles.map((r) => req.identities.roles[r]?.name ?? r[0]?.toUpperCase() + r.slice(1));
  throw new Error(`the lanes run as "${identity}", which rulebook/agent-permissions.json names neither as a role nor as an App`);
};

/**
 * `kanon apps`'s flag for these identities: `--apps`, for the Apps of ADR 0013 (plan 0005 step
 * L4). A role is no identity since L4, so a requirements file that names one is from a release
 * whose lanes disagree with this `kanon apps`, and is refused by name.
 * @param {string[]} identities @param {Requirements} req
 */
export const appsArgs = (identities, req) => {
  const roles = identities.filter((i) => !req.identities.apps[i]);
  if (roles.length) {
    throw new Error(`the lanes run as ${roles.join(', ')}, which ${roles.length > 1 ? 'are' : 'is'} not one of Kanon's Apps (${Object.keys(req.identities.apps).join(', ')}); this release's lanes and its kanon apps disagree`);
  }
  return ['--apps', identities.join(',')];
};

/** The optional Releaser's identity (plan 0005 §3.1), taken by Kanon's release workflow alone. */
export const RELEASER = 'releaser';

/**
 * The Apps `init` creates and checks: the Author and the Judge, as the chosen lanes need them,
 * and the Releaser when the adopter asked for it.
 * @param {{ lanes: string[], releaser?: boolean }} a @param {Requirements} req
 */
export const appIdentities = (a, req) => [...identitiesOf(a.lanes, req), ...(a.releaser ? [RELEASER] : [])];

/**
 * Whether the repository calls Kanon's release workflow, at the path docs/release.md gives its
 * caller: the one place the optional Releaser's secrets are mapped.
 * @param {string | null} text the caller's text, or null
 */
export const callsRelease = (text) => /^\s*uses:\s*yedeya-labs\/kanon\/\.github\/workflows\/release\.yml@/m.test(text ?? '');

/**
 * Whether `init` writes the release workflow (kanon#1553, the Owner's decision of 2026-11-01):
 * when the person chose releases (the Releaser), or a deploy environment whose lane `init` writes,
 * since the deploy lane runs only on a published release. `releaseFiles` leaves out what the
 * repository has.
 * @param {{ releaser: boolean, deployEnvironments: string[] }} a @param {(rel: string) => string | null} read @param {Requirements} req
 */
export const writesRelease = (a, read, req) => a.releaser || (a.deployEnvironments.length > 0 && Boolean(deployOf(req)) && !deployPathTaken(read, req));

/**
 * Every row of the App register, role and slug, in order, read as `lane-check`'s reader reads it:
 * the one table outside a fence headed `| Role | App slug |`. A row without a slug in backticks is
 * left out.
 * @param {string | null} text
 * @returns {Array<[string, string]>}
 */
const registerTable = (text) => {
  /** @type {Array<[string, string]>} */
  const rows = [];
  if (!text) return rows;
  let fenced = false;
  let inTable = false;
  for (const line of text.split('\n')) {
    if (/^[ \t]*(```|~~~)/.test(line)) {
      fenced = !fenced;
      inTable = false;
      continue;
    }
    if (fenced) continue;
    if (!/^[ \t]*\|/.test(line)) {
      inTable = false;
      continue;
    }
    const c = line.split('|').slice(1, -1).map((s) => s.trim().replace(/^\*\*(.*)\*\*$/, '$1').trim());
    if (!inTable) {
      inTable = c[0] === 'Role' && c[1] === 'App slug';
      continue;
    }
    if (/^:?-+:?$/.test(c[0] ?? '')) continue;
    const slug = /^`([a-z0-9]+(?:-[a-z0-9]+)*)`$/.exec(c[1] ?? '')?.[1];
    if (c[0] && slug) rows.push([c[0], slug]);
  }
  return rows;
};

/**
 * The roles the App register lists, with their slugs: every row but the Other App rows, which
 * may be several and are `registerOtherApps`'s (`K-AGENT-3`).
 * @param {string | null} text
 * @returns {Map<string, string>}
 */
export const registerRows = (text) => new Map(registerTable(text).filter(([role]) => role !== OTHER_APP));

/**
 * The slugs of the App register's Other App rows, the Apps installed that aren't agents
 * (`K-AGENT-3`), in the register's order.
 * @param {string | null} text
 * @returns {string[]}
 */
export const registerOtherApps = (text) => registerTable(text).filter(([role]) => role === OTHER_APP).map(([, slug]) => slug);

const OWNER_REGISTERS = `query($owner: String!, $after: String) { repositoryOwner(login: $owner) { repositories(first: 100, after: $after, ownerAffiliations: [OWNER], isFork: false, orderBy: { field: PUSHED_AT, direction: DESC }) { pageInfo { hasNextPage endCursor } nodes { name object(expression: "HEAD:${REGISTER_PATH}") { ... on Blob { text } } } } } }`;

/**
 * Kanon's Apps named in the App registers of the owner's other repositories the token can read
 * (plan 0007 G4), each with `from`, the register that names it, and `appId`, the ID that register
 * records for it (kanon#1607), or null. In the order of the Apps, then of
 * the repositories, the most recently pushed first, at most ten pages of a hundred. A fork is left
 * out: its register names its upstream's Apps, which are never the owner's. `ownersOwn` then drops
 * an App of someone else's. Null when the repositories can't be read.
 * @param {(args: string[], input?: string) => Promise<{ status: number | null, stdout: string, stderr: string }>} gh
 * @param {string} owner @param {string} repoName this repository, whose register is the checkout's
 * @param {Requirements} req
 * @returns {Promise<Array<{ app: string, slug: string, from: string, appId: number | null }> | null>}
 */
export const ownerRegisters = async (gh, owner, repoName, req) => {
  const apps = Object.keys(req.identities.apps);
  /** @type {Array<{ app: string, slug: string, from: string, appId: number | null }>} */
  const found = [];
  /** @type {string | null} */
  let after = null;
  for (let page = 0; page < 10; page++) {
    const r = await gh(['api', 'graphql', '--input', '-'], JSON.stringify({ query: OWNER_REGISTERS, variables: { owner, after } }));
    /** @type {any} */
    let repos;
    try {
      const j = r.status === 0 ? JSON.parse(r.stdout) : null;
      repos = Array.isArray(j?.errors) && j.errors.length ? null : j?.data?.repositoryOwner?.repositories;
    } catch {
      repos = null;
    }
    if (!Array.isArray(repos?.nodes)) {
      if (!page) return null;
      break;
    }
    for (const n of repos.nodes) {
      if (typeof n?.name !== 'string' || n.name.toLowerCase() === repoName.toLowerCase() || typeof n.object?.text !== 'string') continue;
      const rows = registerRows(n.object.text);
      const ids = registerAppIds(n.object.text);
      for (const app of apps) {
        const roles = registerRolesOf(app, req);
        for (const slug of new Set(roles.map((role) => rows.get(role)))) {
          const appId = roles.filter((role) => rows.get(role) === slug).map((role) => ids.get(role)).find((x) => x !== undefined) ?? null;
          if (slug && !found.some((f) => f.app === app && f.slug === slug)) found.push({ app, slug, from: `register:${owner}/${n.name}`, appId });
        }
      }
    }
    if (!repos.pageInfo?.hasNextPage || typeof repos.pageInfo.endCursor !== 'string') break;
    after = repos.pageInfo.endCursor;
  }
  return found.sort((x, y) => apps.indexOf(x.app) - apps.indexOf(y.app));
};

/**
 * The gates the repository suggests, from what it holds: an npm project's scripts, a Makefile's
 * `test` target, a Cargo or Go module. The stack document's `## Gates` has no default (plan 0005
 * §5.2), so `init` offers these for the adopter to accept or edit.
 * @param {(rel: string) => string | null} read
 */
export const suggestGates = (read) => {
  const gates = [];
  const pkg = read('package.json');
  if (pkg) {
    try {
      const scripts = JSON.parse(pkg).scripts ?? {};
      for (const s of ['lint', 'typecheck', 'test', 'build']) if (scripts[s]) gates.push(s === 'test' ? 'npm test' : `npm run ${s}`);
    } catch {
      // An unreadable package.json suggests nothing.
    }
  }
  if (/^test:/m.test(read('Makefile') ?? '')) gates.push('make test');
  if (read('Cargo.toml')) gates.push('cargo test');
  if (read('go.mod')) gates.push('go test ./...');
  return gates;
};

/**
 * A line diff of two texts, `-` and `+` for what changes, ` ` for context, by longest common
 * subsequence: the files `init` writes are short.
 * @param {string} a @param {string} b
 */
export const lineDiff = (a, b) => {
  const x = a.split('\n');
  const z = b.split('\n');
  const n = x.length;
  const m = z.length;
  // t[i * (m + 1) + j]: the longest common subsequence of x[i..] and z[j..].
  const t = new Int32Array((n + 1) * (m + 1));
  const at = (/** @type {number} */ i, /** @type {number} */ j) => t[i * (m + 1) + j] ?? 0;
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * (m + 1) + j] = x[i] === z[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (x[i] === z[j]) {
      out.push(`  ${x[i]}`);
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) out.push(`- ${x[i++]}`);
    else out.push(`+ ${z[j++]}`);
  }
  while (i < n) out.push(`- ${x[i++]}`);
  while (j < m) out.push(`+ ${z[j++]}`);
  return out;
};

/** @param {GhResult} r */
const why = (r) => r.stderr.trim() || `exit ${r.status}`;

/**
 * A `gh api` call parsed as JSON; `--paginate --slurp` lists come back flat.
 * @param {Deps} deps @param {string[]} args
 * @returns {Promise<{ ok: true, json: any } | { ok: false, r: GhResult }>}
 */
const ghJson = async (deps, args) => {
  const r = await deps.gh(args);
  if (r.status !== 0) return { ok: false, r };
  try {
    const json = JSON.parse(r.stdout);
    return { ok: true, json: args.includes('--slurp') ? json.flat() : json };
  } catch {
    return { ok: false, r: { ...r, stderr: `GitHub's answer to ${args.join(' ')} was not JSON` } };
  }
};

/**
 * Step 1: everything `init` reads from GitHub, read-only.
 * @param {Deps} deps @param {string} repo
 */
export const inspect = async (deps, repo) => {
  const meta = await ghJson(deps, ['api', `repos/${repo}`]);
  if (!meta.ok) throw new Error(`could not read ${repo} (${why(meta.r)})`);
  const r = meta.json;
  const owner = String(r.owner?.login ?? repo.split('/')[0]);
  const kind = r.owner?.type === 'Organization' ? 'Organization' : 'User';
  const isPrivate = Boolean(r.private);
  const defaultBranch = String(r.default_branch ?? 'main');
  // Whether the token's grants reach the repository at all (#1551): a fine-grained token whose
  // repository access leaves it out can still read a public repository, and GitHub's
  // `permissions` are the account's role there, not the token's, so `admin` alone would say yes
  // while every write fails. Listing the collaborators needs only Metadata: read, which every
  // fine-grained token holds on each repository it covers, and GitHub refuses it to one that
  // doesn't cover the repository. Null when the answer says neither, as a classic token without
  // push access gets.
  const probe = await deps.gh(['api', `repos/${repo}/collaborators?per_page=1`, '--jq', 'length']);
  /** @type {boolean | null} */
  const tokenCovers = probe.status === 0 ? true : NOT_COVERED.test(probe.stderr) ? false : null;
  const admin = Boolean(r.permissions?.admin) && tokenCovers !== false;
  const branch = await deps.gh(['api', `repos/${repo}/branches/${encodeURIComponent(defaultBranch)}`, '--jq', '.name']);
  const hasCommits = branch.status === 0;

  // Rulesets: a private repository on a plan without them answers 403 "Upgrade to GitHub Pro".
  const rs = await ghJson(deps, ['api', `repos/${repo}/rulesets?includes_parents=true&per_page=100`]);
  /** @type {'yes' | 'no' | 'unknown'} */
  let rulesets = 'unknown';
  /** @type {any[]} */
  let rulesetList = [];
  if (rs.ok) {
    rulesets = 'yes';
    rulesetList = rs.json;
  } else if (/upgrade to github pro|make this repository public/i.test(rs.r.stderr)) rulesets = 'no';
  else if (!isPrivate) rulesets = 'yes';

  // The merge queue: an organisation's public repository, or an Enterprise Cloud organisation's
  // private one (K-ADOPT-3). A personal account has none.
  /** @type {'yes' | 'no' | 'unknown'} */
  let mergeQueue = 'no';
  if (kind === 'Organization') {
    if (!isPrivate) mergeQueue = 'yes';
    else {
      const org = await ghJson(deps, ['api', `orgs/${owner}`]);
      const plan = org.ok ? String(org.json?.plan?.name ?? '') : '';
      mergeQueue = plan ? (/enterprise/i.test(plan) ? 'yes' : 'no') : 'unknown';
    }
  }

  // The rulesets that cover the default branch, as GitHub says (#1262), read whole: the list
  // carries no rules. Only an `active` one enforces anything; a `disabled` or `evaluate` one is
  // kept apart and reported, and so is one that applies but couldn't be read.
  const { covering, inactive, unreadable } = await coveringRulesets(deps.gh, repo, rulesetList, defaultBranch);

  const labels = await ghJson(deps, ['api', '--paginate', '--slurp', `repos/${repo}/labels?per_page=100`]);
  if (!labels.ok) throw new Error(`could not list the labels of ${repo} (${why(labels.r)})`);
  const ms = await ghJson(deps, ['api', '--paginate', '--slurp', `repos/${repo}/milestones?state=all&per_page=100`]);
  if (!ms.ok) throw new Error(`could not list the milestones of ${repo} (${why(ms.r)})`);
  const secrets = await ghJson(deps, ['secret', 'list', '-R', repo, '--json', 'name']);
  // The repository's environments (plan 0010 D6), which the adopt skill recommends the deploy
  // environments from; null when the token can't list them.
  const envs = await ghJson(deps, ['api', `repos/${repo}/environments?per_page=100`]);

  return {
    owner,
    kind,
    isPrivate,
    defaultBranch,
    admin,
    tokenCovers,
    hasCommits,
    rulesets,
    mergeQueue,
    covering,
    inactive,
    unreadable,
    // GitHub leaves the merge settings out of its answer to a token that can't read the
    // repository's administration settings, such as a fine-grained token without
    // Administration: read, whatever the person's own role: then they are not known, which is
    // not the same as different. null says so, and nothing claims to set them.
    /** @type {Record<string, unknown> | null} */
    settings: Object.keys(MERGE_SETTINGS).every((k) => k in r) ? {
      allow_squash_merge: r.allow_squash_merge,
      allow_merge_commit: r.allow_merge_commit,
      allow_rebase_merge: r.allow_rebase_merge,
      squash_merge_commit_title: r.squash_merge_commit_title,
      squash_merge_commit_message: r.squash_merge_commit_message,
    } : null,
    labels: new Set(labels.json.map((/** @type {any} */ l) => String(l.name))),
    milestones: new Set(ms.json.map((/** @type {any} */ m) => String(m.title))),
    /** @type {Set<string> | null} null when the token can't list them */
    secrets: secrets.ok ? new Set(secrets.json.map((/** @type {any} */ s) => String(s.name))) : null,
    /** @type {string[] | null} null when the token can't list them */
    environments: envs.ok && Array.isArray(envs.json?.environments) ? envs.json.environments.map((/** @type {any} */ e) => String(e.name)) : null,
  };
};

/** @typedef {Awaited<ReturnType<typeof inspect>>} Inspection */

/** GitHub's refusal to a fine-grained token on a repository its repository access leaves out. */
export const NOT_COVERED = /Resource not accessible by personal access token/i;

/** The merge settings of `K-SHIP-3`: squash only, the PR's title and body as the commit's. */
export const MERGE_SETTINGS = { allow_squash_merge: true, allow_merge_commit: false, allow_rebase_merge: false, squash_merge_commit_title: 'PR_TITLE', squash_merge_commit_message: 'PR_BODY' };

/** The rule that requires `lane-check`'s status check. */
const CHECK_RULE = { type: 'required_status_checks', parameters: { strict_required_status_checks_policy: false, required_status_checks: [{ context: LANE_CHECK }] } };

/**
 * The default branch's ruleset (K-ADOPT-1 step 8): a pull request with no required approval yet
 * (bootstrap, K-ADOPT-6), squash only, no force-push or deletion, `lane-check` required once a
 * job on the default branch reports it (#444), and the merge queue where the plan has one.
 * @param {boolean} mergeQueue @param {boolean} [requireCheck]
 */
export const rulesetBody = (mergeQueue, requireCheck = true) => ({
  name: RULESET_NAME,
  target: 'branch',
  enforcement: 'active',
  conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
  rules: [
    { type: 'deletion' },
    { type: 'non_fast_forward' },
    {
      type: 'pull_request',
      parameters: {
        required_approving_review_count: 0,
        dismiss_stale_reviews_on_push: false,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_review_thread_resolution: false,
        allowed_merge_methods: ['squash'],
      },
    },
    ...(requireCheck ? [CHECK_RULE] : []),
    ...(mergeQueue
      ? [
          {
            type: 'merge_queue',
            parameters: {
              merge_method: 'SQUASH',
              grouping_strategy: 'ALLGREEN',
              min_entries_to_merge: 1,
              max_entries_to_build: 5,
              max_entries_to_merge: 5,
              min_entries_to_merge_wait_minutes: 5,
              check_response_timeout_minutes: 60,
            },
          },
        ]
      : []),
  ],
});

/**
 * Whether the default branch merges through a merge queue (#459): one of the rulesets that cover
 * it has one, or, where none covers it yet, the ruleset `init` creates or asks for has one, on a
 * plan that has the queue (`rulesetBody`).
 * @param {{ rulesets: string, mergeQueue: string, covering: any[] }} s
 */
export const mergesThroughQueue = (s) => (s.covering.length ? mergeQueueOn(s.covering) : s.rulesets !== 'no' && s.mergeQueue === 'yes');

/** The gap `rulesetGaps` names for a status check the ruleset doesn't require. @param {string} check */
export const requiredCheckGap = (check) => `require the status check "${check}"`;

/**
 * What the rulesets covering the default branch lack of `K-ADOPT-1` step 8, one line each.
 * @param {any[]} covering
 */
export const rulesetGaps = (covering) => {
  const rules = covering.flatMap((s) => s.rules ?? []);
  const has = (/** @type {string} */ t) => rules.some((r) => r.type === t);
  const gaps = [];
  if (!has('pull_request')) gaps.push('require a pull request before merging');
  if (!has('non_fast_forward')) gaps.push('block force pushes');
  if (!has('deletion')) gaps.push('restrict deletions');
  const methods = rules.filter((r) => r.type === 'pull_request').flatMap((r) => r.parameters?.allowed_merge_methods ?? ['merge', 'squash', 'rebase']);
  if (has('pull_request') && methods.some((m) => m !== 'squash')) gaps.push('allow the squash merge method only');
  const checks = rules.filter((r) => r.type === 'required_status_checks').flatMap((r) => r.parameters?.required_status_checks ?? []).map((c) => c.context);
  if (!checks.includes(LANE_CHECK)) gaps.push(requiredCheckGap(LANE_CHECK));
  return gaps;
};

/** The review lane, the one the review trigger is for. */
export const REVIEW_LANE = 'agent-review';
/** The note's start when the diagnose lane is dropped for want of a deploy lane. */
export const DIAGNOSE_DROPPED = 'The deploy diagnose lane was left out';
/**
 * The deploy lane's diagnose lane (plan 0010 D8): opt-in, by `--lanes` or **Customise** as any lane
 * outside the features, and only beside a declared deploy lane, whose failed runs it reads.
 */
export const DIAGNOSE_LANE = 'agent-deploy-diagnose';

/** @typedef {'yes' | 'codes' | 'no'} Consent */
/** @typedef {'flag' | 'asked' | 'inferred' | 'default'} Source */
/** @typedef {{ source: Source, reason: string }} Why */
/** @typedef {import('./callers.mjs').Feature} Feature */

/** Where the caveats of sharing are, beyond what the consent question says itself (plan 0007 G1). */
export const SHARING_PAGE = 'docs/sharing.md';
/** The sharing page at the release init runs from. @param {string} release */
export const sharingUrl = (release) => `https://github.com/yedeya-labs/kanon/blob/${release}/${SHARING_PAGE}`;

/**
 * An option of a question: the value it sets, its label and its one-line consequence (plan 0007
 * §3 and §9), and the words a terminal answer may name it by besides its number and its label.
 * @template T
 * @typedef {{ value: T, label: string, does: string, names?: string[] }} Option
 */

/** Q1 (plan 0007 §3): the feature, or the lanes one by one. Its options are the features' titles and `does`, then Customise. */
export const FEATURE_QUESTION = 'What should Kanon do in this repo?';
/** Q1's last option, the advanced one. @type {Option<string>} */
export const CUSTOMISE = { value: 'custom', label: 'Customise', does: 'Choose lane by lane (advanced).', names: ['custom', 'customise', 'customize'] };

/**
 * Q2 (plan 0007 §3), which pull requests the Reviewer reviews. Not asked until step G7 builds the
 * review lane's trigger without a label: until then one option is no decision, and the trigger is
 * the summary's `labelled` line.
 */
export const REVIEW_TRIGGER_QUESTION = 'Which pull requests should the Reviewer review?';
/** @type {Array<Option<'labelled' | 'every-pr'>>} */
export const REVIEW_TRIGGER_OPTIONS = [
  { value: 'labelled', label: 'Only labelled ones', does: 'Only pull requests you label `review:please` get a verdict.' },
  { value: 'every-pr', label: 'Every pull request', does: "Each member's pull request gets a verdict when its CI finishes, one model run per pushed head." },
];

/** Q3 (plan 0007 §3): the adoption record's `## Data` section (K-LAYOUT-10). */
export const DATA_QUESTION = 'Does this repo hold private or sensitive material?';
/** @type {Array<Option<boolean>>} */
export const DATA_OPTIONS = [
  { value: true, label: 'Yes', does: 'The record says so; the lanes still read the files and diffs they need.', names: ['y'] },
  { value: false, label: 'No', does: 'The record says it holds none.', names: ['n'] },
];

/**
 * Q4 (plan 0007 §3), the one consent question, which sets telemetry, where upstream findings go
 * and their evidence. Its second sentence, and *Yes*'s consequence, are the disclosure ADR 0007
 * and `K-OBS-16` require the question itself to make (Owner decision 15): the evidence text may
 * rarely hold personal data, and it is read by Kanon's maintainer and a third-party decision
 * provider. The readers named are the evidence's, never the run data's, which only Kanon's store
 * holds. `<link>` is the sharing page at the pinned release (`consentQuestion`). The adopt skill
 * asks it word for word.
 */
export const CONSENT_QUESTION = 'Help improve Kanon by sharing anonymous run data and the Kanon bugs your lanes find? Evidence text may rarely hold personal data; details: <link>.';
/** The consent question with its link. @param {string} release */
export const consentQuestion = (release) => CONSENT_QUESTION.replace('<link>', sharingUrl(release));

/**
 * The line the consent question carries after its own words when jobs of the repository already
 * hold `id-token: write` and the adoption record doesn't accept them (#631): a yes makes each a
 * possible writer to the telemetry store, so the person hears it before answering, not from
 * doctor after the pull request. Empty when there is none.
 * @param {Array<{ workflow: string, job: string }>} holders @param {string} defaultBranch
 */
export const holdersNote = (holders, defaultBranch) => {
  if (!holders.length) return '';
  const named = holders.map((h) => `${h.workflow.replace(/^\.github\/workflows\//, '')} job ${h.job}`).join(', ');
  return holders.length === 1
    ? `On ${defaultBranch}, a job that already holds id-token: write could then write to Kanon's telemetry store: ${named}. Narrow its grant, or accept it in docs/qa/adoption.md (kanon init lists it).`
    : `On ${defaultBranch}, ${holders.length} jobs that already hold id-token: write could then write to Kanon's telemetry store: ${named}. Narrow their grants, or accept each in docs/qa/adoption.md (kanon init lists them).`;
};
/** @type {Array<Option<Consent>>} */
export const CONSENT_OPTIONS = [
  { value: 'yes', label: 'Yes', does: "Run data, and scrubbed bug evidence read by Kanon's maintainer and a third-party decision provider.", names: ['y'] },
  { value: 'codes', label: 'Codes only', does: 'Run data, and Kanon bugs as codes with no text.', names: ['codes'] },
  { value: 'no', label: 'No', does: 'Nothing leaves this repo; Kanon bugs stay drafts here.', names: ['n'] },
];
/**
 * What each consent level sets (plan 0007 §3). *Yes* is `sent with evidence` whatever the feature
 * (Owner decision 7): the record holds what the person consented to.
 * @type {Record<Consent, { telemetry: boolean, upstreamFindings: import('../scripts/lib/upstream-findings.mjs').Value, upstreamEvidence: boolean | null }>}
 */
export const CONSENT_LEVELS = {
  yes: { telemetry: true, upstreamFindings: 'sent with evidence', upstreamEvidence: true },
  codes: { telemetry: true, upstreamFindings: 'sent', upstreamEvidence: false },
  no: { telemetry: false, upstreamFindings: 'drafted', upstreamEvidence: null },
};
/**
 * The consent level a telemetry answer and an upstream-findings value make, or null for a
 * combination no level names, such as telemetry with `drafted`, or `filed here`.
 * @param {boolean} telemetry @param {string} upstreamFindings
 * @returns {Consent | null}
 */
export const consentOf = (telemetry, upstreamFindings) =>
  /** @type {Consent | undefined} */ (Object.entries(CONSENT_LEVELS).find(([, l]) => l.telemetry === telemetry && l.upstreamFindings === upstreamFindings)?.[0]) ?? null;

/** Q5 (plan 0007 §3), asked after the summary. */
export const CONFIRM_QUESTION = 'Install Kanon with these settings?';
/** @type {Array<Option<'install' | 'change' | 'stop'>>} */
export const CONFIRM_OPTIONS = [
  { value: 'install', label: 'Install', does: 'Writes the files and makes the changes init lists; it commits nothing.', names: ['i', 'y', 'yes'] },
  { value: 'change', label: 'Change something', does: 'Pick a line of the summary to change.', names: ['change', 'c'] },
  { value: 'stop', label: 'Stop', does: 'Nothing is written.', names: ['s', 'n', 'no'] },
];
/** The groups of the summary's lines that **Change something** offers, each asked in today's shape. */
export const CHANGE_GROUPS = ['People', 'Lanes and Apps', 'Gates, database and delegation', 'Labels, plugin and pin', 'Data and sharing', 'Claude credential', 'Deploy environments', 'Chat channel'];

/** The deploy environments' question, asked at the terminal only through **Change something** (plan 0010 D6). */
export const DEPLOY_QUESTION = "The deploy lane's environments, comma-separated, in deploy order, the last being production; or none for no deploy lane";

/** @typedef {'slack' | 'webhook' | 'hook' | 'none'} Chat */
/** @typedef {import('./doctor.mjs').NotifyRequirements} NotifyRequirements */

/** The release's `notify` entry (plan 0011 §9), or null for a release before it. @param {Requirements} req @returns {NotifyRequirements | null} */
export const notifyOf = (req) => /** @type {any} */ (req).notify ?? null;

/**
 * The lanes that post to a chat channel, each through its kind's `notify` job (plan 0011 §4). The
 * deploy lane, which posts too, is not one of them: no answer chooses it, a declared environment
 * does (`deployKinds`).
 * @param {Requirements} req
 */
export const notifyingLanes = (req) => Object.values(notifyOf(req)?.kinds ?? {}).flatMap((k) => k.lanes).filter((l) => Object.hasOwn(req.lanes, l));

/**
 * The message kinds the deploy lane posts, each with its secret (plan 0011 N9): the kinds whose
 * `notify` job is in the lane's per-environment workflow at this release. None before the release
 * whose `deploy.yml` has one, so its caller maps nothing there.
 * @param {Requirements} req @returns {Array<{ kind: string, secret: string }>}
 */
export const deployKinds = (req) => {
  const d = deployOf(req);
  if (!d) return [];
  return Object.entries(notifyOf(req)?.kinds ?? {}).filter(([, k]) => k.lanes.includes(d.workflows.environment)).map(([kind, k]) => ({ kind, secret: k.secret }));
};

/**
 * Whether the answers post to a chat channel (plan 0011 §10.1): a chosen lane posts, or a deploy
 * environment is declared and the release's deploy lane announces its deploys.
 * @param {string[]} lanes @param {string[]} environments @param {Requirements} req
 */
export const postsToChat = (lanes, environments, req) => lanes.some((l) => notifyingLanes(req).includes(l)) || (environments.length > 0 && deployKinds(req).length > 0);

/**
 * The chat question (plan 0011 §10.1, decision 11), asked only when the chosen lanes post to a chat
 * channel and no notify hook at `.github/actions/notify/action.yml` answers it already. The adopt
 * skill asks it word for word. What posts is named in it: the digests, the release announcements
 * (kanon#1190) and the deploy announcements, whichever do, in that order (`chatAsk`).
 * @param {string[]} what
 */
const chatAsk = (what) =>
  `Post ${what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what.at(-1)}` : what[0]} to a chat channel? Kanon ships a Slack hook and a generic webhook hook, or you can write your own.`;
export const CHAT_QUESTION = 'Post digests to a chat channel? Kanon ships a Slack hook and a generic webhook hook, or you can write your own.';
/** The chat question when the deploy lane is the only thing that posts (plan 0011 §10.1). */
export const CHAT_QUESTION_DEPLOY = 'Post deploy announcements to a chat channel? Kanon ships a Slack hook and a generic webhook hook, or you can write your own.';
/** The chat question when the digests and the deploy lane both post (plan 0011 §10.1). */
export const CHAT_QUESTION_BOTH = 'Post digests and deploy announcements to a chat channel? Kanon ships a Slack hook and a generic webhook hook, or you can write your own.';
/** The chat question when the release announcement is the only thing that posts (kanon#1190). */
export const CHAT_QUESTION_RELEASE = 'Post release announcements to a chat channel? Kanon ships a Slack hook and a generic webhook hook, or you can write your own.';

/** The message kind a release announcement is (kanon#1190), which no digest is. */
const RELEASE_KIND = 'release';

/**
 * The chat question's words for what posts (plan 0011 §10.1): the digests, the release
 * announcements and the deploy lane's announcements, each where it posts.
 * @param {string[]} lanes @param {string[]} environments @param {Requirements} req
 */
export const chatQuestion = (lanes, environments, req) => {
  const releases = notifyOf(req)?.kinds[RELEASE_KIND]?.lanes ?? [];
  const posting = lanes.filter((l) => notifyingLanes(req).includes(l));
  const digests = posting.some((l) => !releases.includes(l));
  const announces = posting.some((l) => releases.includes(l));
  const deploys = environments.length > 0 && deployKinds(req).length > 0;
  return chatAsk([...(digests ? ['digests'] : []), ...(announces ? ['release announcements'] : []), ...(deploys ? ['deploy announcements'] : [])]);
};
/** Its options, Kanon's Slack hook recommended (decision 11). @type {Array<Option<Chat>>} */
export const CHAT_OPTIONS = [
  { value: 'slack', label: "Kanon's Slack hook", does: 'init writes it at .github/actions/notify/action.yml; the digests post through Slack incoming webhooks you create, one secret per kind.', names: ['slack'] },
  { value: 'webhook', label: "Kanon's generic webhook hook", does: 'init writes it; each kind posts its message as JSON to a URL you choose, one secret per kind.', names: ['webhook'] },
  { value: 'hook', label: 'My own hook', does: 'init writes a stub hook that fails by name until you fill it; nothing posts until then.', names: ['hook', 'own'] },
  { value: 'none', label: 'None', does: 'No hook; nothing posts; the daily digest still runs its health checks, and no model runs for posts.', names: ['none', 'n'] },
];
/**
 * What each chat answer writes as the adoption record's `- **Chat channel:**` bullet under
 * `## Choices` (plan 0011 §10.2, `K-ADOPT-1` step 10).
 * @type {Record<Chat, string>}
 */
export const CHAT_RECORD = {
  slack: "Slack, through Kanon's Slack hook (one secret per kind)",
  webhook: "a JSON webhook, through Kanon's generic webhook hook",
  hook: 'our own hook, .github/actions/notify',
  none: 'none yet',
};
/** The notify hook's path, from the release's `notify` entry. @param {Requirements} req */
const hookPathOf = (req) => notifyOf(req)?.hook.path ?? NOTIFY_HOOK_PATH;
/** Slack's page on incoming webhooks (plan 0011 §13), where the Slack steps' webhooks are made. */
export const SLACK_WEBHOOKS_PAGE = 'https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks';
/** What each message kind is called in a person's step. @type {Record<string, string>} */
const KIND_WORDS = { 'project-digest': 'daily project digest', 'weekly-digest': 'weekly digest', deploy: 'deploy announcement', release: 'release announcement' };
/** The step id of each kind's chat secret (plan 0011 §10.2), the deploy lane's, `secret.chat-deploy`, only where an environment is declared. */
const CHAT_STEPS = [{ kind: 'project-digest', id: 'secret.chat-project-digest' }, { kind: 'weekly-digest', id: 'secret.chat-weekly-digest' }, { kind: 'deploy', id: 'secret.chat-deploy' }, { kind: 'release', id: 'secret.chat-release' }];
/** The answer an existing hook infers (plan 0011 §10.1), from its kind as the `notify` block names it. @type {Record<'slack' | 'webhook' | 'custom', Chat>} */
const CHAT_OF_HOOK = { slack: 'slack', webhook: 'webhook', custom: 'hook' };

/**
 * The stub hook `--chat hook` writes (plan 0011 §10.2): a composite action declaring the four
 * inputs the `notify` job passes (§6.1), whose one step fails by name, so a `notify` job run before
 * the adopter fills it fails there, saying which file to fill. `init` never overwrites a hook.
 * @param {string[]} inputs the hook's inputs, from the release's `notify` entry
 */
export const chatHookStub = (inputs) => {
  /** @type {Record<string, string>} */
  const said = {
    'message-v1': 'Path to the validated message, version 1, as JSON.',
    text: "Path to the message's plain-text rendering.",
    kind: "The message's kind.",
    secret: "This kind's secret: whatever your hook needs to post it.",
  };
  return [
    `# Your own notify hook (docs/notifications.md in Kanon). \`kanon init\` wrote this stub, which fails`,
    '# until you replace its step with your own; it never overwrites this file.',
    'name: notify',
    "description: Posts Kanon's notifications to your chat system, once you replace the stub's step.",
    'inputs:',
    ...inputs.flatMap((k) => [`  ${k}:`, `    description: ${JSON.stringify(said[k] ?? "Passed by Kanon's notify job.")}`, '    required: true']),
    'runs:',
    '  using: composite',
    '  steps:',
    '    - shell: bash',
    '      run: |',
    `        echo "::error file=${NOTIFY_HOOK_PATH}::${NOTIFY_HOOK_PATH} is the stub kanon init wrote: replace its step with your own hook (docs/notifications.md in Kanon)."`,
    '        exit 1',
    '',
  ].join('\n');
};

/**
 * The hook file a chat answer writes at `.github/actions/notify/action.yml` (plan 0011 §7.1):
 * Kanon's prebuilt hook for `slack` and `webhook`, its one step's Kanon reference pinned at
 * `release`, the pin `init` writes everywhere (plan 0012 decision 5): byte for byte Kanon's copy
 * but for that pin. Kanon's copy names the candidate's tag, which exists from the candidate's cut
 * (kanon#1557), and a stable pin writes `vX.Y.Z` in its place. The stub for `hook`; nothing for
 * `none`.
 * @param {Chat | null} chat @param {Requirements} req @param {string} release
 * @returns {string | null}
 */
export const chatHookFile = (chat, req, release) => {
  const notify = notifyOf(req);
  if (!notify || !chat || chat === 'none') return null;
  if (chat === 'hook') return chatHookStub(notify.hook.inputs);
  const prebuilt = notify.prebuilt[chat];
  if (!prebuilt) return null;
  const text = readFileSync(new URL(`../${prebuilt.hook}`, import.meta.url), 'utf8');
  const action = prebuilt.action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(uses:\\s*yedeya-labs/kanon/${action}@)[^\\s#]+`), (_, head) => `${head}${release}`);
};

/**
 * The line of a caller that maps the secret the kind secrets replace (plan 0011 decision 17).
 * @param {NotifyRequirements} notify
 */
const legacyLine = (notify) => new RegExp(`^([ \\t]*)${notify.legacySecret}:[ \\t]*\\$\\{\\{\\s*secrets\\.${notify.legacySecret}\\s*\\}\\}[ \\t]*(?:#.*)?\\n?`, 'm');

/**
 * Whether a caller's text maps `DIGEST_WEBHOOK`, which no lane takes since plan 0011's N7.
 * @param {string | null} text @param {Requirements} req
 */
export const mapsLegacyChat = (text, req) => {
  const notify = notifyOf(req);
  return Boolean(notify && text && legacyLine(notify).test(text));
};

/**
 * A caller of a notifying lane with its `DIGEST_WEBHOOK` line swapped for the lane's kind secret
 * (plan 0011 decision 17), or the line dropped where the caller maps that secret already. Null
 * when it calls no notifying lane or maps no `DIGEST_WEBHOOK`.
 * @param {string | null} text @param {Requirements} req
 * @returns {string | null}
 */
export const legacyChatSwap = (text, req) => {
  const notify = notifyOf(req);
  if (!notify || !text) return null;
  const kind = Object.values(notify.kinds).find((k) => k.lanes.some((l) => text.includes(callsLane(l))));
  const m = legacyLine(notify).exec(text);
  if (!kind || !m) return null;
  const mapped = new RegExp(`^[ \\t]*${kind.secret}:`, 'm').test(text);
  return text.replace(legacyLine(notify), mapped ? '' : `${m[1]}${kind.secret}: \${{ secrets.${kind.secret} }}\n`);
};

/**
 * A notifying lane's caller with `DIGEST_WEBHOOK` mapped, its `secrets:` rewritten (plan 0011
 * §10.1, decision 17): the lane refuses the old secret, so the caller wouldn't start. Only for a
 * caller that calls its lane at `release`, where the secrets are the one change: a caller pinned
 * at another release is the upgrade's to move, its secrets in the same edit as its pin, since a
 * lane before the clean break declares no kind secret. Null when there is nothing to rewrite.
 * @param {string | null} text @param {string} lane @param {Requirements} req @param {string} release
 * @returns {string | null}
 */
export const legacyChatRewrite = (text, lane, req, release) =>
  text && text.includes(`${callsLane(lane)}${release}`) && notifyingLanes(req).includes(lane) ? legacyChatSwap(text, req) : null;

/** How to ask for a review (plan 0007 §3), said in the summary when the review lane is chosen. */
export const REVIEW_HOW = 'To get a review, add the label `review:please` to the pull request; the Reviewer posts its verdict once CI has finished. After a verdict, push a new commit, or remove and add the label again, to ask for another look.';

/**
 * A question with options, asked at the terminal: the question, then each option numbered with
 * its label and its consequence, the recommended one first and marked `(Recommended)`. The answer
 * is a number, a label or one of the option's names. Pressing Enter takes `fallback`, shown in
 * brackets: the question was shown, so Enter is the person's answer to it (Owner decision 16 of
 * plan 0007). Any other answer takes `otherwise`, the safe side, so nothing is chosen on a guess:
 * for the consent question Enter is Yes, the recommended answer, and an answer it doesn't know is
 * No.
 * @template T
 * @param {Pick<Deps, 'ask'>} deps @param {string} question @param {Array<Option<T>>} options @param {T} recommended @param {T} fallback @param {T} [otherwise]
 * @returns {Promise<T>}
 */
export const choose = async (deps, question, options, recommended, fallback, otherwise = fallback) => {
  const ordered = [...options.filter((o) => o.value === recommended), ...options.filter((o) => o.value !== recommended)];
  const text = [question, ...ordered.map((o, i) => `  ${i + 1}. ${o.label}${o.value === recommended ? ' (Recommended)' : ''}: ${o.does}`), `Answer 1-${ordered.length}, or a name`].join('\n');
  const fb = /** @type {Option<T>} */ (ordered.find((o) => o.value === fallback) ?? ordered[0]);
  const answer = (await deps.ask(text, fb.label)).trim().toLowerCase();
  const n = /^\d+$/.test(answer) ? Number(answer) : 0;
  const hit = ordered[n - 1] ?? ordered.find((o) => o.label.toLowerCase() === answer || (o.names ?? []).includes(answer));
  if (hit) return hit.value;
  return answer === '' ? fb.value : otherwise;
};

/**
 * A feature's lanes here: its own, and each conditional lane whose condition holds (plan 0007 §2).
 * @param {Feature} f @param {(lane: string) => boolean} met
 */
export const featureLanes = (f, met) => [...f.lanes, ...Object.keys(f.conditional ?? {}).filter((l) => met(l))];

/**
 * The feature a set of lanes makes up: the one whose lanes it holds, and no lane beyond them but
 * its conditional ones; `custom` when none does.
 * @param {string[]} lanes @param {Feature[]} features
 * @returns {string}
 */
export const featureOf = (lanes, features) =>
  features.find((f) => f.lanes.every((l) => lanes.includes(l)) && lanes.every((l) => f.lanes.includes(l) || Object.hasOwn(f.conditional ?? {}, l)))?.feature ?? 'custom';

/**
 * The features as `init`'s JSON gives them (plan 0007 §6), from the requirements file: each one's
 * lanes, its conditional lanes with their conditions and whether each holds here, the lanes it
 * leaves out, its Apps, the secrets its lanes map (a caller's optional ones aside) and the steps
 * left to a person. The secrets name the Claude credential `claudeAuth` names (plan 0009 §9).
 * @param {Requirements} req @param {(lane: string) => boolean} met @param {ClaudeAuth} [claudeAuth]
 */
export const featureCatalogue = (req, met, claudeAuth = 'subscription') =>
  (req.features ?? []).map((f) => {
    const all = [...f.lanes, ...Object.keys(f.conditional ?? {})];
    return {
      feature: f.feature,
      title: f.title,
      does: f.does,
      lanes: f.lanes,
      conditional: Object.entries(f.conditional ?? {}).map(([lane, c]) => ({ lane, condition: c.condition, met: met(lane) })),
      leftOut: Object.entries(f.leftOut ?? {}).map(([lane, reason]) => ({ lane, reason })),
      apps: f.apps,
      secrets: [...new Set(all.flatMap((l) => (req.lanes[l] ? callerSecrets(req.lanes[l], claudeAuth) : []).filter((n) => !(req.lanes[l]?.optionalSecrets ?? []).includes(n))))],
      steps: f.steps,
    };
  });

/** The gates answer: comma-separated commands, or none. @param {string} answer */
const parseGates = (answer) => (/^none( yet)?$/i.test(answer.trim()) ? [] : answer.split(',').map((x) => x.trim()).filter(Boolean));

/** The lanes question, today's, for Customise. @param {Pick<Deps, 'ask'>} deps @param {Requirements} req @param {string[]} fallback */
const askLanes = async (deps, req, fallback) =>
  parseLanes(await deps.ask(`Which lanes to install? (${Object.keys(req.lanes).map((l) => l.slice(6)).join(', ')})`, fallback.map((l) => l.slice(6)).join(',')), req);

/** The Releaser's question, in today's shape, for a repository that calls Kanon's release workflow. */
export const RELEASER_QUESTION = 'Create the optional Releaser App, so the release PR runs CI (docs/release.md, "With the Releaser")?';
/**
 * The same question for a repository that calls none (kanon#1553): a yes writes the release
 * workflow too. With a deploy environment init writes the workflow whatever the answer, and the
 * Releaser is what makes a release start the deploy lane.
 */
export const RELEASES_QUESTION = 'Release with Kanon\'s release workflow, which init writes, and create the optional Releaser App, so the release PR runs CI (docs/release.md)?';

/**
 * What `askAll` infers from: the token's login, the suggested gates, git's name and email, the
 * requirements, the lanes the repository calls, whether it calls the release workflow, the
 * owner's Apps it could reuse, the user owners of `*` in CODEOWNERS, why a test database is
 * inferred (or null), whether a workflow runs Kanon's DCO check, whether the default branch has a
 * commit, whether the repository is private, whether a feature's conditional lane's condition
 * holds here, the release init runs from, the repository's secret names (null when the token
 * can't list them), the Claude credential each installed model lane's caller maps, and the jobs
 * that hold `id-token: write` that nothing accepts yet, with the default branch they run on, the
 * deploy environments the adoption record declares, and the kind of the notify hook the checkout
 * has (null for none).
 * @typedef {{ login: string, gates: string[], gitName: string, gitEmail: string, req: Requirements,
 *   installed?: string[], releases?: boolean, reusable?: (identities: string[]) => Array<{ app: string, slug: string, from?: string }>,
 *   codeowners?: string[] | null, database?: string | null, runsDco?: boolean, hasCommits?: boolean, isPrivate?: boolean,
 *   met?: (lane: string) => boolean, release?: string, secrets?: Set<string> | null,
 *   claudeMapped?: ClaudeAuth[], holders?: Array<{ workflow: string, job: string }>, defaultBranch?: string, declaredEnvironments?: string[], deployCallerTaken?: boolean,
 *   chatHook?: 'slack' | 'webhook' | 'custom' | null }} AskContext
 */

/**
 * The deploy environments that announce through the chat answer (plan 0011 N9): the declared ones,
 * none where the deploy caller's path holds the project's own workflow (`deploy.caller-taken`),
 * since `init` then writes no deploy caller to map the announcement's secret.
 * @param {string[]} environments @param {AskContext} ctx
 */
const announcing = (environments, ctx) => (ctx.deployCallerTaken ? [] : environments);

/**
 * Q1's terms here: the recommended feature, the one the lanes the repository calls make up, else
 * Review; what Enter and `--yes` take, that same feature, or `custom` for lanes no feature makes
 * up, and Review when it calls none; and each feature's lanes, with the conditional ones whose
 * condition holds or that the repository calls.
 * @param {AskContext} ctx
 */
const featureTerms = (ctx) => {
  const features = ctx.req.features ?? [];
  const installed = ctx.installed ?? [];
  const met = ctx.met ?? (() => false);
  const here = installed.length && features.length ? featureOf(installed, features) : null;
  const fallback = here ?? 'review';
  const lanesFor = (/** @type {string} */ id) => {
    const f = features.find((x) => x.feature === id);
    return f ? featureLanes(f, (l) => met(l) || installed.includes(l)) : [...DEFAULT_LANES];
  };
  return { features, recommended: here && here !== 'custom' ? here : 'review', lanes: fallback === 'custom' ? installed : lanesFor(fallback), lanesFor };
};

/**
 * Q1 at the terminal, and the lane question after Customise.
 * @param {Pick<Deps, 'ask'>} deps @param {AskContext} ctx @param {string[]} current
 */
const askFeature = async (deps, ctx, current) => {
  const t = featureTerms(ctx);
  if (!t.features.length) return askLanes(deps, ctx.req, current);
  /** @type {Array<Option<string>>} */
  const options = [...t.features.map((f) => ({ value: f.feature, label: f.title, does: f.does, names: [f.feature] })), CUSTOMISE];
  const picked = await choose(deps, FEATURE_QUESTION, options, t.recommended, featureOf(current, t.features));
  return picked === 'custom' ? askLanes(deps, ctx.req, current) : t.lanesFor(picked);
};

/**
 * The answers that follow from others, unless a flag or the person gave them: the feature the
 * lanes make up, the review trigger, the delegation, whether to reuse the owner's Apps, and the
 * consent level the sharing answers make (plan 0007 §4). Run again after **Change something**.
 * @param {Answers} a @param {AskContext} ctx @param {Given} [g]
 */
export const derive = (a, ctx, g = {}) => {
  const why = a.why;
  const fixed = (/** @type {string} */ f) => why[f]?.source === 'flag' || why[f]?.source === 'asked';
  // THE CHAT CHANNEL (plan 0011 §10): an answer only where a chosen lane posts to a chat channel,
  // or a declared deploy environment announces its deploys.
  // A lane a feature holds only with a notify hook (the weekly digest) comes in with any answer
  // that writes one, and stays out with none, which installs the project digest alone (decision 12);
  // a lane named in --lanes stays, since the person chose it by name.
  const hookPath = notifyOf(ctx.req)?.hook.path;
  if (!postsToChat(a.lanes, announcing(a.deployEnvironments ?? [], ctx), ctx.req)) {
    if (g.chat && !a.notes.some((n) => n.startsWith('--chat'))) a.notes.push('--chat was given, and the lanes chosen post to no chat channel, so it is dropped.');
    a.chat = null;
    why.chat = { source: 'default', reason: 'no chosen lane posts to a chat channel' };
  } else {
    if (a.chat === null) {
      const c = chatOf(ctx);
      [a.chat, why.chat] = [c.value, c.why];
    }
    const hooked = (ctx.req.features ?? []).flatMap((f) => Object.entries(f.conditional ?? {})).filter(([, c]) => hookPath && c.hook === hookPath).map(([l]) => l);
    if (a.chat === 'none' && !(why.lanes?.source === 'flag' && !g.feature)) {
      const dropped = a.lanes.filter((l) => hooked.includes(l));
      a.lanes = a.lanes.filter((l) => !hooked.includes(l));
      for (const l of dropped) {
        const line = `${l} was left out: it posts only through a notify hook at ${hookPath}, and the chat answer is none.`;
        if (!a.notes.includes(line)) a.notes.push(line);
      }
    } else {
      const f = ctx.req.features?.find((x) => x.feature === featureOf(a.lanes, ctx.req.features ?? []));
      for (const l of Object.keys(f?.conditional ?? {})) if (hooked.includes(l) && !a.lanes.includes(l)) a.lanes.push(l);
    }
  }
  a.feature = ctx.req.features?.length ? featureOf(a.lanes, ctx.req.features) : 'custom';
  why.feature = why.lanes ?? { source: 'default', reason: '' };
  if (!a.lanes.includes(REVIEW_LANE)) {
    // A Customise without the review lane drops the trigger (plan 0007 §3, Q2).
    if (g.reviewTrigger && !a.notes.some((n) => n.startsWith('--review-trigger'))) a.notes.push('--review-trigger was given, and the lanes chosen have no review lane, so it is dropped.');
    a.reviewTrigger = null;
    why.reviewTrigger = { source: 'default', reason: 'no review lane' };
  } else {
    a.reviewTrigger = 'labelled';
    why.reviewTrigger = { source: g.reviewTrigger ? 'flag' : 'default', reason: '' };
  }
  // THE DIAGNOSE LANE NEEDS THE DEPLOY LANE (plan 0010 D8): without a declared environment, or with
  // the deploy caller's path holding a workflow of the project's own (so init writes no deploy
  // caller, #956), there is no deploy caller for it to follow, so it is dropped, and the person told.
  if (a.lanes.includes(DIAGNOSE_LANE) && (!a.deployEnvironments.length || ctx.deployCallerTaken)) {
    a.lanes = a.lanes.filter((l) => l !== DIAGNOSE_LANE);
    const why = !a.deployEnvironments.length
      ? 'no deploy environment is declared. Give --deploy-environments too.'
      : `${DEPLOY_CALLER_PATH} is a deploy workflow of your own, so init writes no deploy caller for it to follow (deploy.caller-taken).`;
    if (!a.notes.some((n) => n.startsWith(DIAGNOSE_DROPPED))) a.notes.push(`${DIAGNOSE_DROPPED}: it diagnoses the deploy lane's failed runs, and ${why}`);
  }
  if (!fixed('delegation')) {
    const author = identitiesOf(a.lanes, ctx.req).includes('author');
    const named = Boolean(ctx.gitName && ctx.gitEmail);
    a.delegation = author && ctx.runsDco && named ? { name: ctx.gitName, email: ctx.gitEmail } : null;
    why.delegation = {
      source: 'inferred',
      reason: !author ? 'no Author lane' : !ctx.runsDco ? 'no Kanon DCO check' : !named ? "git's user.name or user.email is unset" : "an Author lane and Kanon's DCO check",
    };
  }
  // THE RELEASER (plan 0005 §3.1; kanon#1553): on where the repository calls Kanon's release
  // workflow, and with a deploy environment whose lane init writes, since a release the
  // workflow's token makes starts no deploy run (plan 0010 §3); off otherwise, unless a flag or the
  // person says. Either way, init writes the release workflow where the answer or the deploy lane
  // needs it (`writesRelease`).
  if (!fixed('releaser')) {
    const deploying = a.deployEnvironments.length > 0 && !ctx.deployCallerTaken;
    a.releaser = Boolean(ctx.releases) || deploying;
    why.releaser = {
      source: 'inferred',
      reason: ctx.releases ? "the repository calls Kanon's release workflow" : deploying ? 'a deploy environment: a release made without the Releaser starts no deploy run' : 'no release workflow',
    };
  }
  // AN APP THE OWNER ALREADY HAS (#363): reused unless a flag or the person says otherwise, since
  // a second set doubles the Apps and keys the owner manages; null when there is none to reuse.
  const found = ctx.reusable?.(appIdentities(a, ctx.req)) ?? [];
  if (!found.length) {
    a.reuseApps = null;
    why.reuseApps = { source: 'inferred', reason: 'the owner has none the register lacks' };
  } else {
    if (!fixed('reuseApps')) why.reuseApps = { source: 'inferred', reason: 'the owner already has them' };
    a.reuseApps ??= true;
  }
  a.consent = consentOf(a.telemetry, a.upstreamFindings);
  return a;
};

/**
 * The chat answer the repository gives without a question (plan 0011 §10.1): the kind of the hook
 * at `.github/actions/notify/action.yml`, read as the `notify` block reads it, Kanon's Slack or
 * generic webhook hook, or any other as `hook`, the project's own; with no hook, `none` by default,
 * since only an explicit answer writes a hook. A caller that still maps `DIGEST_WEBHOOK` infers
 * nothing: the lanes take one secret per kind, through a hook (decision 17).
 * @param {AskContext} ctx
 * @returns {{ value: Chat, why: Why, asks: boolean }}
 */
export const chatOf = (ctx) => {
  const path = notifyOf(ctx.req)?.hook.path ?? NOTIFY_HOOK_PATH;
  if (ctx.chatHook) {
    const name = { slack: "Kanon's Slack hook", webhook: "Kanon's generic webhook hook", custom: 'a hook of your own' }[ctx.chatHook];
    return { value: CHAT_OF_HOOK[ctx.chatHook], why: { source: 'inferred', reason: `from ${path}, ${name}` }, asks: false };
  }
  return { value: 'none', why: { source: 'default', reason: 'no notify hook, and only an answer writes one' }, asks: true };
};

/** @typedef {'subscription' | 'api-key'} ClaudeAuth */

/**
 * The Claude credential, inferred (plan 0009 §9). An installation keeps the one its callers map
 * (#809): when every installed model lane's caller that maps one of its pair maps the same one,
 * that one, so an installation on the key keeps the key while the repository still holds the old
 * token, as `secret.stale` asks for a week. Otherwise, a fresh installation or callers that map a
 * mix, from the repository's secret names: the API key when the repository holds
 * `ANTHROPIC_API_KEY` and not `CLAUDE_CODE_OAUTH_TOKEN`; the subscription's token otherwise.
 * Holding both never prefers the key: an installation on the token keeps it. Not a question
 * (plan 0009, Owner decision 7): the summary shows it with where it came from, and
 * `--claude-auth` or **Change something** changes it.
 * @param {Set<string> | null | undefined} secrets the names, or null when the token can't list them
 * @param {ClaudeAuth[]} [mapped] the one each installed model lane's caller maps (`callersClaudeAuth`)
 * @returns {{ value: ClaudeAuth, why: Why }}
 */
export const claudeAuthOf = (secrets, mapped = []) => {
  const one = [...new Set(mapped)];
  if (one.length === 1) return { value: /** @type {ClaudeAuth} */ (one[0]), why: { source: 'inferred', reason: "from the lanes' callers" } };
  const key = Boolean(secrets?.has(CLAUDE_SECRETS['api-key']));
  const token = Boolean(secrets?.has(CLAUDE_SECRETS.subscription));
  if (key && !token) return { value: 'api-key', why: { source: 'inferred', reason: "from the repository's secrets" } };
  if (token) return { value: 'subscription', why: { source: 'inferred', reason: "from the repository's secrets" } };
  return { value: 'subscription', why: { source: 'default', reason: secrets ? '' : "the token can't list the repository's secrets" } };
};

/**
 * The Claude credential each installed model lane's caller maps, as `claudeAuthOf` reads them: one
 * entry per caller whose job calls its lane and maps exactly one of the lane's `claude` pair. A
 * caller that maps both or neither (doctor's `caller.claude-both`, `caller.claude-none`) says
 * nothing of which one the installation runs on.
 * @param {string[]} installed @param {Requirements} req @param {Map<string, Record<string, any>>} workflows
 *   the checkout's, parsed (`checkoutWorkflows`) @param {Map<string, string>} callers lane → path (`callerPaths`)
 * @returns {ClaudeAuth[]}
 */
export const callersClaudeAuth = (installed, req, workflows, callers) =>
  installed.flatMap((lane) => {
    const pair = req.lanes[lane]?.claude ?? [];
    const wf = workflows.get(callers.get(lane) ?? `.github/workflows/${lane}.yml`);
    if (!pair.length || !wf || !isMap(wf.jobs)) return [];
    const job = Object.values(wf.jobs).find((j) => isMap(j) && typeof j.uses === 'string' && `uses: ${j.uses}`.startsWith(callsLane(lane)));
    const maps = isMap(job?.secrets) ? pair.filter((n) => Object.keys(job.secrets).includes(n)) : [];
    const auth = /** @type {ClaudeAuth[]} */ (Object.keys(CLAUDE_SECRETS)).find((a) => maps.length === 1 && CLAUDE_SECRETS[a] === maps[0]);
    return auth ? [auth] : [];
  });

/** The summary's `Claude` line for each credential, with its one-line consequence (plan 0009 §9). @type {Record<ClaudeAuth, string>} */
export const CLAUDE_AUTH_LINES = {
  subscription: "subscription token (CLAUDE_CODE_OAUTH_TOKEN): the lanes share your plan's weekly limit",
  'api-key': 'API key (ANTHROPIC_API_KEY): billed per token to your Claude Console account',
};

/** The credential's question, asked only through **Change something**. */
export const CLAUDE_AUTH_QUESTION = 'Which Claude credential should the lanes run on?';
/** @type {Array<Option<ClaudeAuth>>} */
export const CLAUDE_AUTH_OPTIONS = [
  { value: 'subscription', label: 'Claude subscription', does: "Each caller maps CLAUDE_CODE_OAUTH_TOKEN, made with `claude setup-token`; the lanes share your plan's weekly limit with your own Claude use.", names: ['subscription', 'token'] },
  { value: 'api-key', label: 'Anthropic API key', does: 'Each caller maps ANTHROPIC_API_KEY, a key from the Claude Console, billed per token; each run is bounded by its dollar ceiling.', names: ['api-key', 'key'] },
];

/**
 * The answers (plan 0007 §3, §4). Without `--yes`, three questions are asked, each unless its flag
 * answers it: the feature (Q1, and the lanes one by one after Customise), whether the repository
 * holds private or sensitive material (Q3), and the one consent question (Q4). Q2, the review
 * trigger, waits for step G7. Every other answer is inferred from the repository or defaulted, as
 * plan 0007 §4's table says, unless its flag gives it, and the summary shows each with where it
 * came from (`why`). At the prompt, Enter takes the recommended answer, Yes for sharing among them
 * (Owner decision 16). **Recommended is not a default:** with `--yes` and no flag, sharing is No,
 * the review trigger `labelled` and the Data section `not declared`.
 * @param {Pick<Deps, 'ask'>} deps @param {{ yes: boolean, lanes: string[] | null, given?: Given }} opts @param {AskContext} ctx
 */
export const askAll = async (deps, opts, ctx) => {
  const g = opts.given ?? {};
  /** @type {Why} */
  const flag = { source: 'flag', reason: '' };
  /** @type {Why} */
  const asked = { source: 'asked', reason: '' };
  /** @type {Record<string, Why>} */
  const why = {};
  const t = featureTerms(ctx);

  // Q1. A feature, or the lanes one by one.
  /** @type {string[]} */
  let lanes;
  if (opts.lanes) [lanes, why.lanes] = [opts.lanes, flag];
  else if (g.feature) [lanes, why.lanes] = [t.lanesFor(g.feature), flag];
  else if (opts.yes) [lanes, why.lanes] = [t.lanes, (ctx.installed ?? []).length ? { source: 'inferred', reason: 'from the lanes the repository calls' } : { source: 'default', reason: '' }];
  else [lanes, why.lanes] = [await askFeature(deps, ctx, t.lanes), asked];

  // The chat channel (plan 0011 §10.1): only when a chosen lane, or a declared deploy environment,
  // posts to one, and no hook answers it.
  /** @type {Chat | null} */
  let chat = null;
  const announces = announcing(g.deployEnvironments ?? ctx.declaredEnvironments ?? [], ctx);
  if (postsToChat(lanes, announces, ctx.req)) {
    const inferred = chatOf(ctx);
    if (g.chat) [chat, why.chat] = [g.chat, flag];
    else if (opts.yes || !inferred.asks) [chat, why.chat] = [inferred.value, inferred.why];
    else [chat, why.chat] = [await choose(deps, chatQuestion(lanes, announces, ctx.req), CHAT_OPTIONS, 'slack', 'slack', 'none'), asked];
  }

  // Q3. Private or sensitive material: recommended Yes on a private repository, No on a public one.
  /** @type {boolean | null} */
  let sensitiveData;
  if (g.sensitiveData !== undefined) [sensitiveData, why.sensitiveData] = [g.sensitiveData, flag];
  else if (opts.yes) [sensitiveData, why.sensitiveData] = [null, { source: 'default', reason: 'nobody answered' }];
  else [sensitiveData, why.sensitiveData] = [await choose(deps, DATA_QUESTION, DATA_OPTIONS, Boolean(ctx.isPrivate), Boolean(ctx.isPrivate)), asked];

  // Q4. The one consent question; the older flags still set its three answers one by one.
  /** @type {{ telemetry: boolean, upstreamFindings: import('../scripts/lib/upstream-findings.mjs').Value, upstreamEvidence: boolean | null }} */
  let sharing;
  if (g.consent) [sharing, why.consent] = [CONSENT_LEVELS[g.consent], flag];
  else if (g.telemetry !== undefined || g.upstreamFindings !== undefined) {
    const up = g.upstreamFindings ?? UPSTREAM_DEFAULT;
    sharing = { telemetry: g.telemetry ?? false, upstreamFindings: up, upstreamEvidence: sends(up) ? up === 'sent with evidence' : null };
    why.consent = flag;
  } else if (opts.yes) [sharing, why.consent] = [CONSENT_LEVELS.no, { source: 'default', reason: 'only an explicit answer sends anything (K-OBS-18)' }];
  else {
    const note = holdersNote(ctx.holders ?? [], ctx.defaultBranch ?? 'main');
    [sharing, why.consent] = [CONSENT_LEVELS[await choose(deps, `${consentQuestion(ctx.release ?? 'main')}${note ? `\n${note}` : ''}`, CONSENT_OPTIONS, 'yes', 'yes', 'no')], asked];
  }
  // The telemetry answer's own source (#1695), which only `turnedOffFiles` reads: `--upstream-findings`
  // alone gives none, so its default turns nothing off; a flag's reason is the flag, which a removal names.
  if (g.consent) why.telemetry = { source: 'flag', reason: `--consent ${g.consent}` };
  else if (g.telemetry !== undefined) why.telemetry = { source: 'flag', reason: g.telemetry ? '--telemetry' : '--no-telemetry' };
  else if (g.upstreamFindings !== undefined) why.telemetry = { source: 'default', reason: 'only an explicit answer sends anything (K-OBS-18)' };
  else why.telemetry = why.consent;

  // The rest, inferred or defaulted (plan 0007 §4), each unless its flag gives it.
  const single = ctx.codeowners?.length === 1 ? ctx.codeowners[0] : undefined;
  const owner = g.projectOwner ?? single ?? ctx.login;
  why.projectOwner = g.projectOwner !== undefined ? flag : { source: 'inferred', reason: single ? 'from CODEOWNERS' : "the token's login" };
  const maintainer = g.maintainer ?? owner;
  why.maintainer = g.maintainer !== undefined ? flag : { source: 'inferred', reason: 'the Owner' };
  const stakeholder = g.stakeholder ?? owner;
  why.stakeholder = g.stakeholder !== undefined ? flag : { source: 'inferred', reason: 'the Owner' };
  const gates = g.gates !== undefined ? parseGates(g.gates) : ctx.gates;
  why.gates = g.gates !== undefined ? flag : ctx.gates.length ? { source: 'inferred', reason: 'suggested from what the repository holds' } : { source: 'default', reason: 'none suggested' };
  /** @type {'none' | 'hook'} */
  const database = g.testDatabase ?? (ctx.database ? 'hook' : 'none');
  why.testDatabase = g.testDatabase !== undefined ? flag : { source: 'inferred', reason: ctx.database ?? "no database service, DATABASE_URL, migrations directory, or database named in an agents' instruction file (AGENTS.md, CLAUDE.md or .claude/CLAUDE.md)" };
  /** @type {{ name: string, email: string } | null} */
  let delegation = null;
  if (g.delegation !== undefined) {
    why.delegation = flag;
    if (g.delegation) delegation = { name: g.delegateName ?? ctx.gitName, email: g.delegateEmail ?? ctx.gitEmail };
  }
  const deleteDefaults = g.deleteDefaults ?? !ctx.hasCommits;
  why.deleteDefaultLabels = g.deleteDefaults !== undefined ? flag : { source: 'default', reason: ctx.hasCommits ? 'issues may carry them' : 'the repository has no commit yet' };
  // THE OPTIONAL RELEASER (plan 0005 §3.1, plan 0007 §2.4): on when the repository calls Kanon's
  // release workflow, off otherwise; `derive` turns it on with a deploy environment too
  // (kanon#1553). For a repository that calls none, a yes writes the release workflow.
  const releaser = g.releaser ?? Boolean(ctx.releases);
  why.releaser = g.releaser !== undefined ? flag : { source: 'inferred', reason: ctx.releases ? "the repository calls Kanon's release workflow" : 'no release workflow' };
  // THE KANON PLUGIN (#376), yes by default: the declaration does nothing until each person
  // trusts the folder in Claude Code.
  const plugin = g.plugin ?? true;
  why.plugin = g.plugin !== undefined ? flag : { source: 'default', reason: '' };
  if (g.reuseApps !== undefined) why.reuseApps = flag;
  // THE CLAUDE CREDENTIAL (plan 0009 §9): inferred from the callers or the secret names, never asked.
  const inferredAuth = claudeAuthOf(ctx.secrets, ctx.claudeMapped);
  const claudeAuth = g.claudeAuth ?? inferredAuth.value;
  why.claudeAuth = g.claudeAuth !== undefined ? flag : inferredAuth.why;
  // THE ID-TOKEN HOLDERS ACCEPTED (#631): only the person's own, each with its reason; none by default.
  const acceptedHolders = g.acceptHolders ?? [];
  why.acceptedIdTokenHolders = g.acceptHolders ? flag : { source: 'default', reason: 'only the person accepts one' };
  // THE DEPLOY ENVIRONMENTS (plan 0010 D6, open-question decision 2): the adopt skill asks them;
  // at the terminal they are the record's list unless the flag or **Change something** gives one.
  const declared = ctx.declaredEnvironments ?? [];
  const deployEnvironments = g.deployEnvironments ?? declared;
  why.deployEnvironments = g.deployEnvironments ? flag : declared.length ? { source: 'inferred', reason: `from the adoption record's ${DEPLOY_HEADING}` } : { source: 'default', reason: 'none declared' };

  /** @type {Answers} */
  const a = {
    feature: 'custom', owner, maintainer, stakeholder, lanes, gates, database, delegation, deleteDefaults, releaser,
    reuseApps: g.reuseApps ?? null, plugin, ...sharing, reviewTrigger: null, sensitiveData, consent: null, claudeAuth, acceptedHolders, deployEnvironments, chat, why, notes: [],
  };
  return derive(a, ctx, g);
};

/**
 * **Change something** (plan 0007 §3): one question of the summary's groups, then each chosen
 * group's questions in today's shape, each with its current value as what Enter takes. Sharing
 * is asked here as its three answers, so `filed here`, for a repository that maintains Kanon or
 * a fork, is reached only through it (plan 0007 §4).
 * @param {Pick<Deps, 'ask'>} deps @param {Answers} a @param {AskContext} ctx @param {Given} [g]
 */
export const changeSomething = async (deps, a, ctx, g = {}) => {
  const text = ['Which lines to change? Their numbers, comma-separated:', ...CHANGE_GROUPS.map((x, i) => `  ${i + 1}. ${x}`)].join('\n');
  const picked = new Set((await deps.ask(text, 'none')).split(',').map((x) => Number(x.trim())));
  const asked = (/** @type {string[]} */ ...fields) => {
    for (const f of fields) a.why[f] = { source: 'asked', reason: '' };
  };
  const yesNo = async (/** @type {string} */ q, /** @type {boolean} */ d) => /^y/i.test(await deps.ask(`${q} (y/n)`, d ? 'y' : 'n'));
  if (picked.has(1)) {
    a.owner = await deps.ask('Who is the Owner (K-ADOPT-1 step 2)?', a.owner);
    a.maintainer = await deps.ask('Who is the Maintainer?', a.maintainer);
    a.stakeholder = await deps.ask('Who is the Stakeholder?', a.stakeholder);
    asked('projectOwner', 'maintainer', 'stakeholder');
  }
  if (picked.has(2)) {
    a.lanes = await askFeature(deps, ctx, a.lanes);
    asked('lanes');
    // Lanes that post now, with no chat answer yet: asked here, unless a hook answers it.
    if (a.chat === null && postsToChat(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req) && chatOf(ctx).asks) {
      a.chat = await choose(deps, chatQuestion(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req), CHAT_OPTIONS, 'slack', 'slack', 'none');
      asked('chat');
    }
    // Asked of every repository (kanon#1553): where it calls no release workflow, a yes writes one.
    a.releaser = await yesNo(ctx.releases ? RELEASER_QUESTION : RELEASES_QUESTION, a.releaser);
    asked('releaser');
    const found = ctx.reusable?.(appIdentities(a, ctx.req)) ?? [];
    if (found.length) {
      a.reuseApps = await yesNo(reuseQuestion(found, ctx.req), a.reuseApps ?? true);
      asked('reuseApps');
    }
  }
  if (picked.has(3)) {
    a.gates = parseGates(await deps.ask("The stack's gates, the commands a change must pass, comma-separated", a.gates.join(', ') || 'none yet'));
    a.database = /^hook$/i.test(await deps.ask('Does a lane need a test database your project-setup hook starts? (none/hook)', a.database)) ? 'hook' : 'none';
    a.delegation = (await yesNo("Record a sign-off delegation, so agents' commits pass a required dco check (K-AGENT-44)?", a.delegation !== null))
      ? { name: await deps.ask('The delegate, as their sign-off writes their name', a.delegation?.name ?? ctx.gitName), email: await deps.ask("The delegate's email", a.delegation?.email ?? ctx.gitEmail) }
      : null;
    asked('gates', 'testDatabase', 'delegation');
  }
  if (picked.has(4)) {
    a.deleteDefaults = await yesNo("Delete GitHub's default labels that aren't in Kanon's taxonomy?", a.deleteDefaults);
    a.plugin = await yesNo("Declare the kanon plugin in .claude/settings.json, pinned to this release, so everyone who uses Claude Code here gets Kanon's skills (docs/skills.md)?", a.plugin);
    asked('deleteDefaultLabels', 'plugin');
  }
  if (picked.has(5)) {
    a.sensitiveData = await choose(deps, DATA_QUESTION, DATA_OPTIONS, Boolean(ctx.isPrivate), a.sensitiveData ?? Boolean(ctx.isPrivate));
    // TELEMETRY (#428) and UPSTREAM FINDINGS (plan 0006 §3.2), as their own questions: `sent` is
    // offered only on a telemetry yes, since it travels over that channel, and the evidence text is
    // asked about only after `sent`. An answer it didn't offer is the default, so nothing is sent
    // on a guess.
    a.telemetry = await yesNo(TELEMETRY_QUESTION, a.telemetry);
    const now = Object.entries(UPSTREAM_FLAG_VALUES).find(([, v]) => v === (a.upstreamFindings === 'sent with evidence' ? 'sent' : a.upstreamFindings))?.[0] ?? 'drafted';
    const answer = (await deps.ask(upstreamFindingsQuestion(a.telemetry), a.telemetry || !sends(a.upstreamFindings) ? now : 'drafted')).trim().toLowerCase().replace(/\s+/g, '-');
    const where = UPSTREAM_FLAG_VALUES[answer];
    const evidence = a.upstreamEvidence === true;
    a.upstreamFindings = where === 'drafted' || where === 'filed here' || (where === 'sent' && a.telemetry) ? where : UPSTREAM_DEFAULT;
    a.upstreamEvidence = null;
    if (a.upstreamFindings === 'sent') {
      a.upstreamEvidence = await yesNo(UPSTREAM_EVIDENCE_QUESTION, evidence);
      if (a.upstreamEvidence) a.upstreamFindings = 'sent with evidence';
    }
    asked('sensitiveData', 'consent', 'telemetry');
  }
  if (picked.has(6)) {
    a.claudeAuth = await choose(deps, CLAUDE_AUTH_QUESTION, CLAUDE_AUTH_OPTIONS, a.claudeAuth, a.claudeAuth);
    asked('claudeAuth');
  }
  if (picked.has(7)) {
    const answer = await deps.ask(DEPLOY_QUESTION, a.deployEnvironments.join(',') || DEPLOY_NONE);
    try {
      a.deployEnvironments = parseDeployEnvironments(answer);
      asked('deployEnvironments');
      // A deploy lane announces its deploys: with no chat answer yet, asked here, unless a hook answers it.
      if (a.chat === null && postsToChat(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req) && chatOf(ctx).asks) {
        a.chat = await choose(deps, chatQuestion(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req), CHAT_OPTIONS, 'slack', 'slack', 'none');
        asked('chat');
      }
    } catch (e) {
      // An answer it can't read keeps the list as it was, and says why.
      a.notes.push(`${/** @type {Error} */ (e).message.replace(/^--deploy-environments/, 'The deploy environments')}; kept ${a.deployEnvironments.join(', ') || DEPLOY_NONE}.`);
    }
  }
  if (picked.has(8) && postsToChat(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req)) {
    a.chat = await choose(deps, chatQuestion(a.lanes, announcing(a.deployEnvironments, ctx), ctx.req), CHAT_OPTIONS, 'slack', a.chat ?? 'slack', a.chat ?? 'none');
    asked('chat');
  }
  return derive(a, ctx, g);
};

/**
 * `--upstream-findings`' values (plan 0006 decision 14), each the declaration's value it writes.
 * @type {Record<string, import('../scripts/lib/upstream-findings.mjs').Value>}
 */
export const UPSTREAM_FLAG_VALUES = { drafted: 'drafted', 'filed-here': 'filed here', sent: 'sent', 'sent-with-evidence': 'sent with evidence' };

/**
 * The question where upstream findings go (plan 0006 §3.2), offering `sent` only when the
 * telemetry answer is yes, and otherwise saying that it needs telemetry.
 * @param {boolean} telemetry
 */
export const upstreamFindingsQuestion = (telemetry) =>
  [
    "Where do upstream findings go? An upstream finding is one about Kanon itself (a lane's behaviour, a guard, a rule or Kanon's library), found by the Overseer or the telemetry Explorer; whichever you choose, nothing is ever filed in another repository.",
    "drafted: written into the audit issue or the run's summary, for you to read; nothing is filed or sent.",
    telemetry
      ? "sent: also sent to Kanon's telemetry store as codes only (the lane, stage, error and reason codes, the Kanon release, rulebook ids, Kanon's own file paths and a fix category); no text."
      : "Sending them to Kanon as codes needs telemetry, which this repository doesn't send, so it isn't offered.",
    'filed-here: filed as issues in this repository, for a repository that maintains Kanon itself or a fork of it.',
    telemetry ? '(drafted/sent/filed-here)' : '(drafted/filed-here)',
  ].join(' ');

/**
 * The evidence question (plan 0006 §3.2, decision 14), asked only after `sent`, in the plan's own
 * words: who reads the text, a third-party decision provider among them, and that it may rarely
 * still hold personal data. The adopt skill quotes it word for word.
 */
export const UPSTREAM_EVIDENCE_QUESTION =
  "Also send each finding's evidence and suggested fix, as text? The agent writes it for Kanon's maintainer, to Kanon's template, without names, logins, URLs, repository names or quotes of this repository's text, and before it leaves, an automatic scrub removes URLs, this repository's name, the logins and names the lane can see, and every path outside Kanon's own files. It may rarely still contain personal data, such as a name the scrub didn't know. The text is read by Kanon's maintainer, and by a third-party decision provider, TypeSafe, whose model, Jev, decides whether a finding becomes a public Kanon issue. The text itself is never published: a public issue holds only the codes. It is kept 13 months in Frankfurt and erased on request, like telemetry.";

/**
 * The question for Apps the owner already has (#363), saying where they were found: its
 * installations, or another repository's register (plan 0007 G4).
 * @param {Array<{ app: string, slug: string, from?: string }>} found @param {Requirements} req
 */
export const reuseQuestion = (found, req) => {
  const name = (/** @type {string} */ app) => req.identities.apps[app]?.name ?? app;
  const apps = [...new Set(found.map((f) => f.app))];
  const list = apps.map((app) => `the ${name(app)} (${found.filter((f) => f.app === app).map((f) => f.slug).join(' or ')})`).join(' and ');
  const registers = [...new Set(found.flatMap((f) => (f.from?.startsWith('register:') ? [f.from.slice('register:'.length)] : [])))];
  const where = registers.length ? `named in ${registers.map((r) => `${r}'s`).join(' and ')} App register${registers.length > 1 ? 's' : ''}` : `installed with exactly ${apps.length > 1 ? 'their' : 'its'} permissions`;
  return `The owner already has ${list}, ${where}. Reuse ${apps.length > 1 ? 'them' : 'it'} here with kanon apps --reuse, rather than create a second ${apps.length > 1 ? 'set' : 'one'}?`;
};

/**
 * The telemetry question (#428), saying what is sent, where, who reads it, and how to stop and
 * erase it, from plan 0002 and docs/telemetry.md. `published` is whether this release of Kanon,
 * which init pins the caller to, publishes the hosted store's URL: until it does, the collector
 * sends nothing and registers nothing, and the question says so (#843).
 * @param {boolean} published
 */
export const telemetryQuestion = (published) =>
  "Send this repository's telemetry rows to Kanon's hosted telemetry store? One row per lane run: plan 0002's fixed fields (lane, outcome, model, cost, tokens, durations, counts, the run, pull request and issue numbers, the Kanon release). One row per closed pull request: plan 0003's fields (sizes, times, outcome, actor classes, pull request and issue numbers). Once you run the deploy lane, one row per environment a release run reaches, whatever its outcome; once a lane hands its notifications to a hook, one row each time its notify job runs, whether the message was posted, failed or skipped. docs/sharing.md and K-OBS-16 list every field. The rows hold no code, no text, no titles, no logins or file paths. They go to one table in Kanon's AWS account in Frankfurt (eu-central-1), under an opaque key, and are kept 13 months. Kanon's operator reads them to improve Kanon: Kanon notices failures it caused in your runs, often fixing them before you would report one, and you get cross-adopter cost and reliability baselines. The operator publishes only aggregates of at least three adopters; your repository reads only its own rows. " + `Nothing else is asked: the collector registers this repository on its first run, without an issue or a variable${published ? '.' : ", once a Kanon release publishes the hosted store's URL: this release of Kanon doesn't publish the hosted store's URL yet, so until your pin moves to one that does, the collector sends nothing and registers nothing."} ` + "Once it is on, every job on the default branch that holds id-token: write, an existing OIDC job of yours included, can write to the store, since its writer role trusts the default branch's ref: kanon init names each, for you to narrow its grant or accept it in docs/qa/adoption.md. Stop by deleting .github/workflows/telemetry.yml; to erase what was sent, first dispatch it with erase: yes (docs/sharing.md, \"Stop and erase\").";
export const TELEMETRY_QUESTION = telemetryQuestion(HOSTED_INGEST_URL !== '');

/**
 * What the summary's Sharing line says of the collector once telemetry is on (#843).
 * @param {boolean} published as `telemetryQuestion` takes it
 */
export const telemetryRegisters = (published) => (published ? "registers on the collector's first run" : "sends nothing yet: this release of Kanon doesn't publish the hosted store's URL");

/**
 * The answers `askAll` gives, with where each came from (`why`, by its `.answers` field) and the
 * notes the answers make.
 * @typedef {{ feature: string, owner: string, maintainer: string, stakeholder: string, lanes: string[], gates: string[],
 *   database: 'none' | 'hook', delegation: { name: string, email: string } | null, deleteDefaults: boolean, releaser: boolean,
 *   reuseApps: boolean | null, plugin: boolean, telemetry: boolean, upstreamFindings: import('../scripts/lib/upstream-findings.mjs').Value,
 *   upstreamEvidence: boolean | null, reviewTrigger: 'labelled' | null, sensitiveData: boolean | null, consent: Consent | null,
 *   claudeAuth: ClaudeAuth, acceptedHolders: AcceptedHolder[], deployEnvironments: string[], chat: Chat | null, why: Record<string, Why>, notes: string[] }} Answers
 */

/** @param {string} who */
const person = (who) => (/^[A-Za-z0-9-]+$/.test(who) ? `\`@${who}\`` : who);

/** The record's `## Data` heading, which comes after `## Choices` (`K-LAYOUT-10`). */
const DATA_HEADING = '## Data';

/** The Overseer's lane, and the bullet its caller needs in the record (`K-LAYOUT-10`), which lane-check holds it to. */
const OVERSEER_LANE = 'agent-overseer';
export const OVERSEER_BULLET = `- **${OVERSEER_LABEL}:** \`installed\``;

/**
 * The stock reason of each waiver `init` writes for a choice made at install (#1607 point 14),
 * which the person may replace with their own. No parentheses: the reason is the bullet's last
 * parenthesised part.
 */
export const INSTALL_WAIVER_REASONS = {
  'label.github-default': 'kept at install with --keep-default-labels, since issues here may carry them; replace this reason with your own',
  'deploy.reference-undeclared': 'no deploy environment declared at install, so no project closes on a deploy; replace this reason with your own, or declare the reference deploy and remove this bullet',
};

/** A waiver bullet's text up to its items and reason: what makes two bullets waive the same finding. @param {string} id @param {string} subject */
const waiverHead = (id, subject) => `- **${WAIVER_LABEL}:** \`${id}\` on \`${subject}\``;

/**
 * The `Waived doctor finding` bullets for the choices made at install (#1607 point 14), in doctor's
 * format (docs/doctor.md, "Waiving a finding"), each with its stock reason: GitHub's default labels
 * kept by an answer, by name, and no reference deploy where the answer declares no deploy environment
 * and the record names none. A default answers nothing, so it writes no waiver. `record` is the record the project has, or null.
 * @param {{ s: Inspection, a: Answers, req: Requirements, repo: string, record: string | null }} c
 * @returns {string[]}
 */
export const installWaivers = ({ s, a, req, repo, record }) => {
  /** @type {string[]} */
  const out = [];
  const keptByAnswer = !a.deleteDefaults && ['flag', 'asked'].includes(a.why.deleteDefaultLabels?.source ?? '');
  const kept = GITHUB_DEFAULT_LABELS.filter((n) => s.labels.has(n) && !req.labels.includes(n));
  if (keptByAnswer && kept.length) out.push(`${waiverHead('label.github-default', repo)} for ${kept.map((n) => `\`${n}\``).join(', ')} (${INSTALL_WAIVER_REASONS['label.github-default']})`);
  /** @type {unknown} */
  let reference;
  try {
    reference = record === null ? null : parseDeployDeclaration(record).reference;
  } catch {
    // A record whose deploy section doesn't parse is doctor's `deploy.declaration`, not a choice.
    reference = 'unreadable';
  }
  const noneByAnswer = !a.deployEnvironments.length && ['flag', 'asked'].includes(a.why.deployEnvironments?.source ?? '');
  if (noneByAnswer && !reference) out.push(`${waiverHead('deploy.reference-undeclared', DEPLOY_RECORD)} (${INSTALL_WAIVER_REASONS['deploy.reference-undeclared']})`);
  return out;
};

/** The bullets of a record that `init` adds to one the project has: the Overseer's, and its waivers with their stock reasons. @param {string} text */
const initsBullets = (text) => text.split('\n').filter((l) => l === OVERSEER_BULLET || (l.startsWith(`- **${WAIVER_LABEL}:** `) && Object.values(INSTALL_WAIVER_REASONS).some((r) => l.endsWith(` (${r})`))));

/** Whether a record already waives the finding a bullet waives, whatever its items and reason. @param {string} record @param {string} bullet */
const waives = (record, bullet) => {
  const [w] = readWaivers(bullet.replace(/^/, '## Choices\n')).waivers;
  return w !== undefined && readWaivers(record).waivers.some((x) => x.id === w.id && x.subject === w.subject);
};

/**
 * The adoption record the project already has, with the Overseer's bullet added (#1315). `init`
 * never rewrites a record that exists, but the Overseer's caller it writes needs the record to say
 * `installed`, or lane-check fails on init's own files. So where the record doesn't say, the
 * bullet goes at the end of its `## Choices`, or in a `## Choices` of its own before `## Data` and
 * `## Deploy`, which come after it, or at the end; nothing else of the record changes. Null where
 * the record says already, its bullet doesn't parse, or the bullet can't be added so that it
 * parses, such as under `## Choices` written twice: the record is then left as it is.
 * @param {string} text the record
 * @returns {string | null}
 */
export const withOverseerBullet = (text) => withChoices(text, [OVERSEER_BULLET]);

/**
 * The record with `bullets` added under its `## Choices`, as `withOverseerBullet` adds the
 * Overseer's, leaving out each the record has already: the Overseer's where it says either way, a
 * waiver where it waives that finding already, whatever its items and reason. Null where none is
 * left to add, or the result doesn't parse.
 * @param {string} text the record @param {string[]} bullets
 * @returns {string | null}
 */
export const withChoices = (text, bullets) => {
  let says = false;
  try {
    says = parseOverseerInstall(text) !== null;
  } catch {
    if (bullets.includes(OVERSEER_BULLET)) return null;
  }
  const adding = bullets.filter((b) => (b === OVERSEER_BULLET ? !says : !waives(text, b)));
  if (!adding.length) return null;
  const lines = text.split('\n');
  const fenced = fencedLines(lines);
  const at = (/** @type {(l: string) => boolean} */ is) => lines.flatMap((l, i) => (!fenced.has(i) && is(l.trimEnd()) ? [i] : []));
  // Under the first `## Choices`; a record with two is refused by the parse below.
  const [start] = at((l) => l === CHOICES_HEADING);
  /** Whether line `i` holds text. @param {number} i */
  const filled = (i) => Boolean(lines[i]?.trim());
  if (start === undefined) {
    const section = [CHOICES_HEADING, '', ...adding];
    const [next] = at((l) => l === DATA_HEADING || l === DEPLOY_HEADING);
    if (next !== undefined) lines.splice(next, 0, ...(filled(next - 1) ? [''] : []), ...section, '');
    // At the end, after a blank line, before the record's final newline.
    else lines.splice(lines.at(-1) === '' ? lines.length - 1 : lines.length, 0, ...(text.trim() && !text.endsWith('\n\n') ? [''] : []), ...section);
  } else {
    const end = at((l) => /^#{1,2}\s/.test(l)).find((i) => i > start) ?? lines.length;
    const last = start + 1 + lines.slice(start + 1, end).findLastIndex((l) => l.trim() !== '');
    // Under the heading of an empty section; after the section's last list item; or after its
    // prose, past a blank line.
    if (last === start) lines.splice(start + 1, 0, '', ...adding, ...(filled(start + 1) || start + 1 === lines.length ? [''] : []));
    else lines.splice(last + 1, 0, ...(/^(?:[-*+]\s|\s)/.test(lines[last] ?? '') ? [] : ['']), ...adding);
  }
  const out = lines.join('\n');
  try {
    if (adding.includes(OVERSEER_BULLET) && parseOverseerInstall(out) !== 'installed') return null;
  } catch {
    return null;
  }
  // Nothing added may make a waiver malformed.
  return readWaivers(out).errors.length > readWaivers(text).errors.length ? null : out;
};

/**
 * The adoption record (`K-LAYOUT-10`), with what `init` knows: the people, the plan and its
 * fallbacks, and the bootstrap line. `## Choices` only when a choice differs from its default.
 * @param {Inspection} s @param {Answers} a @param {string} repo @param {string} today
 * @param {string[]} [waivers] the waivers of the choices made at install (`installWaivers`)
 */
export const adoptionFile = (s, a, repo, today, waivers = []) => {
  const account = s.kind === 'User' ? 'a personal account' : 'an organisation';
  const lines = [
    '# Adoption record',
    '',
    `\`${repo}\` adopts Kanon. This is its adoption record (\`K-LAYOUT-10\`), started by \`kanon init\` on ${today}. A section or choice it leaves out means its documented default.`,
    '',
    '## People',
    '',
    '| Role | Who |',
    '|---|---|',
    `| Owner | ${person(a.owner)} |`,
    `| Maintainer | ${person(a.maintainer)} |`,
    `| Stakeholder | ${person(a.stakeholder)} |`,
    '',
  ];
  if (s.kind === 'User') lines.push("On a personal account a collaborator has write access, with no Triage role, so a Stakeholder who is a collaborator holds more than chapter 03's Triage (`K-ADOPT-2`).", '');
  lines.push('## Plan', '', `\`${repo}\` is a **${s.isPrivate ? 'private' : 'public'} repository on ${account}** (\`K-ADOPT-2\`). Of the platform features of \`K-ADOPT-3\`:`, '');
  lines.push(
    s.rulesets === 'no'
      ? '- **Rulesets:** not on this plan, and there is no fallback. The repository stays in bootstrap and can\'t leave it: every lane runs, and the Merger merges only what the Reviewer approved, but nothing on the platform refuses a merge without an approval (`K-ADOPT-3`, `K-ADOPT-6`).'
      : `- **Rulesets:** ${s.rulesets === 'yes' ? 'available' : 'not known; check the repository\'s settings'}.`,
  );
  lines.push(
    s.mergeQueue === 'yes'
      ? '- **Merge queue:** available.'
      : s.mergeQueue === 'unknown'
        ? "- **Merge queue:** not known: the token can't read the organisation's plan. Without one, \"require branches to be up to date\" stays off (`K-MERGE-7`)."
        : '- **Merge queue:** not on this plan, so "require branches to be up to date" stays off and the release commit\'s full CI run catches a stale base (`K-MERGE-7`).',
  );
  // A prose bullet, not the declaration: `## Deploy` holds that (plan 0010 §4).
  const deploying = (a.deployEnvironments ?? []).length > 0;
  lines.push(`- **Environments:** ${deploying ? `the deploy lane deploys to the ones ${DEPLOY_HEADING} declares, each a GitHub environment.` : 'no Kanon lane needs one.'}`, '', '## Bootstrap', '', `\`in bootstrap since ${today}\``, '');
  const choices = [];
  // The feature and the review trigger (plan 0007 §6, K-LAYOUT-10): without the bullets the record
  // means `custom` and `labelled`, so `custom` writes none, and a trigger is written only beside
  // the review lane. `every pull request` is never written until step G7 builds it.
  if (a.feature && a.feature !== 'custom') choices.push(`- **Feature:** \`${a.feature}\``);
  if (a.reviewTrigger === 'labelled') choices.push('- **Review trigger:** `labelled`');
  if (a.lanes.includes(OVERSEER_LANE)) choices.push('- **Overseer:** `installed`');
  if (a.upstreamFindings && a.upstreamFindings !== UPSTREAM_DEFAULT) choices.push(`- **${UPSTREAM_LABEL}:** \`${a.upstreamFindings}\``);
  // The chat channel (plan 0011 §10.2, K-ADOPT-1 step 10), for each answer, none among them; no
  // bullet where no chosen lane posts, which a record without one means ("none yet").
  if (a.chat) choices.push(`- **Chat channel:** ${CHAT_RECORD[a.chat]}`);
  // The id-token holders the person accepted (#631), in doctor's shape, so doctor finds them accepted.
  for (const h of a.acceptedHolders ?? []) choices.push(holderBullet(h.workflow, h.job, h.reason));
  choices.push(...waivers);
  if (choices.length) lines.push('## Choices', '', ...choices, '');
  // Q3's answer (plan 0007 §3, K-LAYOUT-10), after `## Choices`: `not declared` when nobody answered.
  const data = a.sensitiveData === true ? 'yes' : a.sensitiveData === false ? 'no' : 'not declared';
  lines.push(
    '## Data',
    '',
    `Whether this repository holds private or sensitive material, ${data === 'not declared' ? 'which nobody declared' : 'as declared'} at install. The lanes read the files and diffs their work needs either way.`,
    '',
    `- **Private or sensitive material:** \`${data}\``,
    '',
  );
  // The deploy lane's list, after `## Data` (plan 0010 §4, open-question decision 1).
  if (deploying) lines.push(...deploySection(a.deployEnvironments));
  return lines.join('\n');
};

/**
 * The stack document (`K-LAYOUT-17`): `## Gates`, which has no default, and nothing else.
 * @param {string[]} gates
 */
export const stackFile = (gates) =>
  [
    '# Stack',
    '',
    "The project's stack document (`K-LAYOUT-17`), started by `kanon init`. The sections it leaves out mean their documented defaults: no schema changes, nothing to isolate, no generated files, and the whole repository as code, with a JavaScript or TypeScript test being a `*.test.*` or `*.spec.*` file that nothing runs until `## Code areas` names its tree and runner.",
    '',
    '## Gates',
    '',
    ...(gates.length ? gates.map((g, i) => `${i + 1}. \`${g}\``) : ['None yet: list the commands a change must pass, in the order to run them.']),
    '',
  ].join('\n');

/** The sign-off delegation (`K-LAYOUT-14`). @param {{ name: string, email: string }} d @param {string} today */
export const delegationFile = (d, today) =>
  [
    '# Sign-off delegation',
    '',
    `${d.name} signs off this repository's agent commits (\`K-AGENT-44\`): an agent's commit carries their \`Signed-off-by:\`.`,
    '',
    '| Delegate | Email | Delegated on |',
    '|---|---|---|',
    `| ${d.name} | ${d.email} | ${today} |`,
    '',
  ].join('\n');

export const TEST_DATABASE_HOOK = ['# Test database', '', 'The project-setup hook starts the database and writes `DATABASE_URL` (`K-LAYOUT-16`).', '', '**Test database:** `hook`', ''].join('\n');

/** What a YAML double-quoted escape stands for; one not listed is kept as written. */
const ESCAPES = /** @type {Record<string, string>} */ ({ '"': '"', '\\': '\\', '/': '/', ' ': ' ', t: '\t', n: '\n' });

/**
 * The name GitHub gives a workflow, which a `workflow_run` trigger names it by: its top-level
 * `name:`, unquoted and without a trailing comment, or, with none, its path in the repository.
 * A `#` inside a quoted name is part of it; only a plain name loses a ` # comment` (#335).
 * @param {string} text @param {string} path
 */
export const workflowName = (text, path) => {
  const line = /^name:[ \t]*(.*)$/m.exec(text)?.[1] ?? '';
  const [, double, single] = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)')/.exec(line) ?? [];
  const value =
    double !== undefined ? double.replace(/\\(.)/g, (e, c) => ESCAPES[c] ?? e)
    : single !== undefined ? single.replace(/''/g, "'")
    : line.replace(/(^|\s+)#.*$/, '');
  return value.trim() || path;
};

/** Where `init` writes `lane-check`'s own workflow. */
const LANE_CHECK_PATH = '.github/workflows/lane-check.yml';

/** The Lead's lane, the one that writes each brief from the brief template. */
export const LEAD_LANE = 'agent-lead';

/** Where the Lead reads the brief template (`K-LAYOUT-11`). */
export const BRIEF_TEMPLATE_PATH = 'docs/projects/_template.md';

/** Kanon's brief template, which an adopter copies unchanged to `BRIEF_TEMPLATE_PATH` (`K-LAYOUT-11`). */
export const briefTemplate = () => readFileSync(new URL('../rulebook/templates/brief.md', import.meta.url), 'utf8');

/** @param {unknown} v @returns {v is Record<string, any>} */
const isMap = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * The checkout's workflows, parsed, by path. A file that doesn't parse is left out: lane-check
 * and doctor say so.
 * @param {Deps} deps @param {string} root
 * @returns {Map<string, Record<string, any>>}
 */
export const checkoutWorkflows = (deps, root) => {
  /** @type {Map<string, Record<string, any>>} */
  const out = new Map();
  for (const name of deps.listDir(join(root, '.github/workflows')).filter((n) => /\.ya?ml$/.test(n)).sort()) {
    const rel = `.github/workflows/${name}`;
    try {
      const doc = parseYaml(deps.readFile(join(root, rel)) ?? '');
      if (isMap(doc)) out.set(rel, doc);
    } catch {
      // Left out, as above.
    }
  }
  return out;
};

/** The `uses:` line of a caller of `lane`. @param {string} lane */
const callsLane = (lane) => `uses: yedeya-labs/kanon/.github/workflows/${lane}.yml@`;

/**
 * Where each lane's caller lives (#451): at its lane's file name, `.github/workflows/<lane>.yml`
 * (`K-LAYOUT-18`), unless the file there doesn't call the lane and the adoption record waives
 * `caller.misplaced` on a file that does (#390). In a repository that hosts Kanon's lanes, the
 * lane's file name holds the lane itself, so its caller lives at the path the waiver names, and
 * init compares and writes it there. Only a waived file that already calls the lane names it: a
 * waiver says nothing of which lane a file it doesn't hold yet would call.
 * @param {string[]} lanes @param {(rel: string) => string | null} read
 * @param {string[]} waived the subjects of the record's `caller.misplaced` waivers, in its order
 * @returns {Map<string, string>} lane → path from the checkout's root
 */
export const callerPaths = (lanes, read, waived) => {
  /** @type {Map<string, string>} */
  const out = new Map();
  for (const lane of lanes) {
    const own = `.github/workflows/${lane}.yml`;
    const declared = (read(own) ?? '').includes(callsLane(lane)) ? undefined : waived.find((p) => (read(p) ?? '').includes(callsLane(lane)));
    out.set(lane, declared ?? own);
  }
  return out;
};

// THE DEPLOY LANE (plan 0010 §4, step D6). It is not one of the features: a repository that
// declares no environment has no deploy lane, and `init` writes nothing for it. The declared list
// is `--deploy-environments`, else the adoption record's `## Deploy` list; from it `init` writes
// the record's section (only into a record it writes), the caller, and the three hooks' stubs.

/**
 * The release's `deploy` entry (plan 0010 D4): the two workflows, their grants and the hooks; the
 * environment secrets its deploy job reads, and the secrets its per-environment workflow declares
 * (kanon#1049; absent before the release that declares the deploy hook's).
 * @typedef {{ workflows: { release: string, environment: string }, grants: Record<string, Record<string, string>>, hooks: Array<{ path: string, inputs: string[] }>, environmentSecrets?: string[], declaredSecrets?: string[] }} DeployRequirements
 */

/** The release's deploy entry, or null for a release without the lane. @param {Requirements} req @returns {DeployRequirements | null} */
export const deployOf = (req) => /** @type {{ deploy?: DeployRequirements }} */ (req).deploy ?? null;

/**
 * The environment secrets each `deploy-<n>` job of the caller maps, each as
 * `NAME: ${{ secrets.NAME }}` (kanon#1049): those the release's deploy job reads and its
 * `deploy.yml` declares. GitHub evaluates the mapping in the called job's scope, so it resolves the
 * environment's secret first; a secret the callee doesn't declare, or the caller doesn't map, is
 * empty there. None at a release whose `deploy.yml` declares none, where the caller maps none.
 * @param {Requirements} req @returns {string[]}
 */
export const deployEnvironmentSecrets = (req) => {
  const d = deployOf(req);
  const declared = d?.declaredSecrets ?? [];
  return (d?.environmentSecrets ?? []).filter((n) => declared.includes(n));
};

/**
 * Whether the release's deploy lane takes the deploy targets (kanon#1555): its `deploy-release.yml`
 * declares the `targets` input, so its caller maps `KANON_DEPLOY_TARGETS` into it and hands the
 * `release` job's `targets` output to each `deploy.yml` call. False before it.
 * @param {Requirements} req
 */
export const deployTakesTargets = (req) => {
  const d = /** @type {{ deploy?: { workflows?: { release?: string, environment?: string }, inputs?: Record<string, Record<string, unknown>> } }} */ (/** @type {unknown} */ (req)).deploy;
  const w = d?.workflows;
  return Boolean(w?.release && w.environment && d?.inputs?.[w.release]?.targets && d.inputs[w.environment]?.targets);
};

/** Where `init` writes the deploy lane's caller, the file name a reference deploy names. */
export const DEPLOY_CALLER_PATH = '.github/workflows/deploy.yml';

/** `--deploy-environments`' answer for no deploy lane. */
export const DEPLOY_NONE = 'none';

/** An environment name `init` writes: one the declaration's code span and the caller's YAML both hold as written. */
const ENVIRONMENT_NAME = /^[A-Za-z0-9._-]+$/;

/**
 * `--deploy-environments`' value: the environments, comma-separated, in deploy order, or `none`.
 * Throws naming the problem: an empty name, a name with a character other than letters, digits,
 * `.`, `_` and `-`, or one named twice.
 * @param {string} v @returns {string[]}
 */
export const parseDeployEnvironments = (v) => {
  if (v.trim().toLowerCase() === DEPLOY_NONE) return [];
  const names = v.split(',').map((x) => x.trim());
  for (const n of names) {
    if (!n) throw new Error(`--deploy-environments takes the environments, comma-separated, in deploy order, such as preview,production, or none, not "${v}"`);
    if (!ENVIRONMENT_NAME.test(n)) throw new Error(`--deploy-environments: "${n}" isn't an environment name init writes: use letters, digits, ".", "_" and "-"`);
  }
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`--deploy-environments names "${twice}" twice: each environment is one link of the chain`);
  return names;
};

/** A YAML scalar for an environment name: plain, unless YAML would read it as something other than that string. @param {string} n */
const envScalar = (n) => (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(n) && !/^(true|false|yes|no|on|off|y|n|null)$/i.test(n) ? n : `'${n}'`);

/**
 * The deploy lane's caller (plan 0010 §4), from the declared list: one `release` job calling
 * `deploy-release.yml` with the list, then one `deploy-<position>` job per environment, in order,
 * calling `deploy.yml` with its environment, its position and the release job's `build` output,
 * each needing `release` and the one before it. Each job grants its workflow's permissions, as
 * the release's requirements list them. Each `deploy-<n>` maps the announcement's chat secret,
 * where the release's `deploy.yml` posts one, and the deploy hook's environment secret by its own
 * name, where the release's `deploy.yml` declares it (`deployEnvironmentSecrets`, kanon#1049).
 * Nothing else: no `secrets: inherit`, so no App key reaches the deploy path. Where the release
 * takes them (`deployTakesTargets`, kanon#1555), the `release` job passes
 * `targets: ${{ vars.KANON_DEPLOY_TARGETS }}` and each `deploy-<n>` the `release` job's `targets`.
 * @param {string[]} environments @param {Requirements} req @param {string} release
 */
export const deployCallerFile = (environments, req, release) => {
  const d = deployOf(req);
  if (!d) throw new Error("this release's requirements have no deploy entry, so it ships no deploy lane");
  // THE TARGETS (kanon#1555): where the release's `deploy-release.yml` takes `targets`, the
  // repository variable `KANON_DEPLOY_TARGETS` into it, which only a caller can read, and its
  // `targets` output into each `deploy.yml` call, so the deploy hook gets each environment's role.
  const targets = deployTakesTargets(req);
  const grants = (/** @type {string} */ wf) => ['    permissions:', ...Object.entries(d.grants[wf] ?? {}).map(([k, v]) => `      ${k}: ${v}`)];
  const out = [
    "# The caller of Kanon's deploy lane, written by `kanon init` from the `## Deploy` section of",
    '# docs/qa/adoption.md (docs/lanes.md, "The deploy lane"): one job per environment, in that',
    '# order, the last being production. When you change the list, run `kanon init` again: it',
    "# rewrites this file. To deploy a release again, dispatch this workflow at the release's tag:",
    '#   gh workflow run deploy.yml --ref <tag> -f release=<tag>',
    `name: ${DEPLOY_CALLER_NAME}`,
    '',
    'on:',
    '  release:',
    '    types: [published]',
    '  workflow_dispatch:',
    '    inputs:',
    '      release:',
    `        description: ${JSON.stringify("An existing release's tag, to deploy again. Dispatch at that tag: --ref <tag>.")}`,
    '        required: true',
    '        type: string',
    '',
    'jobs:',
    '  release:',
    `    uses: yedeya-labs/kanon/.github/workflows/${d.workflows.release}.yml@${release}`,
    ...grants(d.workflows.release),
    '    with:',
    `      environments: '${environments.join(' ')}'`,
    ...(targets ? [`      targets: \${{ vars.${TARGETS_VARIABLE} }}`] : []),
  ];
  // THE ANNOUNCEMENT'S SECRET (plan 0011 N9, §10.2): each environment's job maps the deploy kind's
  // secret, which `deploy.yml` declares optional, whatever the chat answer, as the project digest's
  // caller maps its own under `none`: a hook added later needs no change here. THE DEPLOY HOOK'S
  // SECRET (kanon#1049): mapped as `${{ secrets.KANON_DEPLOY_SECRET }}`, which GitHub evaluates in
  // the deploy job's scope, the environment's secret first; unmapped, the hook reads it empty.
  const secrets = [...new Set([...deployKinds(req).map((k) => k.secret), ...deployEnvironmentSecrets(req)])];
  environments.forEach((e, i) => {
    const n = i + 1;
    out.push(
      `  deploy-${n}:`,
      `    name: ${envScalar(e)}`,
      `    needs: ${n === 1 ? 'release' : `[release, deploy-${n - 1}]`}`,
      `    uses: yedeya-labs/kanon/.github/workflows/${d.workflows.environment}.yml@${release}`,
      ...grants(d.workflows.environment),
      '    with:',
      `      environment: ${envScalar(e)}`,
      `      position: ${n}`,
      '      build: ${{ needs.release.outputs.build }}',
      ...(targets ? ['      targets: ${{ needs.release.outputs.targets }}'] : []),
      ...(secrets.length ? ['    secrets:', ...secrets.map((x) => `      ${x}: \${{ secrets.${x} }}`)] : []),
    );
  });
  return `${out.join('\n')}\n`;
};

/**
 * Whether the caller's path holds a deploy workflow of the project's own, one that calls no
 * deploy lane (#956): `init` can't write the caller there, so it writes nothing for the lane, no
 * `## Deploy` reference naming a job nobody writes and no stub, and says why (`deploy.caller-taken`).
 * @param {(rel: string) => string | null} read @param {Requirements} req
 */
export const deployPathTaken = (read, req) => {
  const have = read(DEPLOY_CALLER_PATH);
  return have !== null && !callsDeployLane(have, req);
};

/**
 * The first environment name of a list `init` wouldn't write (#956): the record's spans accept
 * any text, and a name with a space or a quote breaks the caller or the gate's list.
 * @param {string[]} names @returns {string | undefined}
 */
export const unwritableEnvironment = (names) => names.find((n) => !ENVIRONMENT_NAME.test(n));

/**
 * The 1-based line of the `Environments` bullet the declaration parser read the list from (#956):
 * the one inside `## Deploy`, in either bullet form the parser takes (`- ` or `* `), never
 * `## Plan`'s prose bullet of the same label, outside fenced blocks; 0 when there is none.
 * @param {string} text the adoption record
 */
export const deployListLine = (text) => {
  const lines = text.split('\n');
  const bullet = new RegExp(`^[-*] \\*\\*${CHAIN_LABELS.environments}:\\*\\*`);
  let fence = false;
  let inDeploy = false;
  for (let i = 0; i < lines.length; i += 1) {
    const l = /** @type {string} */ (lines[i]);
    if (/^\s*(```|~~~)/.test(l)) fence = !fence;
    if (fence) continue;
    if (/^#{1,2} /.test(l)) inDeploy = l.trimEnd() === DEPLOY_HEADING;
    else if (inDeploy && bullet.test(l)) return i + 1;
  }
  return 0;
};

/** Whether a workflow's text is a caller of the deploy lane, which `init` rewrites from the list. @param {string | null} text @param {Requirements} req */
export const callsDeployLane = (text, req) => {
  const d = deployOf(req);
  return Boolean(d && text?.includes(`uses: yedeya-labs/kanon/.github/workflows/${d.workflows.release}.yml@`));
};

/** What each deploy hook does, for its stub's description (plan 0010 §7). @type {Record<string, string>} */
const DEPLOY_HOOK_DOES = {
  '.github/actions/build/action.yml': 'Builds what every environment deploys, from the checked-out commit, into the output directory. It runs with no credential and no secret.',
  '.github/actions/deploy/action.yml': "Obtains the environment's cloud credential and deploys the artifact directory; with probe 'true', only tries to obtain each listed environment's credential and writes refused, obtained or unconfigured for each to $RUNNER_TEMP/kanon-deploy-probe.json.",
  '.github/actions/smoke/action.yml': 'Checks the deployed system answers as the release expects.',
};

/** The deploy hooks' paths, from the release's requirements. @param {Requirements} req */
export const deployHookPaths = (req) => (deployOf(req)?.hooks ?? []).map((h) => h.path);

/**
 * A deploy hook's stub (plan 0010 §7): it declares the inputs the lane passes, and its one step
 * fails by name, so a lane run before the hook is filled stops there, saying which file to fill.
 * `init` writes it only where no file is, and never overwrites one.
 * @param {{ path: string, inputs: string[] }} hook
 */
export const deployHookStub = (hook) => {
  const what = hook.path.split('/')[2] ?? 'deploy';
  return [
    `# The deploy lane's ${what} hook (docs/lanes.md, "The deploy lane"). \`kanon init\` wrote this stub,`,
    '# which fails until you replace its step with your own; it never overwrites this file.',
    `name: Deploy lane ${what} hook`,
    `description: ${JSON.stringify(DEPLOY_HOOK_DOES[hook.path] ?? "Called by Kanon's deploy lane.")}`,
    'inputs:',
    ...hook.inputs.flatMap((k) => [`  ${k}:`, "    description: Passed by Kanon's deploy lane (docs/lanes.md).", '    default: ""']),
    'runs:',
    '  using: composite',
    '  steps:',
    '    - shell: bash',
    '      run: |',
    `        echo "::error file=${hook.path}::${hook.path} is the stub kanon init wrote: replace its step with your ${what} (docs/lanes.md, The deploy lane)."`,
    '        exit 1',
    '',
  ].join('\n');
};

/** The section's bullets `init` writes: the list and the reference deploy. @param {string[]} environments at least one */
export const deployBullets = (environments) => [
  `- **${CHAIN_LABELS.environments}:** ${environments.map((e) => `\`${e}\``).join(', ')}`,
  `- **${REFERENCE_LABELS.environment}:** \`${environments[0]}\``,
  `- **${REFERENCE_LABELS.workflow}:** \`${DEPLOY_CALLER_PATH.split('/').pop()}\``,
  `- **${REFERENCE_LABELS.job}:** \`${environments[0]} / deploy\``,
];

/**
 * The adoption record's `## Deploy` section for a declared list (plan 0010 §4, open-question
 * decisions 1 and 6): the list, and the reference deploy at its first environment, the caller's
 * job for it as a run lists it.
 * @param {string[]} environments at least one
 */
export const deploySection = (environments) => [
  DEPLOY_HEADING,
  '',
  "The deploy lane's environments, in deploy order: each deploys only after the one before it succeeded on the same release, and the last is production. `kanon init` writes the deploy caller from this list; the reference deploy is the first environment's (`K-PROJ-11`).",
  '',
  ...deployBullets(environments),
  '',
];

/**
 * The jobs of the checkout's workflows that reference an environment (plan 0010 D6): what the
 * adopt skill recommends the deploy environments from. `environment` as written, an expression
 * included.
 * @param {Map<string, Record<string, any>>} workflows
 * @returns {Array<{ workflow: string, job: string, environment: string }>}
 */
export const environmentJobs = (workflows) => {
  /** @type {Array<{ workflow: string, job: string, environment: string }>} */
  const out = [];
  for (const [workflow, wf] of workflows) {
    for (const [job, j] of Object.entries(isMap(wf.jobs) ? wf.jobs : {})) {
      if (!isMap(j)) continue;
      const env = isMap(j.environment) ? j.environment.name : j.environment;
      if (typeof env === 'string' && env.trim()) out.push({ workflow, job, environment: env.trim() });
    }
  }
  return out;
};

/** The release a file written by `init` pins, from its first Kanon reference, or null. @param {string} text */
const pinOf = (text) => /yedeya-labs\/kanon\/[^@\s]+@([^\s"']+)/.exec(text)?.[1] ?? null;

/**
 * THE FILES AN ANSWER TURNED OFF (#1607 point 11): each file `init` writes only on some answer, where
 * this run's answer, given by a flag or by the person, writes it no more. An answer `init` only
 * inferred or defaulted turns nothing off, since it may be wrong where the file says otherwise. Each
 * comes with the answer, and `ours`, whether a copy is exactly what `init` writes for it: such a
 * copy carries nothing of the project's, so `init` removes it. Any other copy is a `file.stale` step.
 * @param {{ a: Answers, req: Requirements }} c
 * @returns {Array<{ path: string, answer: string, ours: (text: string) => boolean }>}
 */
export const turnedOffFiles = ({ a, req }) => {
  const fixed = (/** @type {string} */ f) => a.why[f]?.source === 'flag' || a.why[f]?.source === 'asked';
  /** @type {Array<{ path: string, answer: string, ours: (text: string) => boolean }>} */
  const out = [];
  if (fixed('testDatabase') && a.database !== 'hook') {
    out.push({ path: 'docs/qa/test-database.md', answer: 'the test database answer none (--test-database none)', ours: (t) => t === TEST_DATABASE_HOOK });
  }
  if (fixed('delegation') && !a.delegation) {
    // Its one row names the delegate and the day, which `init` wrote from the answers of its run.
    const ours = (/** @type {string} */ t) => {
      const row = /^\| (.+) \| (\S+) \| (\d{4}-\d{2}-\d{2}) \|$/m.exec(t);
      return row !== null && t === delegationFile({ name: row[1] ?? '', email: row[2] ?? '' }, row[3] ?? '');
    };
    out.push({ path: 'docs/qa/sign-off-delegation.md', answer: 'no sign-off delegation (--no-delegation)', ours });
  }
  if ((fixed('lanes') || fixed('releaser')) && !appIdentities(a, req).length) {
    // Each App it checks is in its secrets; the pin is the release it was written at.
    const ours = (/** @type {string} */ t) => {
      const ids = [...t.matchAll(/^ {6}([A-Z0-9_]+)_APP_ID:/gm)].map((m) => (m[1] ?? '').toLowerCase());
      const pin = pinOf(t);
      return ids.length > 0 && pin !== null && t === appsCheckFile(ids, pin);
    };
    out.push({ path: '.github/workflows/apps-check.yml', answer: 'lanes that run as no App', ours });
  }
  // Not the release files (#1624's review): a caller of Kanon's release workflow and a release-please
  // configuration the repository has are the project's (docs/init.md, "The release workflow"), and
  // where the repository calls Kanon's release workflow, `--no-releaser` only declines the Releaser
  // App. A copy init wrote on an earlier yes calls that workflow too, so it can't be told apart.
  // The telemetry answer, not the consent answer (#1695): the older flags give the two apart.
  if (fixed('telemetry') && a.telemetry !== true) {
    out.push({ path: TELEMETRY_CALLER_PATH, answer: `no telemetry (${a.why.telemetry?.reason || 'your answer'})`, ours: (t) => { const pin = pinOf(t); return pin !== null && t === telemetryCallerFile(pin); } });
  }
  return out;
};

/**
 * The files this run removes (#1607 point 11): each a turned-off file the checkout has, that init
 * doesn't plan, and that is exactly what init writes, or never committed with `--replace-uncommitted`
 * (`replaces`). The summary counts them (#1629), and the write loop removes them.
 * @param {{ a: Answers, req: Requirements, read: (rel: string) => string | null, files: Map<string, string>, replaces: (rel: string) => boolean }} c
 */
export const removedFiles = ({ a, req, read, files, replaces }) =>
  turnedOffFiles({ a, req }).filter((off) => {
    const have = read(off.path);
    return have !== null && !files.has(off.path) && (off.ours(have) || replaces(off.path));
  });

/**
 * Every file `init` would write, by path relative to the checkout. A file it leaves to its
 * default is not here.
 * @param {{ s: Inspection, a: Answers, req: Requirements, release: string, repo: string, today: string, read: (rel: string) => string | null, workflows: Map<string, Record<string, any>>, callers?: Map<string, string>, untracked?: (rel: string) => boolean }} c
 *   `workflows`: the checkout's, parsed, by path (`checkoutWorkflows`); `callers`: where each
 *   lane's caller lives, when not at its lane's file name (`callerPaths`); `untracked`: whether
 *   git shows a file never committed (false, committed, when git can't say)
 * @returns {Map<string, string>}
 */
export const plannedFiles = ({ s, a, req, release, repo, today, read, workflows, callers = new Map(), untracked = () => false }) => {
  /** @type {Map<string, string>} */
  const files = new Map();
  // With the caller's path taken by the project's own workflow, nothing of the lane is written (#956).
  const taken = a.deployEnvironments.length > 0 && deployPathTaken(read, req);
  // A record the project has is the project's, but the Overseer's caller needs its bullet (#1315).
  const record = read(DEPLOY_RECORD);
  // So do the waivers of the choices made at install (#1607 point 14), each once.
  const recorded = taken ? { ...a, deployEnvironments: [] } : a;
  // The answers as given: a deploy list the person gave writes no "none declared" waiver, even
  // where the deploy caller's path is the project's and the record declares none for now.
  const waivers = installWaivers({ s, a, req, repo, record });
  const bullets = [...(a.lanes.includes(OVERSEER_LANE) ? [OVERSEER_BULLET] : []), ...waivers];
  const added = record !== null && bullets.length ? withChoices(record, bullets) : null;
  files.set(DEPLOY_RECORD, added ?? adoptionFile(s, recorded, repo, today, waivers));
  files.set('docs/qa/stack.md', stackFile(a.gates));
  if (a.delegation) files.set('docs/qa/sign-off-delegation.md', delegationFile(a.delegation, today));
  if (a.database === 'hook') files.set('docs/qa/test-database.md', TEST_DATABASE_HOOK);
  files.set(req.hook.path, hookFile(req.hook.inputs));
  // The notify hook the chat answer names (plan 0011 §10.2): Kanon's prebuilt hook, or the stub.
  const notifyHook = chatHookFile(a.chat, req, release);
  const notify = notifyOf(req);
  if (notifyHook !== null && notify) files.set(notify.hook.path, notifyHook);
  // The Lead writes each brief from the brief template, so it comes with the Lead's caller, and
  // one the repository has is the project's (#749).
  if (a.lanes.includes(LEAD_LANE)) files.set(BRIEF_TEMPLATE_PATH, briefTemplate());
  // And the empty locked set (K-LAYOUT-4): the Lead runs kanon-spec-coverage on its briefs, which
  // stops on a missing baseline rather than reading it as empty (kanon#1644). One the project has
  // is the project's, `kept` as any declaration.
  if (a.lanes.includes(LEAD_LANE)) files.set(LOCKED_SET, serialiseLockedSet([]));

  const ci = read('.github/workflows/ci.yml');
  const ciName = ci === null ? 'CI' : workflowName(ci, '.github/workflows/ci.yml');
  // THE RE-ASK NAMES THE CALLERS THAT ARE THERE (#1023): a covered lane's caller the repository
  // already has, by the name GitHub gives it, as the CI's name is read above; a lane with no
  // caller yet keeps its template's name, the one `init` writes for it.
  const names = new Map(Object.keys(req.lanes).flatMap((l) => {
    const path = callers.get(l) ?? `.github/workflows/${l}.yml`;
    const text = read(path);
    return text !== null && text.includes(callsLane(l)) ? [[l, workflowName(text, path)]] : [];
  }));
  for (const lane of a.lanes) {
    // The diagnose lane follows the deploy caller `init` writes, so not where the path is the project's own.
    if (lane === DIAGNOSE_LANE && taken) continue;
    const path = callers.get(lane) ?? `.github/workflows/${lane}.yml`;
    // A notifying lane's caller at this release that still maps DIGEST_WEBHOOK has its secrets:
    // rewritten, the one change the lane needs to start (plan 0011 decision 17).
    const legacy = legacyChatRewrite(read(path), lane, req, release);
    if (legacy !== null) files.set(path, legacy);
    else files.set(path, callerFile(lane, /** @type {import('./callers.mjs').Lane} */ (req.lanes[lane]), { release, ciName, defaultBranch: s.defaultBranch, claudeAuth: a.claudeAuth, names }));
    // What starts the Overseer when a merge moves its caller's pin (kanon#1913).
    if (TRIGGERS[lane]?.pinMoved) files.set(OVERSEER_TRIGGER_PATH, overseerTriggerFile(s.defaultBranch, path));
  }
  const identities = appIdentities(a, req);
  if (identities.length) files.set('.github/workflows/apps-check.yml', appsCheckFile(identities, release));
  // A new CI runs the stack document's gates after the hook (#1607 point 12), and with a Lead lane
  // Kanon's brief guard on the briefs (#1608). A CI the project has is the project's: doctor's
  // `ci.brief-guard-missing` says what to add to it.
  if (!ci) files.set('.github/workflows/ci.yml', ciFile(release, s.defaultBranch, { gates: a.gates, database: a.database === 'hook', briefGuard: a.lanes.some((l) => LEAD_LANES.includes(l)) }));
  // `lane-check` gets a workflow of its own unless another workflow has a job that reports its
  // check on every pull request: a step that uses the action in another job reports nothing
  // under that name (#444, L5's G14).
  else if (!checkReporters(new Map([...workflows].filter(([f]) => f !== LANE_CHECK_PATH)), LANE_CHECK, s.defaultBranch).length) files.set(LANE_CHECK_PATH, laneCheckFile(release));
  if (!read('.github/dependabot.yml')) files.set('.github/dependabot.yml', dependabotFile());
  // The plugin's declaration is written only into a project that has no settings file yet, or
  // whose file is the one Claude Code's own install wrote, never committed (kanon#1607): nothing
  // but Kanon's marketplace entry and its plugin, which init rewrites with `autoUpdate` on and the
  // `ref` at its release. Any other file is the project's, and the keys to merge into it are a
  // finding (`plugin.declare`).
  const settings = read(SETTINGS_PATH);
  if (a.plugin && (settings === null || settings === pluginSettingsFile(release) || (pluginInstallOnly(settings) && untracked(SETTINGS_PATH)))) files.set(SETTINGS_PATH, pluginSettingsFile(release));
  // The telemetry collector's caller, only on an explicit yes (#428).
  if (a.telemetry === true) files.set(TELEMETRY_CALLER_PATH, telemetryCallerFile(release));
  // The deploy lane's caller and its hooks' stubs, only for a declared list (plan 0010 D6).
  const deploy = deployOf(req);
  if (deploy && a.deployEnvironments.length && !taken) {
    files.set(DEPLOY_CALLER_PATH, deployCallerFile(a.deployEnvironments, req, release));
    for (const h of deploy.hooks) files.set(h.path, deployHookStub(h));
  }
  // THE RELEASE WORKFLOW (kanon#1553): with releases chosen, or with the deploy lane, which runs
  // only on a published release, its caller and release-please's starting configuration, as
  // docs/release.md gives them, each only where the repository lacks it (`releaseFiles`).
  if (writesRelease(a, read, req)) {
    const calls = callsRelease(read(RELEASE_CALLER_PATH));
    for (const [p, t] of releaseFiles({ release, defaultBranch: s.defaultBranch, releaser: a.releaser, packageName: repo.split('/')[1] || 'your-project', read, calls })) files.set(p, t);
  }
  return files;
};

/** Where GitHub looks for CODEOWNERS, in its order: the first that exists is the one it reads. */
const CODEOWNERS_PATHS = ['.github/CODEOWNERS', 'CODEOWNERS', 'docs/CODEOWNERS'];

/**
 * The user owners of `*` in the repository's CODEOWNERS (plan 0007 §4): the logins of the last
 * `*` line, as GitHub's last matching pattern wins, without its teams (`@org/team`) and emails.
 * Null when there is no CODEOWNERS, or it has no `*` line.
 * @param {(rel: string) => string | null} read
 * @returns {string[] | null}
 */
export const codeownersOf = (read) => {
  const text = CODEOWNERS_PATHS.map((p) => read(p)).find((t) => t !== null);
  if (text === undefined || text === null) return null;
  /** @type {string[] | null} */
  let owners = null;
  for (const line of text.split('\n')) {
    const [pattern, ...who] = line.replace(/(^|\s)#.*$/, '').trim().split(/\s+/);
    if (pattern === '*') owners = who.filter((w) => /^@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/.test(w)).map((w) => w.slice(1));
  }
  return owners;
};

/** The compose files, example environment files and migrations directories a test database is inferred from. */
const COMPOSE_FILES = ['compose.yaml', 'compose.yml', 'docker-compose.yml', 'docker-compose.yaml'];
const ENV_EXAMPLES = ['.env.example', '.env.sample', '.env.template', '.env.dist'];
const MIGRATIONS = ['migrations', 'db/migrate', 'db/migrations', 'prisma/migrations', 'supabase/migrations'];
const DATABASE_IMAGE = /^\s*image:\s*["']?(?:[\w.-]+\/)*(postgres|postgis|mysql|mariadb|mongo|mssql|cockroach)/im;
/** The agents' instruction files, which often name the stack (#1570). */
const AGENT_INSTRUCTIONS = ['AGENTS.md', 'CLAUDE.md', '.claude/CLAUDE.md'];
/**
 * A database, or a library that talks to one, by name, as an agents' instruction file names the
 * stack. The reference adopter's migration tool is left out (kanon#54, adopter-literals.test.ts):
 * the database named beside it names the stack all the same.
 */
const DATABASE_NAME = /\b(?:postgres(?:ql)?|mysql|mariadb|mongo(?:db|ose)?|sql server|mssql|cockroach(?:db)?|aurora|supabase|planetscale|prisma|typeorm|sequelize|knex|kysely|mikro-?orm|sqlalchemy|active ?record|ecto|hibernate|entity framework|gorm|flyway|liquibase)\b/gi;

/** Names, in the order given, as one phrase: `A`, `A and B`, `A, B and C`. @param {string[]} names */
const listed = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/**
 * Why the repository's tests need a database, or null (plan 0007 §4): a database service in a
 * compose file, `DATABASE_URL` in an example environment file, a migrations directory, or else a
 * database an agents' instruction file names (#1570), such as "Prisma + Aurora" in AGENTS.md.
 * @param {(rel: string) => string | null} read @param {(rel: string) => string[]} list
 * @returns {string | null}
 */
export const testDatabaseSignal = (read, list) => {
  for (const f of COMPOSE_FILES) if (DATABASE_IMAGE.test(read(f) ?? '')) return `a database service in ${f}`;
  for (const f of ENV_EXAMPLES) if (/^\s*(?:export\s+)?DATABASE_URL\s*=/m.test(read(f) ?? '')) return `DATABASE_URL in ${f}`;
  for (const d of MIGRATIONS) if (list(d).length) return `a migrations directory, ${d}/`;
  for (const f of AGENT_INSTRUCTIONS) {
    /** @type {Map<string, string>} */
    const names = new Map();
    for (const [name] of (read(f) ?? '').matchAll(DATABASE_NAME)) if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
    if (names.size) return `${f} names ${listed([...names.values()])}`;
  }
  return null;
};

/** Whether a workflow of the checkout runs Kanon's DCO check (`K-AGENT-44`). @param {(rel: string) => string | null} read @param {string[]} workflows their paths */
export const runsDco = (read, workflows) => workflows.some((p) => /^\s*-?\s*uses:\s*yedeya-labs\/kanon\/actions\/dco@/m.test(read(p) ?? ''));

/**
 * Whether a file `init` plans is the project's once it exists, never rewritten: a declaration,
 * the project-setup hook, a deploy hook (plan 0010 D6), or the notify hook (plan 0011 §7.1),
 * whose pin the upgrade moves with the callers' (decision 18).
 * @param {string} rel @param {Requirements} req
 */
export const projectsOwn = (rel, req) => rel.startsWith('docs/') || rel === req.hook.path || deployHookPaths(req).includes(rel) || rel === notifyOf(req)?.hook.path;

/**
 * What `init` does with a file it plans: `same`, already as it writes it; `kept`, a declaration
 * or a hook that exists, the project's; `rewritten`, the deploy lane's caller, which follows the
 * declared list (plan 0010 D6), or the project's record given the Overseer's bullet (#1315), or
 * the settings file Claude Code's install wrote, which `plannedFiles` plans only while it was never
 * committed (kanon#1607); `differs`, any other workflow that exists and differs; or `new`.
 * @param {string} rel @param {string} text @param {string | null} have @param {Requirements} req
 * @returns {'same' | 'kept' | 'rewritten' | 'differs' | 'new'}
 */
export const fileStatus = (rel, text, have, req) =>
  have === text ? 'same'
  : have !== null && rel === DEPLOY_RECORD && withChoices(have, initsBullets(text)) === text ? 'rewritten'
  : have !== null && projectsOwn(rel, req) ? 'kept'
  : have !== null && rel === DEPLOY_CALLER_PATH && callsDeployLane(have, req) ? 'rewritten'
  : have !== null && legacyChatSwap(have, req) === text ? 'rewritten'
  : have !== null && rel === SETTINGS_PATH && pluginInstallOnly(have) ? 'rewritten'
  : have !== null ? 'differs'
  : 'new';

/**
 * Every secret the chosen lanes' callers map, each once: a model lane's Claude pair as the one
 * credential the answer names (plan 0009 §10).
 * @param {Pick<Answers, 'lanes' | 'claudeAuth'>} a @param {Requirements} req
 */
export const mappedSecrets = (a, req) => [...new Set(a.lanes.flatMap((l) => (req.lanes[l] ? callerSecrets(req.lanes[l], a.claudeAuth) : [])))];

/**
 * The message kinds the chosen lanes post, each with its secret and the caller that maps it, where
 * the chat answer writes a hook (plan 0011 §10.2): each is a step for a person while the
 * repository lacks its secret. The deploy lane's kind comes with the deploy caller `init` writes,
 * `deploying` (a declared environment, by default). With none, a kind not posted is a choice, and
 * asks for nothing.
 * @param {Pick<Answers, 'lanes' | 'chat' | 'deployEnvironments'>} a @param {Requirements} req
 * @param {boolean} [deploying] whether `init` writes the deploy lane's caller
 * @returns {Array<{ kind: string, secret: string, caller: string }>}
 */
export const chatKinds = (a, req, deploying = (a.deployEnvironments ?? []).length > 0) => {
  if (!a.chat || a.chat === 'none') return [];
  const deploy = deploying ? deployKinds(req).map((k) => k.kind) : [];
  return Object.entries(notifyOf(req)?.kinds ?? {}).flatMap(([kind, k]) => {
    if (deploy.includes(kind)) return [{ kind, secret: k.secret, caller: `the deploy lane's caller, ${DEPLOY_CALLER_PATH},` }];
    const lane = k.lanes.find((l) => a.lanes.includes(l));
    return lane ? [{ kind, secret: k.secret, caller: `${lane}'s caller` }] : [];
  });
};

/**
 * A line of the summary (plan 0007 §4): its name, the `.answers` fields it shows (none for a line
 * that is what `init` does rather than an answer), its value, where the value came from, and why.
 * @typedef {{ answer: string, fields: string[], value: string, source: Source, reason: string }} SummaryLine
 */

/**
 * The summary (plan 0007 §4): one line per value, each with where it came from, shown before
 * anything is written. Every answer is on a line, so nothing is silent.
 * @param {{ s: Inspection, a: Answers, req: Requirements, repo: string, release: string, read: (rel: string) => string | null,
 *   files: Map<string, string>, rows: Map<string, string>, ownerApps: Array<{ app: string, slug: string, from: string }> | null,
 *   met: (lane: string) => boolean, holders?: Array<{ workflow: string, job: string, status: string }>, legacyCallers?: string[],
 *   replaces?: (rel: string) => boolean }} c
 *   `holders`: the jobs of the checkout's workflows that hold `id-token: write`, as doctor counts them;
 *   `legacyCallers`: the callers of a notifying lane that still map `DIGEST_WEBHOOK`;
 *   `replaces`: whether the run replaces a file that differs, never committed (#1551)
 * @returns {SummaryLine[]}
 */
export const summaryOf = ({ s, a, req, repo, release, read, files, rows, ownerApps, met, holders = [], legacyCallers = [], replaces = () => false }) => {
  /** @type {SummaryLine[]} */
  const lines = [];
  const why = (/** @type {string} */ f) => a.why[f] ?? { source: /** @type {Source} */ ('default'), reason: '' };
  const line = (/** @type {string} */ answer, /** @type {string[]} */ fields, /** @type {string} */ value, /** @type {Why} */ w) => lines.push({ answer, fields, value, source: w.source, reason: w.reason });
  const inferred = (/** @type {string} */ reason) => /** @type {Why} */ ({ source: 'inferred', reason });
  const byDefault = (/** @type {string} */ reason = '') => /** @type {Why} */ ({ source: 'default', reason });
  const feature = req.features?.find((f) => f.feature === a.feature);
  line('Feature', ['feature', 'lanes'], `${feature ? feature.title : 'Customised'}: ${a.lanes.join(', ')}`, why('lanes'));
  // A conditional lane of the feature whose condition doesn't hold, and agent-merge, each said in one line (plan 0007 §2.3).
  if (feature) {
    const out = Object.entries(feature.conditional ?? {}).filter(([l]) => !a.lanes.includes(l));
    if (out.length) line('Left out', [], out.map(([l, c]) => `${l}, only ${c.condition}`).join('; '), inferred(out.some(([l]) => met(l)) ? '' : 'none of their conditions holds here'));
  }
  if (a.lanes.includes('agent-merge')) line('Merger', [], 'agent-merge is in: the catalogue recommends it once people have merged the approved Implementer PRs by hand for a while', byDefault());
  line('Review', ['reviewTrigger'], a.reviewTrigger === 'labelled' ? 'labelled: add `review:please` to a PR to get a verdict' : 'none: no review lane', why('reviewTrigger'));
  line('Data', ['sensitiveData'], a.sensitiveData === true ? 'holds private material (## Data)' : a.sensitiveData === false ? 'holds none (## Data)' : 'not declared (## Data)', why('sensitiveData'));
  const sharing = {
    yes: `yes: telemetry on (${telemetryRegisters(HOSTED_INGEST_URL !== '')}), findings sent with evidence`,
    codes: `codes only: telemetry on (${telemetryRegisters(HOSTED_INGEST_URL !== '')}), findings sent as codes`,
    no: 'no: nothing leaves this repo, findings drafted',
  };
  line('Sharing', ['consent', 'telemetry', 'upstreamFindings', 'upstreamEvidence'], a.consent ? sharing[a.consent] : `custom: telemetry ${a.telemetry ? `on (${telemetryRegisters(HOSTED_INGEST_URL !== '')})` : 'off'}, findings ${a.upstreamFindings}`, why('consent'));
  // Beside sharing (#631): each of the repository's own jobs that could assume the telemetry
  // writer and the QA store's role, and what becomes of it.
  const own = holders.filter((h) => h.status !== 'kanon-lane').map((h) => {
    const file = h.workflow.replace(/^\.github\/workflows\//, '');
    const given = a.acceptedHolders.find((x) => x.workflow === file && x.job === h.job);
    return `${file} job ${h.job}: ${h.status === 'accepted' ? 'accepted' : given ? `accept (${given.reason})` : 'narrow or accept'}`;
  });
  line('id-token', ['acceptedIdTokenHolders'], own.length ? own.join('; ') : 'no job of your workflows holds id-token: write', why('acceptedIdTokenHolders'));
  // Only where a chosen lane runs a model: the Merger, the reconciler and the sweep map neither.
  if (a.lanes.some((l) => req.lanes[l]?.claude?.length)) line('Claude', ['claudeAuth'], CLAUDE_AUTH_LINES[a.claudeAuth], why('claudeAuth'));
  const identities = appIdentities(a, req);
  const appName = (/** @type {string} */ i) => req.identities.apps[i]?.name ?? i;
  const apps = identities.map((i) => {
    if (registerRolesOf(i, req).every((r) => rows.has(r))) return `${appName(i)}: registered`;
    const own = a.reuseApps ? (ownerApps ?? []).find((f) => f.app === i) : undefined;
    if (own) return `${appName(i)}: reuse ${own.slug}, from ${own.from.startsWith('register:') ? `${own.from.slice('register:'.length)}'s register` : "the owner's installations"}`;
    return `${appName(i)}: create`;
  });
  line('Apps', ['reuseApps'], apps.length ? apps.join('; ') : 'none: the lanes run as no App', why('reuseApps'));
  // The release workflow init writes where the repository has none (kanon#1553).
  const writing = files.has(RELEASE_CALLER_PATH) && read(RELEASE_CALLER_PATH) === null;
  line('Releases', ['releaser'], a.releaser
    ? `on: ${writing ? `${RELEASE_CALLER_PATH} and release-please's configuration, written by init; ` : ''}the Releaser App opens the release PRs`
    : writing ? `the release workflow, written by init for the deploy lane, without the Releaser App: a release it makes starts no deploy run` : 'off', why('releaser'));
  // The deploy lane (plan 0010 D6): not a feature, and nothing at all without a declared list.
  line('Deploy', ['deployEnvironments'], !a.deployEnvironments.length
    ? 'none: no deploy lane'
    : deployPathTaken(read, req)
      ? `${a.deployEnvironments.join(' then ')}: nothing written, ${DEPLOY_CALLER_PATH} is a deploy workflow of your own`
      : `${a.deployEnvironments.join(' then ')} (${a.deployEnvironments.at(-1)} is production): the deploy caller and three hook stubs`, why('deployEnvironments'));
  // The chat channel (plan 0011 §10): only where a chosen lane posts to one.
  const hookAt = notifyOf(req)?.hook.path ?? NOTIFY_HOOK_PATH;
  /** @type {Record<Chat, string>} */
  const chats = {
    slack: `Kanon's Slack hook at ${hookAt}: one Slack incoming webhook per kind`,
    webhook: `Kanon's generic webhook hook at ${hookAt}: one https URL per kind`,
    hook: `your own hook: a stub at ${hookAt} that fails by name until you fill it`,
    none: 'none: no hook, nothing posts; the daily digest runs its health job alone, and the weekly digest is left out',
  };
  if (!a.chat) line('Chat', ['chat'], 'none: no chosen lane posts to a chat channel', why('chat'));
  else {
    const legacy = legacyCallers.length ? `; ${legacyCallers.join(', ')} still map${legacyCallers.length > 1 ? '' : 's'} DIGEST_WEBHOOK, which no lane takes: posts resume only once a hook exists and the kind secrets are stored` : '';
    line('Chat', ['chat'], `${chats[a.chat]}${legacy}`, why('chat'));
  }
  const people = a.owner === a.maintainer && a.owner === a.stakeholder ? `Owner, Maintainer, Stakeholder: ${a.owner}` : `Owner ${a.owner}; Maintainer ${a.maintainer}; Stakeholder ${a.stakeholder}`;
  line('People', ['projectOwner', 'maintainer', 'stakeholder'], people, why('projectOwner'));
  line('Gates', ['gates'], a.gates.length ? a.gates.join('; ') : 'none yet', why('gates'));
  line('Test database', ['testDatabase'], a.database === 'hook' ? 'hook: your project-setup hook starts it' : 'none', why('testDatabase'));
  line('Delegation', ['delegation'], a.delegation ? `${a.delegation.name} <${a.delegation.email}>` : 'none', why('delegation'));
  line('Labels', ['deleteDefaultLabels'], `create Kanon's taxonomy; ${a.deleteDefaults ? 'delete' : 'keep'} GitHub's defaults`, why('deleteDefaultLabels'));
  line('Milestones', [], 'the bucket milestones', byDefault());
  const ruleset =
    s.rulesets === 'no' ? ['none: the plan has no rulesets, so nothing on GitHub enforces review', 'the plan']
    : s.covering.length ? [`keep ${s.covering.map((c) => c.name).join(', ')}; Lane check once a job on ${s.defaultBranch} reports it`, 'rulesets cover the default branch']
    : s.unreadable.length ? [`none created: ${s.unreadable.map((u) => u.name).join(', ')} could not be read, and may cover ${s.defaultBranch}`, 'a ruleset could not be read']
    : !s.hasCommits ? [`none yet: after the first commit to ${s.defaultBranch}`, 'the default branch has no commit']
    : s.admin ? [`create on ${s.defaultBranch}; Lane check once a job there reports it`, 'the token administers it']
    : [`a step for you: the token can't administer ${repo}`, "the token can't administer it"];
  line('Ruleset', [], ruleset[0] ?? '', inferred(ruleset[1] ?? ''));
  line('Merging', [], 'squash only', byDefault());
  line('Plugin', ['plugin'], a.plugin ? `declared in ${SETTINGS_PATH} at ${release}` : 'not declared', why('plugin'));
  line('Pin', [], `${release}, the release init runs from`, inferred(''));
  line('CI', [], read('.github/workflows/ci.yml') === null ? 'write .github/workflows/ci.yml' : 'keep .github/workflows/ci.yml', inferred(''));
  const dep = read('.github/dependabot.yml');
  line('Dependabot', [], dep === null ? 'write .github/dependabot.yml with the Kanon entry' : /yedeya-labs\/kanon\*/.test(dep) ? 'has the Kanon entry' : 'add the Kanon entry', byDefault());
  /** @type {Record<string, number>} */
  const count = { new: 0, kept: 0, same: 0, differs: 0, rewritten: 0, replaced: 0 };
  for (const [rel, text] of files) {
    const st = fileStatus(rel, text, read(rel), req);
    const status = st === 'differs' && replaces(rel) ? 'replaced' : st;
    count[status] = (count[status] ?? 0) + 1;
  }
  // A file an answer turns off, which init removes (#1629): the person confirms that too.
  count.removed = removedFiles({ a, req, read, files, replaces }).length;
  line('Files', [], `${count.new} new, ${count.kept} kept, ${count.same} already as written, ${count.differs} differ${count.rewritten ? `, ${count.rewritten} rewritten` : ''}${count.replaced ? `, ${count.replaced} replaced (never committed)` : ''}${count.removed ? `, ${count.removed} removed (an answer turns ${count.removed > 1 ? 'them' : 'it'} off)` : ''}`, inferred('from the checkout'));
  const steps = [
    ...apps.filter((x) => / create$/.test(x)).map((x) => `create the ${x.split(':')[0]} App`),
    ...apps.filter((x) => /: reuse /.test(x)).map((x) => `1 key for the ${x.split(':')[0]}`),
    ...mappedSecrets(a, req).filter((n) => n === CLAUDE_SECRETS.subscription || n === CLAUDE_SECRETS['api-key']).filter((n) => !s.secrets?.has(n))
      .map((n) => (n === CLAUDE_SECRETS['api-key'] ? 'the Claude API key' : 'the Claude token')),
    ...chatKinds(a, req, a.deployEnvironments.length > 0 && !deployPathTaken(read, req)).filter((k) => !s.secrets?.has(k.secret)).map((k) => `the ${KIND_WORDS[k.kind] ?? k.kind}'s chat secret`),
    ...(a.chat === 'hook' ? ['fill the notify hook'] : []),
    ...(a.deployEnvironments.length && deployOf(req) && !deployPathTaken(read, req) ? ['fill the deploy hooks', `${a.deployEnvironments.length} GitHub environment(s)`] : []),
    'merge the PR',
    ...(a.lanes.includes(REVIEW_LANE) ? ['1 test PR'] : []),
  ];
  line('Your steps', [], steps.join(', '), inferred(''));
  return lines;
};

/**
 * The summary as a person reads it: a heading with the repository, then a line per value, its
 * name, its value and where it came from.
 * @param {SummaryLine[]} lines @param {{ s: Inspection, repo: string, release: string }} c
 */
export const summaryText = (lines, { s, repo, release }) => [
  `Kanon ${release} for ${repo} (${s.isPrivate ? 'private' : 'public'}, ${s.kind === 'User' ? 'personal account' : 'organisation'}; rulesets: ${s.rulesets})`,
  '',
  ...lines.map((l) => `${l.answer.padEnd(15)}${l.value.padEnd(52)} ${l.source}${!l.reason ? '' : l.reason.startsWith('from ') ? ` ${l.reason}` : `: ${l.reason}`}`),
];

/** The JSON output's contract (docs/init.md). A breaking change to it changes this. */
export const SCHEMA = 'kanon-init/v1';

/**
 * Something left to a person or a program, in the finding shape every `kanon` command's JSON
 * shares (docs/cli-json.md).
 * @typedef {{ id: string, category: string, blocking: boolean, subject: string, message: string, fix: { text: string, commands: string[], url: string | null } }} Finding
 */

/**
 * The JSON document `init` prints with `--json` (docs/init.md), filled in as it runs. `error` is
 * set only when it stopped before inspecting the repository, or on a usage error found after it
 * (a stale --accept-id-token-holder, #1879), so nothing changed.
 * @typedef {{
 *   repository: string | null,
 *   pin: string | null,
 *   token: { source: string, login: string | null, needs: import('./gh-token.mjs').TokenNeed[] | null } | null,
 *   dryRun: boolean,
 *   inspection: Record<string, unknown> | null,
 *   answers: Record<string, unknown> | null,
 *   catalogue: ReturnType<typeof laneCatalogue>,
 *   features: ReturnType<typeof featureCatalogue>,
 *   summary: SummaryLine[],
 *   files: Array<{ path: string, status: 'new' | 'same' | 'kept' | 'rewritten' | 'replaced' | 'removed' | 'differs', content: string | null, diff: string[] }>,
 *   changes: Array<{ kind: string, subject: string, message: string }>,
 *   apps: { identities: string[], missing: string[], reuse: Array<{ app: string, slug: string }>, command: string | null, outcome: string, exitCode: number | null } | null,
 *   findings: Finding[],
 *   notes: string[],
 *   failures: string[],
 *   error: string | null,
 *   latest: { release: string | null, newer: boolean | null },
 * }} Report
 */

/**
 * The deploy environments the adoption record of the checkout at `dir` declares, read through the
 * one parser every reader uses (plan 0010 §4): none where there is no checkout, no record, or a
 * `## Deploy` section it refuses, which the run itself then stops on.
 * @param {Pick<Deps, 'git' | 'readFile'>} deps @param {string} dir
 * @returns {string[]}
 */
export const recordEnvironments = (deps, dir) => {
  const top = deps.git(['-C', resolve(dir), 'rev-parse', '--show-toplevel']);
  if (top.status !== 0) return [];
  try {
    return parseDeployDeclaration(deps.readFile(join(top.stdout.trim(), DEPLOY_RECORD)) ?? '').environments;
  } catch (e) {
    if (e instanceof DeclarationError) return [];
    throw e;
  }
};

/**
 * `kanon init`. Returns the exit code: 0 when it ran (manual steps may remain, and are printed),
 * 1 when something failed, 2 on a usage error. With `--json`, the same exit code, one JSON
 * document on standard output, and the prose on standard error.
 * @param {string[]} argv @param {Partial<Deps>} [overrides]
 */
export const init = async (argv, overrides = {}) => {
  const base = { ...realDeps, ...overrides };
  /** @type {Requirements | null} */
  let req = null;
  /** @type {string | null} the release's requirements file could not be read */
  let reqError = null;
  try {
    req = base.requirements();
  } catch (e) {
    reqError = `could not read this release's requirements file (${/** @type {Error} */ (e).message}). Nothing was changed.`;
  }
  /** @type {ReturnType<typeof parseArgs> | null} */
  let opts = null;
  /** @type {string | null} */
  let usageError = null;
  if (req) {
    try {
      opts = parseArgs(argv, req, (dir) => recordEnvironments(base, dir));
    } catch (e) {
      usageError = /** @type {Error} */ (e).message;
    }
  }
  // Under `--json` standard output holds the document alone: the prose moves to standard error.
  // Whether the run is under `--json` is what the parse says, so a "--json" taken as a value
  // can't print a document from a run that asks questions (#372); only arguments that don't
  // parse fall back to whether "--json" is among them, to print the error document.
  const wantsJson = opts ? opts.json : argv.includes('--json');
  /** @type {Deps} */
  const deps = wantsJson ? { ...base, out: base.err } : base;
  const { out, err } = deps;
  /** @type {Report} */
  const rep = { repository: null, pin: null, token: null, dryRun: false, inspection: null, answers: null, catalogue: [], features: [], summary: [], files: [], changes: [], apps: null, findings: [], notes: [], failures: [], error: null, latest: { release: null, newer: null } };
  const emit = (/** @type {number} */ code) => {
    if (wantsJson) base.out(JSON.stringify(document(rep, code, deps.release()), null, 2));
    return code;
  };
  if (!req) {
    rep.error = reqError;
    err(`kanon init: ${rep.error}`);
    return emit(1);
  }
  if (!opts) {
    rep.error = usageError;
    err(`kanon init: ${rep.error}`);
    err(usage(req));
    return emit(2);
  }
  if (opts.help) {
    out(usage(req));
    return 0;
  }
  rep.dryRun = opts.dryRun;
  if (!opts.yes && deps.ask === realDeps.ask && !process.stdin.isTTY) {
    rep.error = "standard input is not a terminal, so it can't ask; pass --yes to take every default, with a flag for each answer you want to give. Nothing was changed.";
    err(`kanon init: ${rep.error}`);
    return emit(2);
  }
  try {
    const code = await run(deps, opts, req, rep);
    // Once it has inspected the repository, so a refusal still calls nothing on GitHub.
    if (rep.inspection !== null) {
      rep.latest = await latestRelease(deps.gh, deps.release());
      if (rep.latest.newer) {
        const line = `Kanon ${rep.latest.release} is out, and this is ${deps.release()}: the skills and this command follow ${deps.release()}'s rules. To install the latest, move the kanon plugin to ${rep.latest.release} first, then run this again (docs/skills.md, "Moving the plugin").`;
        out(line);
        rep.notes.push(line);
      }
    }
    return emit(code);
  } catch (e) {
    // An error `run` did not expect, such as a file it could not write (#375). The document
    // still prints: before the inspection nothing had changed, so it is the error document;
    // after it, it is `failed`, with what was already done (`files`, `changes`) and the error
    // among `failures`.
    const message = `stopped on an unexpected error: ${/** @type {Error} */ (e).message}`;
    err(`kanon init: ${message}`);
    if (rep.inspection === null) rep.error = `${message}. Nothing was changed.`;
    else rep.failures.push(message);
    return emit(1);
  } finally {
    rl?.close();
    rl = null;
  }
};

/**
 * The JSON document (docs/init.md): the error document when `init` stopped before it inspected
 * anything, or on a usage error found after it (#1879), otherwise the whole run. Exported for its test.
 * @param {Report} rep @param {number} exitCode @param {string} release
 */
export const document = (rep, exitCode, release) => {
  if (rep.error !== null || rep.inspection === null) return { schema: SCHEMA, kanon: release, status: 'error', exitCode, error: rep.error ?? `exit ${exitCode}` };
  const status = exitCode !== 0 ? 'failed' : rep.findings.length ? 'steps-left' : 'complete';
  return {
    schema: SCHEMA,
    kanon: release,
    status,
    exitCode,
    pin: rep.pin,
    repository: rep.repository,
    token: rep.token,
    dryRun: rep.dryRun,
    inspection: rep.inspection,
    answers: rep.answers,
    catalogue: rep.catalogue,
    features: rep.features,
    summary: rep.summary,
    files: rep.files,
    changes: rep.changes,
    apps: rep.apps,
    findings: rep.findings,
    notes: rep.notes,
    failures: rep.failures,
    latest: rep.latest,
  };
};

/**
 * Kanon's latest stable release, as GitHub's latest release names it (a candidate is a
 * pre-release, never the latest), and whether it is newer than the release running, so the adopt
 * skill stops and offers the newer one before it installs an old one (#1551 point 1). Null for
 * both when GitHub didn't say, which blocks nothing.
 * @param {Deps['gh']} gh @param {string} running `vX.Y.Z`
 * @returns {Promise<{ release: string | null, newer: boolean | null }>}
 */
export const latestRelease = async (gh, running) => {
  /** @type {string | null} */
  let tag;
  try {
    const r = await gh(['api', `repos/${KANON_MARKETPLACE_REPO}/releases/latest`]);
    const name = r.status === 0 ? JSON.parse(r.stdout)?.tag_name : null;
    tag = typeof name === 'string' && /^v\d+\.\d+\.\d+$/.test(name) ? name : null;
  } catch {
    tag = null;
  }
  const parts = (/** @type {string} */ v) => (/^(?:candidate-)?v(\d+)\.(\d+)\.(\d+)$/.exec(v) ?? []).slice(1).map(Number);
  if (tag === null || parts(running).length !== 3) return { release: tag, newer: null };
  const [a, b] = [parts(tag), parts(running)];
  const i = a.findIndex((x, k) => x !== b[k]);
  return { release: tag, newer: i >= 0 && /** @type {number} */ (a[i]) > /** @type {number} */ (b[i]) };
};

/**
 * @param {Deps} deps @param {ReturnType<typeof parseArgs>} opts @param {Requirements} req @param {Report} rep
 */
const run = async (deps, opts, req, rep) => {
  const { out, err } = deps;
  const dry = opts.dryRun;
  /** Stops before anything changed: the prose on standard error, the sentence in the report. */
  const stop = (/** @type {number} */ code, /** @type {string[]} */ lines) => {
    for (const l of lines) err(`kanon init: ${l}`);
    rep.error = lines.join(' ');
    return code;
  };

  // The checkout, and the repository it is of.
  const top = deps.git(['-C', resolve(opts.dir), 'rev-parse', '--show-toplevel']);
  if (top.status !== 0) return stop(1, [`${resolve(opts.dir)} is not a git checkout. Run it from your repository's checkout, or pass --dir. Nothing was changed.`]);
  let repo = opts.repo;
  if (!repo) {
    const origin = deps.git(['-C', top.stdout.trim(), 'remote', 'get-url', 'origin']);
    repo = (origin.status === 0 && remoteRepo(origin.stdout)) || '';
    if (!repo) return stop(1, [`${top.stdout.trim()} has no origin remote on GitHub; pass --repo <owner>/<repo>. Nothing was changed.`]);
  }
  rep.repository = repo;
  const [ownerName = '', repoName = ''] = repo.split('/');
  // checkoutCheck reads git only.
  const where = checkoutCheck(/** @type {import('./apps.mjs').Deps} */ (/** @type {unknown} */ ({ git: deps.git })), opts.dir, ownerName, repoName);
  if (where.refusal) return stop(1, where.refusal.map((l) => l.replace('--register <path> to write the register somewhere else on purpose', '--repo <owner>/<repo> for the checkout\'s own repository')));
  const root = where.root;
  const read = (/** @type {string} */ rel) => deps.readFile(join(root, rel));
  const releases = callsRelease(read('.github/workflows/release.yml'));
  // THE DEPLOY DECLARATION (plan 0010 D6), read through its one parser before anything else: a
  // record whose `## Deploy` doesn't parse is the project's to fix, and a caller written beside it
  // would follow a list nobody can read.
  /** @type {ReturnType<typeof parseDeployDeclaration>} */
  let declaration;
  try {
    declaration = parseDeployDeclaration(read(DEPLOY_RECORD) ?? '');
  } catch (e) {
    if (!(e instanceof DeclarationError)) throw e;
    return stop(1, [`${e.message}. Fix the record's ${DEPLOY_HEADING} section first (docs/lanes.md, "The deploy lane"). Nothing was changed.`]);
  }
  const declaredEnvironments = declaration.environments;
  const odd = unwritableEnvironment(declaredEnvironments);
  if (odd !== undefined) {
    const line = deployListLine(read(DEPLOY_RECORD) ?? '');
    return stop(1, [`${DEPLOY_RECORD}:${line} declares the environment \`${odd}\`, which init can't write into the deploy caller: use letters, digits, ".", "_" and "-". Nothing was changed.`]);
  }
  if (opts.given.deployEnvironments?.length && !deployOf(req)) {
    return stop(2, ["--deploy-environments needs a release of Kanon that ships the deploy lane, and this one's requirements have no deploy entry. Nothing was changed."]);
  }

  const who = await whoami(deps.gh, deps.env);
  out(who.line);
  // What the adopt skill's token needs, from docs/doctor.md's table (kanon#1607): never what it holds,
  // which GitHub doesn't show for a fine-grained token.
  rep.token = { source: who.source, login: who.login, needs: skillTokenNeeds('adopt') };
  if (who.refusal) return stop(1, who.refusal);

  // THE PIN (plan 0012 decision 5, CLI-1): the release this tree is when Kanon has its tag, else
  // its candidate's tag, else nothing to pin, and it stops before reading anything else.
  const pinned = await releasePin(deps.gh, deps.release(), deps.git);
  if (pinned.refusal !== null) return stop(1, [pinned.refusal]);
  const release = pinned.pin;
  rep.pin = release;

  // 1. Inspect.
  /** @type {Inspection} */
  let s;
  try {
    s = await inspect(deps, repo);
  } catch (e) {
    return stop(1, [`${/** @type {Error} */ (e).message}. Nothing was changed.`]);
  }
  // A lane counts as installed when its caller calls it, not when a file has its name: in a
  // repository that hosts the lanes that path holds the lane itself, and its caller lives where
  // the adoption record's caller.misplaced waiver says (#451). Doctor reads the waivers, and init
  // reads them as doctor does; doctor imports init, so init loads it only once both are loaded.
  const { ADOPTION_RECORD, EXACT_RELEASE, idTokenHolders, readHolderAcceptances, readWaivers, unacceptedHolder } = await import('./doctor.mjs');
  const waived = readWaivers(read(ADOPTION_RECORD)).waivers.filter((w) => w.id === 'caller.misplaced').map((w) => w.subject);
  const callers = callerPaths(Object.keys(req.lanes), read, waived);
  const installed = Object.keys(req.lanes).filter((l) => (read(/** @type {string} */ (callers.get(l))) ?? '').includes(callsLane(l)));
  rep.inspection = {
    owner: s.owner,
    ownerKind: s.kind === 'User' ? 'user' : 'organization',
    private: s.isPrivate,
    defaultBranch: s.defaultBranch,
    hasCommits: s.hasCommits,
    admin: s.admin,
    tokenCoversRepository: s.tokenCovers,
    rulesets: s.rulesets,
    mergeQueue: s.mergeQueue,
    defaultBranchMergeQueue: mergesThroughQueue(s),
    defaultBranchRulesets: s.covering.map((c) => String(c.name)),
    inactiveRulesets: s.inactive.map((c) => ({ name: String(c.name), enforcement: String(c.enforcement) })),
    unreadableRulesets: s.unreadable.map((u) => ({ id: u.id, name: u.name, why: u.why })),
    labels: [...s.labels].sort(),
    milestones: [...s.milestones].sort(),
    secrets: s.secrets ? [...s.secrets].sort() : null,
    installedLanes: installed,
    callsRelease: releases,
    codeowners: codeownersOf(read),
    environments: s.environments,
  };
  rep.catalogue = laneCatalogue(req, installed);
  // A feature's conditional lane is in when its condition holds here (plan 0007 §2.3): the hook it
  // calls exists in the checkout, or the repository holds the secret it takes.
  const met = (/** @type {string} */ lane) => {
    const c = req.features?.flatMap((f) => Object.entries(f.conditional ?? {})).find(([l]) => l === lane)?.[1];
    return Boolean(c && ((c.hook && read(c.hook) !== null) || (c.secret && s.secrets?.has(c.secret))));
  };
  rep.features = featureCatalogue(req, met);
  out('');
  out(`== ${repo}, at Kanon ${release}${dry ? ' (dry run: nothing will change)' : ''} ==`);
  out(`- ${s.kind === 'User' ? 'A personal account' : 'An organisation'}'s ${s.isPrivate ? 'private' : 'public'} repository; default branch ${s.defaultBranch}${s.hasCommits ? '' : ', with no commit yet'}.`);
  out(`- Rulesets: ${s.rulesets}. Merge queue: ${s.mergeQueue}. Environments: ${s.environments === null ? "not readable with this token" : s.environments.length ? s.environments.join(', ') : 'none'} (only the deploy lane uses them).`);
  out(s.tokenCovers === false ? `- Your token doesn't cover ${repo}: its repository access leaves it out, so it can read only what is public there, and every write would fail.` : `- Your token ${s.admin ? 'can' : "can't"} administer the repository.`);
  out(`- ${s.labels.size} label(s); ${s.covering.length} ruleset(s) on the default branch; secrets ${s.secrets ? `readable (${s.secrets.size})` : 'not readable with this token'}.`);

  // 2. Ask.
  const gitName = deps.git(['-C', root, 'config', 'user.name']).stdout.trim();
  const gitEmail = deps.git(['-C', root, 'config', 'user.email']).stdout.trim();
  // THE OWNER'S APPS (#363): Kanon's Apps the owner already has, from its installations (the
  // reader `kanon doctor` shares), looked for only when this register lacks one of them. An
  // installation whose App this register already names is this repository's own. Each App is
  // matched alike, the Releaser as strictly as the Author and the Judge (#462): its exact
  // permissions, no events, and an App of the owner's own, never another account's. When the
  // installations can't be listed, the registers of the owner's other repositories name the Apps
  // it has (plan 0007 G4); when they can, they decide, so an App they show drifted isn't offered.
  const rows = registerRows(read(REGISTER_PATH));
  const named = new Set(rows.values());
  const lacking = Object.keys(req.identities.apps).filter((i) => registerRolesOf(i, req).some((r) => !rows.has(r)));
  /** @type {Array<{ app: string, slug: string, appId: number | null, from: string }> | null} null when neither the installations nor another register names one */
  let ownerApps = [];
  /** @type {string | null} why the installations can't be listed */
  let unlisted = null;
  if (lacking.length) {
    const { listed, installs } = await ownerInstallations(deps.gh, s.owner, s.kind);
    if (installs) ownerApps = (await ownersOwn(deps.gh, s.owner, ownerKanonApps(installs, s.owner, req.identities.apps).filter((f) => !named.has(f.slug)))).map((f) => ({ ...f, from: 'installation' }));
    else {
      const registered = await ownerRegisters(deps.gh, s.owner, repoName, req);
      const own = registered ? await ownersOwn(deps.gh, s.owner, registered.filter((f) => !named.has(f.slug))) : [];
      ownerApps = own.length ? own.map((f) => ({ ...f, appId: f.appId ?? null })) : null;
      unlisted = `the token can't list ${s.owner}'s App installations (${listed.stderr.trim() || `exit ${listed.status}`}), so init can't tell whether ${s.owner} already has Kanon's Apps. ${
        s.kind === 'Organization' ? `Only an owner of ${s.owner} can list them, with the organisation's Administration permission (read).` : "On a personal account gh's token can't list them."
      }`;
    }
  }
  rep.inspection.ownerApps = ownerApps && ownerApps.map((f) => ({ app: f.app, slug: f.slug, from: f.from }));
  // The Apps the register lacks that no installation list could rule out (#652): with the
  // installations unlisted, another register naming some says nothing of the rest, so the adopt
  // skill asks about each of these, not only when `ownerApps` is null.
  rep.inspection.appsNotLookedFor = unlisted === null ? [] : lacking.filter((i) => !(ownerApps ?? []).some((f) => f.app === i));
  out('');
  const workflows = checkoutWorkflows(deps, root);
  rep.inspection.deployWorkflows = environmentJobs(workflows);
  // THE ID-TOKEN HOLDERS (#631), counted with doctor's own check, so that what doctor would block
  // on after the pull request is named here, before the consent question. A caller of a Kanon lane
  // pinned at any exact release is Kanon's here: doctor holds it to the release the callers pin,
  // and the person has nothing to decide about it.
  // A job of the deploy lane's caller at an exact release holds the grant the lane's probe and
  // deploy jobs need, as a store-coupled lane's caller does (plan 0010 §12): Kanon's, not the
  // person's to decide.
  const deployLane = deployOf(req);
  const deployWorkflowFiles = deployLane ? [deployLane.workflows.release, deployLane.workflows.environment] : [];
  const holders = idTokenHolders({ workflows, accepted: readHolderAcceptances(read(ADOPTION_RECORD)).accepted, pinned: (ref) => EXACT_RELEASE.test(ref), req }).map((h) => {
    const m = /^yedeya-labs\/kanon\/\.github\/workflows\/([\w.-]+)\.yml@(.+)$/.exec(h.calls ?? '');
    const kanons = m !== null && deployWorkflowFiles.includes(m[1] ?? '') && EXACT_RELEASE.test(m[2] ?? '');
    return h.status === 'unaccepted' && kanons ? { ...h, status: /** @type {typeof h.status} */ ('kanon-lane'), reason: null } : h;
  });
  rep.inspection.idTokenHolders = holders;
  for (const h of opts.given.acceptHolders ?? []) {
    if (!holders.some((x) => x.workflow === `.github/workflows/${h.workflow}` && x.job === h.job)) {
      return stop(2, [`${h.workflow}'s job ${h.job} holds no id-token: write in this checkout, so ${ACCEPT_FLAG} has nothing to accept there, and the acceptance would be stale (doctor's id-token.stale-acceptance). Nothing was changed.`]);
    }
  }
  const given = (/** @type {{ workflow: string, job: string }} */ h) => (opts.given.acceptHolders ?? []).find((x) => `.github/workflows/${x.workflow}` === h.workflow && x.job === h.job);
  // THE NOTIFY HOOK (plan 0011 §10.1): its kind, as the notify block names it, answers the chat
  // question; and the callers of a notifying lane that still map DIGEST_WEBHOOK (decision 17).
  const notifyText = read(notifyOf(req)?.hook.path ?? NOTIFY_HOOK_PATH);
  const chatHook = notifyOf(req) && notifyText !== null ? hookKind(notifyText) : null;
  const legacyCallers = notifyingLanes(req).map((l) => /** @type {string} */ (callers.get(l))).filter((p) => p && mapsLegacyChat(read(p), req));
  rep.inspection.notifyHook = chatHook;
  /** @type {AskContext} */
  const ctx = {
    login: who.login ?? ownerName,
    gates: suggestGates(read),
    gitName,
    gitEmail,
    req,
    installed,
    releases,
    reusable: (ids) => (ownerApps ?? []).filter((f) => ids.includes(f.app) && lacking.includes(f.app)),
    codeowners: /** @type {string[] | null} */ (rep.inspection.codeowners),
    database: testDatabaseSignal(read, (rel) => deps.listDir(join(root, rel))),
    runsDco: runsDco(read, deps.listDir(join(root, '.github/workflows')).filter((n) => /\.ya?ml$/.test(n)).map((n) => `.github/workflows/${n}`)),
    hasCommits: s.hasCommits,
    isPrivate: s.isPrivate,
    met,
    release,
    secrets: s.secrets,
    claudeMapped: callersClaudeAuth(installed, req, workflows, callers),
    holders: holders.filter((h) => h.status === 'unaccepted' && !given(h)),
    defaultBranch: s.defaultBranch,
    declaredEnvironments,
    deployCallerTaken: deployPathTaken(read, req),
    chatHook,
  };
  const a = await askAll(deps, opts, ctx);
  // THE SUMMARY (plan 0007 §4): every value, and where it came from, before anything is written.
  // Without --yes it is confirmed in one question, or changed, a group at a time, and shown again.
  const plan = () => plannedFiles({ s, a, req, release, repo, today: deps.today(), read, workflows, callers, untracked });
  // A file that differs and was never committed (#1551): an earlier release's init wrote it in
  // this checkout, as a re-run at a newer release over an installation in progress finds them,
  // or the person wrote it. init can't tell which, so it replaces one only with
  // --replace-uncommitted, the person's word that nobody edited it, and otherwise names them.
  // One git process for every file, read the first time a file differs, by the summary or the
  // loop, which so decide alike. Git failing to list them counts each as committed, so nothing
  // is offered or replaced on a guess.
  /** @type {Set<string> | null | undefined} null when git couldn't list them */
  let tracked;
  /** @param {string} rel */
  const untracked = (rel) => {
    if (tracked === undefined) {
      const ls = deps.git(['-C', root, 'ls-files', '-z']);
      tracked = ls.status === 0 ? new Set(ls.stdout.split('\0').filter(Boolean)) : null;
    }
    return tracked !== null && !tracked.has(rel);
  };
  /**
   * Whether this run replaces a file that differs: one never committed, with the flag, and nothing
   * marking it as the project's own (#1586). A release workflow at the caller's path that calls no
   * Kanon release workflow is the project's (cli/release-files.mjs): init only shows it, flag or no.
   * @param {string} rel
   */
  const ownFile = (rel) => rel === RELEASE_CALLER_PATH && !callsRelease(read(rel));
  /** Whether this run replaces a file that differs. @param {string} rel */
  const replaces = (rel) => opts.replaceUncommitted && untracked(rel) && !ownFile(rel);
  for (;;) {
    rep.summary = summaryOf({ s, a, req, repo, release, read, files: plan(), rows, ownerApps, met, holders, legacyCallers, replaces });
    out('');
    for (const l of summaryText(rep.summary, { s, repo, release })) out(l);
    if (a.lanes.includes(REVIEW_LANE)) {
      out('');
      out(REVIEW_HOW);
    }
    if (opts.yes) break;
    out('');
    // An answer it doesn't recognise is Stop, the safe side: this is the last gate before anything changes.
    const go = await choose(deps, CONFIRM_QUESTION, CONFIRM_OPTIONS, 'install', 'install', 'stop');
    if (go === 'install') break;
    if (go === 'stop') {
      out('Stopped: nothing was written or changed.');
      return 0;
    }
    await changeSomething(deps, a, ctx, opts.given);
  }
  for (const n of a.notes) {
    out(n);
    rep.notes.push(n);
  }
  if (a.sensitiveData === null) {
    const line = "Whether the repository holds private or sensitive material is not declared: the adoption record's ## Data section says so. Give --sensitive-data or --no-sensitive-data to declare it.";
    out(line);
    rep.notes.push(line);
  }
  rep.answers = {
    projectOwner: a.owner,
    maintainer: a.maintainer,
    stakeholder: a.stakeholder,
    lanes: a.lanes,
    gates: a.gates,
    testDatabase: a.database,
    delegation: a.delegation,
    deleteDefaultLabels: a.deleteDefaults,
    releaser: a.releaser,
    reuseApps: a.reuseApps,
    plugin: a.plugin,
    telemetry: a.telemetry,
    upstreamFindings: a.upstreamFindings,
    upstreamEvidence: a.upstreamEvidence,
    feature: a.feature,
    reviewTrigger: a.reviewTrigger,
    sensitiveData: a.sensitiveData,
    consent: a.consent,
    claudeAuth: a.claudeAuth,
    acceptedIdTokenHolders: a.acceptedHolders,
    deployEnvironments: a.deployEnvironments,
    chat: a.chat,
  };
  // The catalogue and the features name the credential the callers map (plan 0009 §9).
  rep.catalogue = laneCatalogue(req, installed, a.claudeAuth);
  rep.features = featureCatalogue(req, met, a.claudeAuth);

  /** @type {string[]} what changed (or, in a dry run, would) */
  const changed = [];
  /** @param {string} kind @param {string} subject @param {string} message */
  const change = (kind, subject, message) => {
    changed.push(message);
    rep.changes.push({ kind, subject, message });
  };
  /** @type {string[][]} the steps left to a person, each a few lines */
  const manual = [];
  /**
   * A step left to a person: its prose lines, and its finding.
   * @param {{ id: string, category: string, subject: string, prose: string, message: string, text: string, commands: string[], lines?: string[], url?: string | null, blocking?: boolean }} f
   */
  const step = (f) => {
    manual.push([f.prose, ...(f.lines ?? f.commands)]);
    rep.findings.push({ id: f.id, category: f.category, blocking: f.blocking ?? false, subject: f.subject, message: f.message, fix: { text: f.text, commands: f.commands, url: f.url ?? null } });
  };
  /** A failure, said on standard error and kept in the report. @param {string} line */
  const failed = (line) => {
    err(`kanon init: ${line}`);
    rep.failures.push(line);
  };
  /** A fact printed for a person, kept as a note. @param {string} line */
  const note = (line) => {
    out(line);
    rep.notes.push(line);
  };
  let failures = 0;
  const verb = dry ? 'Would create' : 'Created';
  // A token whose repository access leaves the repository out (#1551) fails every write below
  // for that reason, whatever permissions it holds, so each write's step names the coverage, not
  // a permission the person may well have granted already.
  // A write whose last answer, past gh-retry's retries, was still a rate limit or GitHub failing
  // (kanon#1607) names neither: the token was shown to hold the permission, so the step says to
  // run init again. A permission is named only on a 403 without a rate-limit marker, or a 404, or
  // where init made no call (a token that can't administer the repository); another refusal is
  // given as GitHub said it.
  /** Why the token couldn't. @param {string} permission @param {string[]} [answers] the failed calls' stderr */
  const needs = (permission, answers = []) => {
    const cause = failureCause(answers);
    return cause === 'transient' ? TRANSIENT_WHY
      : s.tokenCovers === false ? `the token's repository access doesn't cover ${repo}`
      : cause === 'other' ? `GitHub refused it: ${firstLine(answers)}`
      : `it needs ${permission}`;
  };
  /** The token that can, or, on a transient failure, the same run again. @param {string} permission @param {string[]} [answers] */
  // A refusal that is neither the rate nor a permission, quoted after `GitHub refused it:`, is
  // fixed where GitHub says, with the same token (kanon#1633): the fix never asks for another.
  const tokenWith = (permission, answers = []) => (failureCause(answers) === 'transient' ? `the same token, by running kanon init again in a few minutes (${TRANSIENT_WHY.split(';')[0]})`
    : s.tokenCovers === false ? `a token whose repository access covers ${repo}, with ${permission}`
    : failureCause(answers) === 'other' ? 'the same token, once what GitHub refused is fixed'
    : `a token that has ${permission}`);
  /** Who failed, for a step's message. @param {string[]} answers */
  const couldNot = (answers) => (failureCause(answers) === 'transient' ? 'GitHub limited the rate (or failed) when init tried'
    : failureCause(answers) === 'other' && s.tokenCovers !== false ? 'init could not' : 'the token could not');
  if (s.tokenCovers === false) {
    note(`The token gh uses doesn't cover ${repo}: GitHub refused it the repository's collaborators, which any token that covers the repository can read, so ${dry ? 'every write to it would fail' : 'every write to it fails'}. Add ${repo} to the fine-grained token's Repository access (https://github.com/settings/personal-access-tokens), or use a token that covers it, then run kanon init again.`);
  }

  // 3. Write the files.
  out('');
  out('== Files ==');
  const files = plan();
  let wrote = false;
  /** @type {string[]} the files that differ, never committed, which the flag would replace */
  const replaceable = [];
  for (const [rel, text] of files) {
    const have = read(rel);
    if (have === text) {
      out(`${rel}: already as init writes it.`);
      rep.files.push({ path: rel, status: 'same', content: text, diff: [] });
      continue;
    }
    if (have !== null && fileStatus(rel, text, have, req) === 'kept') {
      // A declaration, or a hook, is the project's once it exists: init never rewrites one, the
      // record's Overseer bullet (#1315) and the waivers of choices made at install (#1607 point
      // 14) aside, and its content is the project's to say, so no
      // difference is printed.
      out(`${rel}: exists, and is the project's; left unchanged.`);
      rep.files.push({ path: rel, status: 'kept', content: null, diff: [] });
      continue;
    }
    if (have !== null && fileStatus(rel, text, have, req) === 'rewritten') {
      // The deploy lane's caller follows the declared list (plan 0010 D6): init rewrites the one
      // it wrote, and leaves a deploy workflow of the project's own, which calls no lane, alone.
      const diff = lineDiff(have, text).filter((l) => !l.startsWith('  '));
      if (!dry) deps.writeFile(join(root, rel), text);
      wrote = true;
      // Or a notifying lane's caller at this release that still maps DIGEST_WEBHOOK (plan 0011
      // decision 17), or the project's record, given the bullet the Overseer's caller needs (#1315)
      // or the waivers of choices made at install (#1607 point 14).
      const from = rel === DEPLOY_CALLER_PATH ? 'from the declared deploy environments'
        : rel === ADOPTION_RECORD ? `adding ${diff.filter((l) => l.startsWith('+ - ')).map((l) => l.slice(2)).join(' and ')} under ${CHOICES_HEADING}, which the Overseer's caller or a choice made at install needs (K-LAYOUT-10), and nothing else`
        : rel === SETTINGS_PATH ? `as its own: Claude Code's plugin install wrote it, and it was never committed, so init sets "${AUTO_UPDATE}": true and the ref to ${release} (kanon#1607)`
        : "mapping its lane's chat secret in place of DIGEST_WEBHOOK, which no lane takes (plan 0011 decision 17)";
      change('file', rel, `${dry ? 'Would rewrite' : 'Rewrote'} ${rel} ${from}`);
      rep.files.push({ path: rel, status: 'rewritten', content: text, diff });
      out(`${rel}: ${dry ? 'would rewrite it' : 'rewrote it'} ${from}. The difference:`);
      for (const l of diff) out(`    ${l}`);
      continue;
    }
    if (have !== null && replaces(rel)) {
      const diff = lineDiff(have, text).filter((l) => !l.startsWith('  '));
      if (!dry) deps.writeFile(join(root, rel), text);
      wrote = true;
      change('file', rel, `${dry ? 'Would replace' : 'Replaced'} ${rel}, never committed, with what init writes at ${release} (--replace-uncommitted)`);
      rep.files.push({ path: rel, status: 'replaced', content: text, diff });
      out(`${rel}: never committed, and differs: ${dry ? 'would replace it' : 'replaced it'} (--replace-uncommitted). The difference:`);
      for (const l of diff) out(`    ${l}`);
      continue;
    }
    if (have !== null) {
      if (untracked(rel) && !ownFile(rel)) replaceable.push(rel);
      out(`${rel}: exists and differs from what init would write; left unchanged. The difference:`);
      const diff = lineDiff(have, text).filter((l) => !l.startsWith('  '));
      for (const l of diff) out(`    ${l}`);
      // Its full text too, so a program can write it elsewhere, such as a caller whose lane's
      // file name another file holds (#451).
      rep.files.push({ path: rel, status: 'differs', content: text, diff });
      continue;
    }
    if (!dry) deps.writeFile(join(root, rel), text);
    wrote = true;
    change('file', rel, `${verb} ${rel}`);
    rep.files.push({ path: rel, status: 'new', content: text, diff: [] });
    out(`${dry ? 'would write' : 'wrote'} ${rel}:`);
    for (const l of text.replace(/\n$/, '').split('\n')) out(`    + ${l}`);
  }
  // THE FILES AN ANSWER TURNED OFF (#1607 point 11). One exactly as init writes it is init's, and
  // goes; so does one never committed with --replace-uncommitted, the person's word that nobody
  // edited it (#1551). Any other is the project's, never removed on a guess (#1586): a step.
  // The removals are `removedFiles`', the one test the summary counts by too (#1638), so the
  // *Files* line can't say a number this loop doesn't remove.
  const removing = removedFiles({ a, req, read, files, replaces });
  for (const off of removing) {
    const have = /** @type {string} */ (read(off.path));
    if (!dry) deps.removeFile(join(root, off.path));
    wrote = true;
    const why = off.ours(have) ? 'exactly as init writes it' : 'never committed (--replace-uncommitted)';
    change('file', off.path, `${dry ? 'Would remove' : 'Removed'} ${off.path}, ${why}, which ${off.answer} turns off`);
    const diff = have.replace(/\n$/, '').split('\n').map((l) => `- ${l}`);
    rep.files.push({ path: off.path, status: 'removed', content: null, diff });
    out(`${off.path}: ${why}, and ${off.answer} turns it off: ${dry ? 'would remove it' : 'removed it'}.`);
  }
  // Every other turned-off file the checkout has, and init doesn't plan, is the project's: a step.
  const removed = new Set(removing.map((x) => x.path));
  for (const off of turnedOffFiles({ a, req })) {
    if (removed.has(off.path) || read(off.path) === null || files.has(off.path)) continue;
    const message = `${off.path} is the project's, differing from what init writes, and ${off.answer} turns it off, so init left it: committed, it still says what the earlier answer did.`;
    const text = untracked(off.path)
      ? `Delete it, or keep it and give the answer that writes it. It was never committed: if an earlier kanon init wrote it and nobody has edited it, kanon init --replace-uncommitted removes it.`
      : `Delete it, or keep it and give the answer that writes it.`;
    step({ id: 'file.stale', category: 'file', subject: off.path, prose: `${message} ${text}`, message, text, commands: [`${untracked(off.path) ? 'rm' : 'git rm'} ${off.path}`] });
  }
  if (replaceable.length) {
    note(`Never committed, and differ from what init writes: ${replaceable.join(', ')}. If an earlier kanon init wrote them and nobody has edited them since, run kanon init again with --replace-uncommitted, which replaces them; init can't tell whether they were edited, so the flag is your word that they weren't.`);
  }
  // Each holder nothing accepts (#631): doctor's own finding, which doctor blocks on. One the person
  // accepted is accepted once the record holds init's text; a record the project already has is
  // the project's, so the finding stays, its bullet carrying their reason, for them to add.
  const record = rep.files.find((f) => f.path === ADOPTION_RECORD)?.status;
  const recorded = record === 'new' || record === 'same';
  rep.inspection.idTokenHolders = holders.map((h) => {
    const g = given(h);
    return h.status === 'unaccepted' && g && recorded ? { ...h, status: 'accepted', reason: g.reason } : h;
  });
  for (const h of /** @type {typeof holders} */ (rep.inspection.idTokenHolders).filter((x) => x.status === 'unaccepted')) {
    const u = unacceptedHolder(h, s.defaultBranch, given(h)?.reason);
    step({ id: 'id-token.unaccepted', category: 'id-token', subject: u.subject, prose: `${u.message} ${u.fix.text}`, message: u.message, text: u.fix.text, commands: u.fix.commands });
  }
  // THE DEPLOY LANE (plan 0010 D6). A record the project already has is the project's, so a list
  // that differs from the one it declares is a step: the bullets to write, beside the caller init
  // wrote from the answer, so the two land in one pull request and the gate's check 3 holds.
  const listed = (/** @type {string[]} */ l) => l.join(', ') || 'none';
  const pathTaken = a.deployEnvironments.length > 0 && deployPathTaken(read, req);
  if (pathTaken) {
    const message = `${DEPLOY_CALLER_PATH} is a deploy workflow of your own, which calls no Kanon deploy lane, so init wrote nothing for the deploy lane: no caller, no hook and no ${DEPLOY_HEADING} section. The deploy environments ${listed(a.deployEnvironments)} are not installed.`;
    const text = `Move your workflow to another file name with git mv, and update any reference deploy bullet that names it, then run kanon init again with the same flags: it writes the caller at ${DEPLOY_CALLER_PATH}, the file name its reference deploy names. Or keep your workflow, and answer none.`;
    step({ id: 'deploy.caller-taken', category: 'deploy', subject: DEPLOY_CALLER_PATH, prose: `${message} ${text}`, message, text, commands: [] });
  }
  if (!pathTaken && (record === 'kept' || record === 'rewritten') && listed(declaredEnvironments) !== listed(a.deployEnvironments)) {
    const message = `${DEPLOY_RECORD} is the project's, and its ${DEPLOY_HEADING} section declares ${declaredEnvironments.length ? `the deploy environments ${listed(declaredEnvironments)}` : 'no deploy environment'}, not ${listed(a.deployEnvironments)}.`;
    const text = a.deployEnvironments.length
      ? `Write these bullets in the ${DEPLOY_HEADING} section of ${DEPLOY_RECORD} (after ## Data, where the record has no such section), in place of any environment list and reference deploy bullets it has, keeping its CI wait and fallback bullets.`
      : `Remove the environment list from the ${DEPLOY_HEADING} section of ${DEPLOY_RECORD}, and with it the reference deploy bullets that name ${DEPLOY_CALLER_PATH.split('/').pop()}; then delete ${DEPLOY_CALLER_PATH} and the deploy hooks, unless you keep them for later.`;
    step({ id: 'deploy.declare', category: 'deploy', subject: DEPLOY_RECORD, prose: `${message} ${text}`, message, text, commands: a.deployEnvironments.length ? deployBullets(a.deployEnvironments) : [] });
  }
  // THE OVERSEER (#1315). A record the project has that doesn't say `installed`, and that init
  // couldn't give the bullet (it says `not installed`, or the bullet wouldn't parse there), is the
  // person's to change: lane-check fails on the Overseer's caller until it does. That holds for a
  // record init rewrote with other bullets, such as an install choice's waiver, as well as one it
  // kept: what counts is the record as init leaves it.
  if ((record === 'kept' || record === 'rewritten') && a.lanes.includes(OVERSEER_LANE)) {
    /** @type {string | null} */
    let declared = null;
    let why = '';
    try {
      declared = parseOverseerInstall(rep.files.find((f) => f.path === ADOPTION_RECORD)?.content ?? read(ADOPTION_RECORD) ?? '');
    } catch (e) {
      why = /** @type {Error} */ (e).message;
    }
    if (declared !== 'installed') {
      const message = declared === 'not installed'
        ? `${ADOPTION_RECORD} is the project's, and says the Overseer is \`not installed\`, but init writes the Overseer's caller, so lane-check fails until the record says \`installed\` (K-LAYOUT-10).`
        : `${ADOPTION_RECORD} is the project's, and doesn't say the Overseer is installed, and init couldn't add the bullet${why ? `: ${why}` : ` without rewriting the record (it has ${CHOICES_HEADING} more than once)`}. init writes the Overseer's caller, so lane-check fails until the record says \`installed\`.`;
      const text = `Write this bullet under ${CHOICES_HEADING} in ${ADOPTION_RECORD}, in place of any ${OVERSEER_LABEL}: bullet it has; or, to keep the Overseer out, delete ${OVERSEER_CALLER}.`;
      step({ id: 'overseer.declare', category: 'overseer', subject: ADOPTION_RECORD, prose: `${message} ${text}`, message, text, commands: [OVERSEER_BULLET] });
    }
  }
  // A hook still as init's stub fails the lane by name: filling it is the person's.
  const stubs = deployHookPaths(req).filter((p) => files.has(p) && ['new', 'same'].includes(rep.files.find((f) => f.path === p)?.status ?? ''));
  if (a.deployEnvironments.length && stubs.length) {
    const message = `${stubs.join(', ')} ${stubs.length > 1 ? 'are' : 'is'} the stub init wrote, which fails the deploy lane by name until filled.`;
    const text = 'Replace each stub\'s step with your own build, deploy command and smoke check, keeping the inputs it declares (docs/lanes.md, "The deploy lane"), before the first release the lane deploys.';
    step({ id: 'deploy.hooks', category: 'deploy', subject: stubs.join(', '), prose: `${message} ${text}`, message, text, commands: [], lines: [] });
  }
  // A project-setup hook still as init's stub installs nothing (#1607 point 12): a chosen lane that
  // calls it then runs the agent, and its gates, in a tree with no toolchain. Filling it is the person's.
  // A CI job that calls it, the `Gates` job init writes into a new ci.yml among them, counts too.
  const ciWorkflows = new Map(workflows);
  const ciText = files.get('.github/workflows/ci.yml');
  if (ciText !== undefined) ciWorkflows.set('.github/workflows/ci.yml', /** @type {Record<string, any>} */ (parseYaml(ciText)));
  const hookCallers = [...a.lanes.filter((l) => req.lanes[l]?.setupHook), ...setupHookJobs(ciWorkflows)];
  if (hookCallers.length && isStubHook(read(req.hook.path) ?? files.get(req.hook.path) ?? null, parseYaml)) {
    const message = `${req.hook.path} is the stub init wrote, which installs nothing, and ${hookCallers.join(', ')} call${hookCallers.length > 1 ? '' : 's'} it to install your project before they run your code.`;
    const text = 'Replace its step with the steps that install your toolchain and dependencies, keeping the inputs it declares (docs/lanes.md, "The project-setup hook"), before the first run of those lanes.';
    step({ id: 'hook.stub', category: 'hook', subject: req.hook.path, prose: `${message} ${text}`, message, text, commands: [], lines: [] });
  }
  // A caller of the deploy lane with no list is no lane: init writes none, and leaves this one.
  if (!a.deployEnvironments.length && callsDeployLane(read(DEPLOY_CALLER_PATH), req)) {
    note(`${DEPLOY_CALLER_PATH} calls the deploy lane, and no deploy environment is declared, so init left it alone: delete it, or declare the environments with --deploy-environments.`);
  }
  // A caller still mapping DIGEST_WEBHOOK at another release (plan 0011 decision 17): init leaves
  // it, as it leaves any caller that differs, and says what the upgrade does with it.
  for (const p of legacyCallers.filter((x) => rep.files.find((f) => f.path === x)?.status !== 'rewritten')) {
    note(`${p} maps DIGEST_WEBHOOK, which no lane takes from the release that posts through a notify hook (plan 0011 decision 17): GitHub refuses the call there, so the lane wouldn't start. Moving its pin, the upgrade skill rewrites its secrets: in the same edit, mapping the lane's chat secret instead. Posts resume only once a hook exists at ${hookPathOf(req)} and the kind secrets are stored.`);
  }
  const dep = read('.github/dependabot.yml');
  if (dep && !/yedeya-labs\/kanon\*/.test(dep)) {
    step({
      id: 'dependabot.kanon-entry',
      category: 'dependabot',
      subject: '.github/dependabot.yml',
      prose: 'Add the entry that proposes Kanon upgrades (K-ADOPT-11) under `updates:` in .github/dependabot.yml:',
      message: '.github/dependabot.yml has no entry that proposes Kanon upgrades (K-ADOPT-11).',
      text: 'Add these lines under `updates:` in .github/dependabot.yml.',
      commands: [...DEPENDABOT_ENTRY],
    });
  }
  const settings = read(SETTINGS_PATH);
  const declared = readPluginDeclaration(settings);
  // A marketplace entry without `"autoUpdate": true` is reported too (kanon#1578): init never
  // edits a settings file the project has, so the key is the person's to add. The file Claude
  // Code's install wrote, never committed, is init's to rewrite (kanon#1607), so it is no finding.
  const autoUpdate = declaresAutoUpdate(settings) === true;
  if (a.plugin && settings !== null && !files.has(SETTINGS_PATH) && !(declared.status === 'declared' && declared.ref === release && declared.enabled && autoUpdate)) {
    const lines = JSON.stringify(pluginSettings(release), null, 2).split('\n').slice(1, -1);
    step({
      id: 'plugin.declare',
      category: 'plugin',
      subject: SETTINGS_PATH,
      prose: `${SETTINGS_PATH} is the project's, so init leaves it alone. To declare the kanon plugin at ${release}, merge these keys into it, or set the kanon marketplace's ref to ${release}, with "${AUTO_UPDATE}": true beside its source, where it is declared already:`,
      message: declared.status === 'declared'
        ? `${SETTINGS_PATH} declares the kanon plugin's marketplace "${declared.name}" ${[...(declared.ref === release ? [`at ${release}`] : [`${declared.ref ? `at ${declared.ref}` : 'with no ref'}, not at ${release}`]), ...(declared.enabled ? [] : [`and doesn't enable kanon@${declared.name}`]), ...(autoUpdate ? [] : [`and doesn't set "${AUTO_UPDATE}": true on it, so each person moves their plugin by hand`])].join(', ')}.`
        : `${SETTINGS_PATH} exists, and doesn't declare the kanon plugin${declared.status === 'unreadable' ? ` (${declared.reason})` : ''}.`,
      text: `Merge these keys into ${SETTINGS_PATH}, keeping its own, or set the kanon marketplace's ref there to ${release}, set "${AUTO_UPDATE}": true beside its source, and enable its plugin.`,
      commands: lines,
    });
  }

  // The telemetry store's side (#428; plan 0008 §8, step J5): nothing. The collector's caller is
  // the whole registration: its first default-branch run registers the repository, and `kanon
  // doctor` reads that run afterwards (`telemetry.not-run`, `telemetry.unpublished`, `telemetry.refused`).

  // 4. Labels, milestones, the merge setting and the ruleset.
  out('');
  out('== Labels and milestones ==');
  const taxonomy = /** @type {Array<{ name: string, color: string, description: string }>} */ (
    JSON.parse(readFileSync(new URL('../rulebook/labels.json', import.meta.url), 'utf8')).labels
  ).filter((l) => !/<[a-z]+>$/.test(l.name));
  const missingLabels = taxonomy.filter((l) => !s.labels.has(l.name));
  /** @type {string[]} */
  const labelSteps = [];
  /** @type {string[]} the failed creates' stderr */
  const labelAnswers = [];
  for (const l of missingLabels) {
    const cmd = ['label', 'create', l.name, '--color', l.color, '--description', l.description, '-R', repo];
    if (dry) {
      change('label', l.name, `Would create the label ${l.name}`);
      continue;
    }
    const r = await deps.gh(cmd);
    if (r.status === 0) change('label', l.name, `Created the label ${l.name}`);
    else {
      labelSteps.push(`gh ${cmd.map((c) => (/^[\w:./-]+$/.test(c) ? c : JSON.stringify(c))).join(' ')}`);
      labelAnswers.push(r.stderr);
    }
  }
  out(missingLabels.length ? `${dry ? 'Would create' : 'Created'} ${missingLabels.length - labelSteps.length} of the ${missingLabels.length} missing taxonomy label(s).` : `All ${taxonomy.length} taxonomy labels exist.`);
  if (labelSteps.length) {
    step({
      id: 'label.create',
      category: 'label',
      subject: repo,
      prose: `Create the labels ${failureCause(labelAnswers) === 'transient' || (failureCause(labelAnswers) === 'other' && s.tokenCovers !== false) ? 'init' : 'the token'} could not (${needs('Issues: write', labelAnswers)}):`,
      message: `${labelSteps.length} of the taxonomy's labels are missing, and ${couldNot(labelAnswers)} create them (${needs('Issues: write', labelAnswers)}).`,
      text: `Create them with ${tokenWith('Issues: write', labelAnswers)}.`,
      commands: labelSteps,
    });
  }
  const extra = GITHUB_DEFAULT_LABELS.filter((n) => s.labels.has(n) && !taxonomy.some((l) => l.name === n));
  if (extra.length) {
    if (a.deleteDefaults && !dry) {
      for (const n of extra) {
        const r = await deps.gh(['label', 'delete', n, '--yes', '-R', repo]);
        if (r.status === 0) change('label-deleted', n, `Deleted GitHub's default label ${n}`);
        else {
          const cmd = `gh label delete ${JSON.stringify(n)} --yes -R ${repo}`;
          step({ id: 'label.delete-default', category: 'label', subject: n, prose: `Delete GitHub's default label "${n}" (K-WORK-12): ${cmd}`, message: `GitHub's default label "${n}" is outside Kanon's taxonomy, and ${couldNot([r.stderr])} delete it (${needs('Issues: write', [r.stderr])}).`, text: `Delete it with ${tokenWith('Issues: write', [r.stderr])} (K-WORK-12).`, commands: [cmd], lines: [] });
        }
      }
    } else if (a.deleteDefaults) for (const n of extra) change('label-deleted', n, `Would delete GitHub's default label ${n}`);
    else note(`Kept GitHub's default labels outside the taxonomy, as asked: ${extra.join(', ')}.`);
  }
  const missingBuckets = BUCKETS.filter((b) => !s.milestones.has(b));
  if (!missingBuckets.length) out('Both bucket milestones exist.');
  else if (dry) for (const b of missingBuckets) change('milestone', b, `Would create the milestone ${b}`);
  else {
    // What kanon milestones said, to tell GitHub limiting the rate from the token (kanon#1607).
    /** @type {string[]} */
    const said = [];
    const code = await deps.milestones(['--repo', repo], { out, err: (l) => (said.push(l), err(l)) });
    if (code === 0) for (const b of missingBuckets) change('milestone', b, `Created the milestone ${b}`);
    else {
      const cmd = `kanon milestones --repo ${repo}`;
      // Why, from its own lines (kanon#1623): a rate limit; a refusal of the token, which alone names
      // Issues: write; or anything else, such as a bucket with a due date or a 422, quoted as it said it.
      const lines = said.filter((l) => l.startsWith('kanon milestones: ')).map((l) => l.slice('kanon milestones: '.length));
      const refusal = lines.find((l) => /\bHTTP 40[34]\b|Resource not accessible|Must have admin rights/i.test(l) && !transient(l));
      const cause = said.some((l) => l.includes(MILESTONES_RATE_LINE)) ? 'transient' : refusal !== undefined || !lines.length ? 'permission' : 'other';
      const why = cause === 'transient' ? ` (${TRANSIENT_WHY})` : cause === 'other' ? ` (kanon milestones said: ${lines[0]})` : ` (${needs('Issues: write', refusal ? [refusal] : [])})`;
      const text = cause === 'other' ? 'Fix what kanon milestones said, then run it again.' : `Run kanon milestones with ${tokenWith('Issues: write', cause === 'transient' ? ['HTTP 429'] : [])}.`;
      step({ id: 'milestone.buckets', category: 'milestone', subject: repo, prose: `Create the bucket milestones (K-WORK-4): ${cmd}`, message: `The bucket milestones ${missingBuckets.join(' and ')} are missing (K-WORK-4), and kanon milestones did not create them${why}.`, text, commands: [cmd], lines: [] });
    }
  }

  out('');
  out('== Merging ==');
  const merging = s.settings;
  const settingDiff = merging ? Object.entries(MERGE_SETTINGS).filter(([k, v]) => merging[k] !== v) : [];
  const patch = ['api', '-X', 'PATCH', `repos/${repo}`, ...settingDiff.flatMap(([k, v]) => [typeof v === 'boolean' ? '-F' : '-f', `${k}=${v}`])];
  const settingList = settingDiff.map(([k, v]) => `${k}=${v}`).join(', ');
  if (!merging) note(`Merge settings not known: GitHub leaves them out for a token without Administration: read, so init neither checked nor changed them. Squash should be the only merge method, with the PR's title and body as the commit's (K-SHIP-3).`);
  else if (!settingDiff.length) out('Squash merge only, with the PR\'s title and body: already set (K-SHIP-3).');
  else if (dry) change('merge-settings', repo, `Would set ${settingList} (K-SHIP-3)`);
  else {
    const r = s.admin ? await deps.gh(patch) : null;
    if (r?.status === 0) change('merge-settings', repo, `Set ${settingList} (K-SHIP-3)`);
    else {
      step({
        id: 'merge.settings',
        category: 'merge',
        subject: repo,
        prose: `Make squash the only merge method, with the PR's title and body as the commit's (K-SHIP-3); ${needs('Administration: write', r ? [r.stderr] : [])}:`,
        message: `The repository's merge settings differ from K-SHIP-3's (${settingList}), and ${couldNot(r ? [r.stderr] : [])} change them.`,
        text: `Make squash the only merge method, with the PR's title and body as the commit's, with ${tokenWith('Administration: write', r ? [r.stderr] : [])}.`,
        commands: [`gh ${patch.join(' ')}`],
        url: `https://github.com/${repo}/settings`,
      });
    }
  }

  // THE REQUIRED CHECK (#444, L5's G3 and G14). A ruleset requires "Lane check" only once a job on
  // the default branch reports it on every pull request, read from GitHub as doctor reads it
  // (cli/check-reporters.mjs): a job only this branch adds reports nothing on any other pull
  // request, and each would wait on the rule until this one merges. Until then the rule is a step
  // for after the merge. To a ruleset init didn't create, it adds this rule alone (the Owner's
  // decision on #444), and only with a token that can administer the repository.
  const checkGap = requiredCheckGap(LANE_CHECK);
  const wantsCheck = s.rulesets !== 'no' && s.hasCommits && rulesetGaps(s.covering).includes(checkGap);
  const onDefault = wantsCheck ? await branchWorkflows(deps, repo, s.defaultBranch) : null;
  // Through a merge queue, the job must report the check on the queue's merge_group run too (#459).
  const queued = mergesThroughQueue(s);
  const every = queued ? 'every pull request and every queued merge' : 'every pull request';
  const reported = onDefault !== null && onDefault.error === null && checkReporters(onDefault.workflows, LANE_CHECK, s.defaultBranch, queued).length > 0;
  const rulesPage = `https://github.com/${repo}/settings/rules`;
  /** The rule as a step for after the merge. */
  const checkStep = () => {
    /** @type {Map<string, Record<string, any>>} */
    const planned = new Map();
    for (const [rel, text] of files) {
      if (!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(rel)) continue;
      try {
        const doc = parseYaml(text);
        if (isMap(doc)) planned.set(rel, doc);
      } catch {
        // init's own files parse.
      }
    }
    // The checkout's own file wins over what init would write: init leaves a file that differs.
    const merged = new Map([...planned, ...workflows]);
    const adds = checkReporters(merged, LANE_CHECK, s.defaultBranch, queued);
    // Otherwise a job with no filter lacks only the queue's event (#459): init never edits a
    // workflow of the project's, so adding the trigger is the pull request's.
    const unqueued = [...new Set(checkJobs(merged, LANE_CHECK, s.defaultBranch, queued).filter((j) => !j.filters.length).map((j) => j.job.split('#')[0]))];
    const by = adds.length
      ? `the pull request that adds ${adds.join(', ')}`
      : unqueued.length
        ? `a pull request that adds merge_group, the event the merge queue runs its checks on, to the triggers of ${unqueued.join(', ')},`
        : `a pull request that adds a job named "${LANE_CHECK}", as actions/lane-check's README shows,`;
    const unread = onDefault?.error ? `init could not read the workflows on ${s.defaultBranch} (${onDefault.error}), so it can't tell whether a job there reports the status check "${LANE_CHECK}"` : `No job of a workflow on ${s.defaultBranch} reports the status check "${LANE_CHECK}" on ${every} yet`;
    step({
      id: 'ruleset.require-check',
      category: 'ruleset',
      subject: LANE_CHECK,
      prose: `After ${by} merges to ${s.defaultBranch}, require the status check "${LANE_CHECK}" (K-ADOPT-1 step 8): run kanon init again with a token that can administer the repository, which adds only that rule, or add it in the repository's Settings, Rules, Rulesets. Not before: until then nothing on ${s.defaultBranch} reports it, and every other pull request would wait on it.`,
      message: `${unread}, so the ruleset doesn't require it: a required check that nothing reports blocks every other pull request (K-ADOPT-1 step 8).`,
      text: `After ${by} merges to ${s.defaultBranch}, run kanon init again with a token that can administer the repository, which adds only that rule, or add it on the ruleset's page. Never before: every other pull request would wait on the check.`,
      commands: [],
      url: rulesPage,
    });
  };
  /**
   * Adds the required check to one of the existing rulesets, its other rules unchanged: one this
   * repository owns (an organisation's is the organisation's to change), preferring one that
   * requires checks already, then init's own. Says whether it did, or in a dry run would.
   */
  const addCheck = async () => {
    const own = s.covering.filter((c) => (c.source_type ?? 'Repository') === 'Repository');
    const rank = (/** @type {any} */ c) => ((c.rules ?? []).some((/** @type {any} */ r) => r.type === 'required_status_checks') ? 0 : c.name === RULESET_NAME ? 1 : 2);
    const target = [...own].sort((x, y) => rank(x) - rank(y))[0];
    if (!target || !s.admin) return false;
    const message = `the required status check "${LANE_CHECK}" to the ruleset "${target.name}" on ${s.defaultBranch}, which a job there reports`;
    if (dry) {
      change('ruleset', s.defaultBranch, `Would add ${message}`);
      return true;
    }
    // Each rule as the API takes it back: its type and parameters, nothing GitHub added on reading.
    /** @type {Array<{ type: string, parameters?: any }>} */
    const rules = (target.rules ?? []).map((/** @type {any} */ r) => ({ type: r.type, parameters: r.parameters }));
    const checks = rules.find((r) => r.type === 'required_status_checks');
    if (checks) checks.parameters = { ...checks.parameters, required_status_checks: [...(checks.parameters?.required_status_checks ?? []), { context: LANE_CHECK }] };
    else rules.push(CHECK_RULE);
    const r = await deps.gh(['api', '-X', 'PUT', `repos/${repo}/rulesets/${target.id}`, '--input', '-'], JSON.stringify({ rules }));
    if (r.status === 0) {
      change('ruleset', s.defaultBranch, `Added ${message}`);
      return true;
    }
    note(`Could not add the required status check "${LANE_CHECK}" to the ruleset "${target.name}" (${why(r)}).`);
    return false;
  };

  const body = rulesetBody(s.mergeQueue === 'yes', reported);
  const requiring = reported ? `, requiring "${LANE_CHECK}"` : '';
  const rulesetCmd = [`gh api -X POST repos/${repo}/rulesets --input - <<'JSON'`, JSON.stringify(body), 'JSON'];
  if (s.inactive.length && s.rulesets !== 'no') {
    note(`Not counted: the branch ruleset(s) ${s.inactive.map((c) => `"${c.name}" (${c.enforcement})`).join(', ')}, which enforce nothing.`);
  }
  const unreadable = s.rulesets === 'no' ? [] : s.unreadable;
  const unread = unreadable.map((u) => `"${u.name}" (${u.why})`).join(', ');
  if (unreadable.length && s.covering.length) {
    note(`Not checked: the ruleset(s) ${unread} on ${s.defaultBranch}, which could not be read; init checked the rules of ${s.covering.map((c) => c.name).join(', ')} alone.`);
  }
  if (s.rulesets === 'no') {
    out('');
    note(`THE PLATFORM DOES NOT ENFORCE REVIEW ON ${repo}. A private repository on this plan has no rulesets, so it never leaves bootstrap: every lane runs, and the Merger merges only what the Reviewer approved, but a person can merge past the Reviewer and nothing on GitHub refuses it (K-ADOPT-3, K-ADOPT-6). Making the repository public, or a plan with rulesets, changes that. The adoption record says so.`);
  } else if (s.covering.length) {
    const all = rulesetGaps(s.covering);
    let gaps = all.filter((g) => g !== checkGap);
    if (all.includes(checkGap)) {
      if (!reported) checkStep();
      else if (!(await addCheck())) gaps = all;
    }
    if (!all.length) out(`The default branch's ruleset has every rule of K-ADOPT-1 step 8.`);
    if (gaps.length) {
      const names = s.covering.map((c) => c.name).join(', ');
      step({
        id: 'ruleset.gaps',
        category: 'ruleset',
        subject: names,
        prose: `The ruleset on ${s.defaultBranch} (${names}) lacks some of K-ADOPT-1 step 8. In the repository's Settings, Rules, Rulesets:`,
        lines: gaps.map((x) => `  - ${x}`),
        message: `The ruleset on ${s.defaultBranch} (${names}) lacks some of K-ADOPT-1 step 8: ${gaps.join('; ')}.`,
        text: `Add what it lacks in the repository's Settings, Rules, Rulesets. To a ruleset it didn't create, init adds only the required status check, once a job on ${s.defaultBranch} reports it, and with a token that can administer the repository.`,
        commands: [],
        url: rulesPage,
      });
    }
  } else if (unreadable.length) {
    // A ruleset that may protect the default branch, unread (#1262): a second one is never
    // created beside it.
    const prose = `Init created no ruleset on ${s.defaultBranch}: the ruleset(s) ${unread} could not be read, and may already cover it. Check them, with a token that can read them or on their pages, then run kanon init again.`;
    step({
      id: 'ruleset.unreadable',
      category: 'ruleset',
      subject: s.defaultBranch,
      prose,
      message: `The ruleset(s) ${unread} on ${s.defaultBranch} could not be read, so init can't tell whether ${s.defaultBranch} is protected, and created no ruleset beside them (K-ADOPT-1 step 8).`,
      text: prose,
      commands: [],
      url: rulesetUrl(repo, unreadable[0]),
    });
  } else if (!s.hasCommits) {
    const prose = `Push the first commit straight to ${s.defaultBranch} (K-ADOPT-4), then run kanon init again: it creates the ruleset, which then requires a pull request.`;
    step({ id: 'ruleset.first-commit', category: 'ruleset', subject: s.defaultBranch, prose, message: `${s.defaultBranch} has no commit yet, so init created no ruleset (K-ADOPT-4).`, text: prose, commands: [] });
  } else {
    if (dry) change('ruleset', s.defaultBranch, `Would create the ruleset "${RULESET_NAME}" on ${s.defaultBranch}${requiring}`);
    else {
      const r = s.admin ? await deps.gh(['api', '-X', 'POST', `repos/${repo}/rulesets`, '--input', '-'], JSON.stringify(body)) : null;
      if (r?.status === 0) change('ruleset', s.defaultBranch, `Created the ruleset "${RULESET_NAME}" on ${s.defaultBranch}${requiring}${s.mergeQueue === 'yes' ? ', with the merge queue' : ''}`);
      else {
        step({
          id: 'ruleset.create',
          category: 'ruleset',
          subject: s.defaultBranch,
          prose: `Create the default branch's ruleset (K-ADOPT-1 step 8); ${needs('Administration: write', r ? [r.stderr] : [])}:`,
          message: `${s.defaultBranch} has no ruleset, and ${couldNot(r ? [r.stderr] : [])} create one (K-ADOPT-1 step 8).`,
          text: `Create it with ${tokenWith('Administration: write', r ? [r.stderr] : [])}; the command reads the ruleset from the lines after it.`,
          commands: rulesetCmd,
        });
      }
    }
    if (!reported) checkStep();
  }
  if (s.rulesets !== 'no' && s.mergeQueue === 'unknown') note('Merge queue not known: the token can\'t read the organisation\'s plan. Without one, "require branches to be up to date" stays off (K-MERGE-7).');
  else if (s.rulesets !== 'no' && s.mergeQueue !== 'yes') note('No merge queue on this plan: "require branches to be up to date" stays off (K-MERGE-7).');

  // 5. The Apps. Under `--json`, `kanon apps` prints its prose on standard error too.
  out('');
  out('== Apps ==');
  const identities = appIdentities(a, req);
  /** @type {string[]} */
  let missing = [];
  try {
    missing = identities.filter((i) => registerRolesOf(i, req).some((r) => !rows.has(r)));
  } catch (e) {
    failed(/** @type {Error} */ (e).message);
    failures++;
  }
  // The Apps the owner already has, which the person chose to reuse (#363): each is the
  // `kanon apps --reuse` step, with its slug, and the rest are created as before.
  const owned = ownerApps ?? [];
  const reusing = a.reuseApps ? missing.filter((i) => owned.some((f) => f.app === i)) : [];
  const toCreate = missing.filter((i) => !reusing.includes(i));
  const first = (/** @type {string} */ i) => /** @type {{ slug: string, appId: number | null, from: string }} */ (owned.find((f) => f.app === i));
  rep.apps = { identities, missing, reuse: reusing.map((i) => ({ app: i, slug: first(i).slug, appId: first(i).appId })), command: null, outcome: failures ? 'failed' : 'none', exitCode: null };
  const appsRep = rep.apps;
  // Said whenever an App the chosen lanes need was found nowhere and the installations weren't
  // listed, so a partial find from another register doesn't hide it (#652).
  const unfound = missing.filter((i) => !owned.some((f) => f.app === i));
  if (unlisted && unfound.length) {
    const partly = owned.length ? ` Another of its repositories' App registers names ${[...new Set(owned.map((f) => f.app))].join(' and ')}, but none names ${unfound.join(' or ')}, which ${s.owner} may have all the same.` : '';
    note(`Not looked for: ${unlisted}${partly}`);
  }
  // ONE `kanon apps --reuse` for every App to reuse (kanon#1607): the Apps the owner has that the
  // register lacks, and the Apps the register lists whose secrets the repository lacks. It names
  // each App's ID where an installation or a register records it; without one, `kanon apps` takes
  // it from the register, GitHub or the person. It opens each App's page for a new key and waits
  // for it in the download folder, so the person types no ID or path.
  /** @type {Array<{ app: string, slug: string | null, appId: number | null, why: string }>} */
  const rejoin = [];
  for (const i of reusing) {
    const all = owned.filter((f) => f.app === i);
    const { slug, appId, from } = first(i);
    const name = req.identities.apps[i]?.name ?? i;
    const also = all.length > 1 ? ` (it also has ${all.slice(1).map((f) => (f.appId ? `${f.slug} (App ID ${f.appId})` : f.slug)).join(', ')} with the same permissions: give the one ${repoName} should share)` : '';
    const where = from.startsWith('register:') ? ` (${from.slice('register:'.length)}'s App register names it)` : '';
    rejoin.push({ app: i, slug, appId, why: `${s.owner} already has the ${name} App ${slug}, which the chosen lanes run as, and the register lacks it${where}${also}.` });
  }
  if (s.secrets) {
    for (const i of identities) {
      const lacks = appSecrets(i).filter((n) => !s.secrets?.has(n));
      if (!lacks.length || missing.includes(i)) continue;
      const roles = registerRolesOf(i, req);
      const known = roles.map((r) => rows.get(r)).find(Boolean) ?? null;
      const ids = known ? registerAppIds(read(REGISTER_PATH), known) : new Map();
      const appId = roles.map((r) => ids.get(r)).find((x) => x !== undefined) ?? null;
      rejoin.push({ app: i, slug: known, appId, why: `The register lists the ${i} App, but the repository lacks ${lacks.join(' and ')}.` });
    }
  }
  if (rejoin.length) {
    const list = rejoin.map((x) => `${x.app}:${x.slug ?? `<the ${x.app} App's slug>`}${x.appId ? `@${x.appId}` : ''}`).join(',');
    const pageOf = (/** @type {string} */ slug) => (s.kind === 'User' ? `https://github.com/settings/apps/${slug}` : `https://github.com/organizations/${s.owner}/settings/apps/${slug}`);
    const firstSlug = rejoin.find((x) => x.slug)?.slug;
    const todo = `Add ${repoName} to ${rejoin.length > 1 ? 'each App\'s installation' : 'the App\'s installation'}, then run kanon apps --reuse once: it opens each App's page in turn, for you to ${NEW_KEY}, waits for the key in your Downloads folder, checks and stores it, deletes the file and writes the register rows`;
    const whys = rejoin.map((x) => x.why).join(' ');
    step({
      id: 'app.reuse',
      category: 'app',
      subject: rejoin.map((x) => x.app).join(', '),
      prose: `${whys} ${todo}. Commit the register rows it writes:`,
      message: whys,
      text: `${whys} ${todo}; commit those rows. With --no-open it prints the pages instead.`,
      commands: [`kanon apps --owner ${s.owner} --repo ${repoName} --reuse ${list}`],
      url: firstSlug ? pageOf(firstSlug) : null,
    });
  }
  if (!identities.length) out('The chosen lanes run as no App.');
  else if (!missing.length) {
    if (!failures) appsRep.outcome = 'registered';
    out(`The App register lists every App the lanes run as: ${identities.join(', ')}.`);
  } else if (!toCreate.length) {
    if (!failures) appsRep.outcome = 'reuse';
    out(`The owner already has every App the register lacks (${reusing.join(', ')}): reuse ${reusing.length > 1 ? 'them' : 'it'} with the kanon apps --reuse step below.`);
  } else {
    /** @type {string[]} */
    let flag;
    try {
      flag = appsArgs(toCreate, req);
    } catch (e) {
      failed(/** @type {Error} */ (e).message);
      appsRep.outcome = 'failed';
      return 1;
    }
    const argvApps = ['--owner', s.owner, '--repo', repoName, ...flag, '--dir', root];
    const cmd = `kanon apps ${argvApps.join(' ')}`;
    appsRep.command = cmd;
    // One App per owner (plan 0005 §3.2): when the owner's installations can't be listed, an App
    // it already has for another repository looks missing here (#363), even with another
    // register naming some (plan 0007 G4), so the step says to reuse such an App rather than
    // create a second one.
    const reuseInstead = unlisted === null ? '' : ` If ${s.owner} already has ${toCreate.length > 1 ? 'these Apps' : 'this App'} for another repository, don't create ${toCreate.length > 1 ? 'them' : 'it'} again: add ${repoName} to ${toCreate.length > 1 ? 'each' : 'its'} installation, and run kanon apps --owner ${s.owner} --repo ${repoName} --reuse <app>:<slug>[,<app>:<slug>] instead, which opens each App's page for a new key and waits for it (docs/apps.md, "A repository added later").`;
    const createStep = () =>
      step({
        id: 'app.create',
        category: 'app',
        subject: toCreate.join(', '),
        prose: `Create the Apps the lanes run as, from this checkout, and commit the register rows it writes.${reuseInstead}`,
        message: `The App register lacks ${toCreate.join(' and ')}, which the chosen lanes run as.`,
        text: `Run kanon apps from this checkout: it opens your browser for each App. Then commit the register rows it writes.${reuseInstead}`,
        commands: [cmd],
      });
    if (dry) {
      out(`Would run: ${cmd}`);
      change('apps', toCreate.join(', '), `Would run: ${cmd}`);
      appsRep.outcome = 'would-run';
    } else if (!opts.apps || !(opts.given.createApps || /^y/i.test(opts.yes ? 'y' : await deps.ask(`Create the Apps for ${toCreate.join(', ')} now? It opens your browser for each. (y/n)`, 'y')))) {
      createStep();
      appsRep.outcome = 'left-to-you';
    } else {
      out(`Running: ${cmd}`);
      const code = await deps.apps(argvApps, { out, err });
      appsRep.exitCode = code;
      if (code === 0) {
        change('apps', toCreate.join(', '), `Created the App(s) for ${toCreate.join(', ')} with kanon apps`);
        appsRep.outcome = 'ran';
      } else {
        failures++;
        appsRep.outcome = 'failed';
        rep.failures.push(`kanon apps did not finish (exit ${code}).`);
        step({
          id: 'app.failed',
          category: 'app',
          subject: toCreate.join(', '),
          blocking: true,
          prose: `kanon apps did not finish (exit ${code}); fix what it said, then run it again:`,
          message: `kanon apps did not finish (exit ${code}), so ${toCreate.join(' and ')} may not exist yet.`,
          text: 'Fix what kanon apps said, then run it again.',
          commands: [cmd],
        });
      }
    }
  }
  if (s.secrets) {
    // An App the register lists whose secrets the repository lacks is in the one `kanon apps
    // --reuse` step above (kanon#1607).
    const others = mappedSecrets(a, req).filter((n) => !/_APP_(ID|PRIVATE_KEY)$/.test(n) && !s.secrets?.has(n));
    const secretsUrl = `https://github.com/${repo}/settings/secrets/actions`;
    if (others.includes('CLAUDE_CODE_OAUTH_TOKEN')) {
      const prose = `Store the token of the Claude subscription the agents run on, made with \`claude setup-token\` (docs/lanes.md), ${OWN_TERMINAL}:`;
      step({ id: 'secret.claude-code-oauth-token', category: 'secret', subject: 'CLAUDE_CODE_OAUTH_TOKEN', prose, message: 'The repository lacks CLAUDE_CODE_OAUTH_TOKEN, which the chosen lanes map.', text: prose.replace(/:$/, '.'), commands: [`gh secret set CLAUDE_CODE_OAUTH_TOKEN -R ${repo}   ${OWN_TERMINAL_NOTE}`], url: secretsUrl });
    }
    if (others.includes('ANTHROPIC_API_KEY')) {
      // Plan 0009 §9, step R5's split: the key is made in the Console, in a workspace for CI alone
      // with its own spend limit, and stored as the token is, in the person's own terminal.
      const prose = `Create an Anthropic API key in the Claude Console, in a workspace for CI alone with its own spend limit (${CLAUDE_CONSOLE_KEYS}), and store it ${OWN_TERMINAL}:`;
      step({ id: 'secret.anthropic-api-key', category: 'secret', subject: 'ANTHROPIC_API_KEY', prose, message: 'The repository lacks ANTHROPIC_API_KEY, which the chosen lanes map.', text: prose.replace(/:$/, '.'), commands: [`gh secret set ANTHROPIC_API_KEY -R ${repo}   ${OWN_TERMINAL_NOTE}`], url: CLAUDE_CONSOLE_KEYS });
    }
    // ONE SECRET PER MESSAGE KIND (plan 0011 §10.2): a step for each kind the chosen lanes post
    // through the hook the chat answer writes, worded for that hook. Slack's webhook URL holds a
    // secret Slack revokes when it finds it leaked, so it never goes on a command line.
    const kinds = chatKinds(a, req, a.deployEnvironments.length > 0 && !deployPathTaken(read, req));
    const both = kinds.length > 1 ? ' The same value may go in each kind\'s secret, to post every kind to one place.' : '';
    // The deploy lane's kind secret is optional, so it isn't among the lanes' mapped secrets.
    for (const k of kinds.filter((x) => !s.secrets?.has(x.secret))) {
      const what = KIND_WORDS[k.kind] ?? k.kind;
      const prose =
        a.chat === 'slack' ? `Create a Slack incoming webhook for the channel the ${what} posts to, on Slack's page, then store its URL as ${k.secret}, ${OWN_TERMINAL}.${both}`
        : a.chat === 'webhook' ? `Store the https URL your receiver takes the ${what} at, as JSON from Kanon's generic webhook hook, as ${k.secret}, ${OWN_TERMINAL}.${both}`
        : `Store as ${k.secret} whatever your own hook at ${hookPathOf(req)} needs to post the ${what}, ${OWN_TERMINAL}.${both}`;
      step({
        id: CHAT_STEPS.find((x) => x.kind === k.kind)?.id ?? `secret.chat-${k.kind}`,
        category: 'secret',
        subject: k.secret,
        prose,
        message: `The repository lacks ${k.secret}, the ${what}'s chat secret, which ${k.caller} maps: until it holds it, the ${what} is not posted.`,
        text: prose,
        commands: [`gh secret set ${k.secret} -R ${repo}   ${OWN_TERMINAL_NOTE}`],
        url: a.chat === 'slack' ? SLACK_WEBHOOKS_PAGE : a.chat === 'webhook' ? `https://github.com/yedeya-labs/kanon/blob/${release}/docs/notifications.md#kanons-generic-webhook-hook` : secretsUrl,
      });
    }
    // The QA store's coordinates (kanon#433): secrets, which the runner masks in the store jobs'
    // logs. Asked for only where the store hook exists: without one the lanes run without memory,
    // and their callers map the two empty. A variable of the same name, v0.33.0's way, which the
    // lanes no longer read (kanon#479), is copied. They aren't secret, so the line carries each with
    // `--body`, which works at the Claude Code prompt with `!` too (#625).
    const storeLacks = (req.qaStore?.secrets ?? []).filter((n) => others.includes(n));
    if (storeLacks.length && req.qaStore && read(req.qaStore.hook) !== null) {
      const vars = await ghJson(deps, ['variable', 'list', '-R', repo, '--json', 'name']);
      const asVariable = new Set(vars.ok ? vars.json.map((/** @type {any} */ v) => String(v.name)) : []);
      const output = (/** @type {string} */ n) => (n === 'QA_STORE_ROLE_ARN' ? 'RoleArn' : 'BucketName');
      step({
        id: 'secret.qa-store',
        category: 'secret',
        subject: storeLacks.join(', '),
        prose: `${req.qaStore.hook} exists, so store the QA store's coordinates as secrets, never as variables: the lanes hand the hook no variables (kanon#479), and a variable is never masked in a log (docs/qa-store.md):`,
        message: `The repository has a QA store hook, and lacks ${storeLacks.join(' and ')}, which the store-coupled lanes map.`,
        text: `Store the stack's ${storeLacks.map(output).join(' and ')} ${storeLacks.length > 1 ? 'outputs' : 'output'} as ${storeLacks.join(' and ')}${storeLacks.some((n) => asVariable.has(n)) ? ', copying each from the variable of the same name, which you then delete once a store job has run green' : ''}${storeLacks.some((n) => !asVariable.has(n)) ? `, putting the output in for its \`<…>\` on the line: it isn't secret, and with \`--body\` the line works at the Claude Code prompt with \`!\` too` : ''}.`,
        commands: storeLacks.flatMap((n) => (asVariable.has(n)
          ? [`gh variable get ${n} -R ${repo} | gh secret set ${n} -R ${repo}`]
          : [`gh secret set ${n} -R ${repo} --body '<${output(n)}>'`])),
        url: secretsUrl,
      });
    }
  } else {
    // The store's secrets only where the store hook exists, as secret.qa-store asks (#480).
    const all = mappedSecrets(a, req)
      .filter((n) => !req.qaStore?.secrets.includes(n) || read(req.qaStore.hook) !== null);
    step({
      id: 'secret.unreadable',
      category: 'secret',
      subject: repo,
      prose: `The token can't list ${repo}'s secret names, so init can't say which are missing. Each chosen lane maps: ${all.join(', ')}.`,
      message: `The token can't list ${repo}'s secret names, so init can't say which are missing.`,
      text: `Check that the repository has each secret the chosen lanes map: ${all.join(', ')}.`,
      commands: [],
      url: `https://github.com/${repo}/settings/secrets/actions`,
    });
  }

  // 6. The summary.
  out('');
  out('== Summary ==');
  if (!changed.length) out(dry ? 'A run would change nothing: everything init sets up is already right.' : 'Nothing changed: everything init sets up is already right.');
  else for (const c of changed) out(`- ${c}`);
  if (manual.length) {
    out('');
    out('Left to you, because the token or the plan can\'t do it:');
    manual.forEach((m, i) => {
      out(`${i + 1}. ${m[0]}`);
      for (const l of m.slice(1)) out(`   ${l}`);
    });
  }
  if (wrote) {
    out('');
    note('init commits nothing: review the files, then commit them on a branch and open a pull request.');
  }
  return failures ? 1 : 0;
};
