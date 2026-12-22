#!/usr/bin/env node
// @ts-nocheck -- moved from the reference adopter's pipeline library, which doesn't type-check its scripts (plan 0001 §3; ADR 0009)
// RA-965 — the Merger. Decide whether one PR may be merged without a human.
//
// THE DECISION IS A PURE FUNCTION, so it is testable without GitHub and its
// escalation paths can be enumerated. `mergeVerdict` never calls an API; the thin
// caller below gathers the world and hands it over. Same discipline as
// `lead-reconcile.mjs`'s `phaseOf`, and for the same reason: every defect worth
// catching this week was in a decision, not in a fetch.
//
// ── IT MERGES THROUGH THE FRONT DOOR ────────────────────────────────────────
// the Merger is NOT a ruleset bypass actor. `main`'s ruleset still enforces all eight
// required checks and one approving review; the reviewer App has `Contents: write`
// so the Reviewer's approval satisfies that (§1.3, Option B, confirmed 2026-08-27).
//
// The cost of the alternative, recorded so nobody re-litigates it: a bypass actor
// bypasses the ENTIRE ruleset, checks included. Under that design this file would
// be the only thing standing between a red build and `main`. Here it is the second
// line, and the ruleset is the first.
//
// ── FOUR OUTCOMES, NOT TWO ──────────────────────────────────────────────────
//
//   merge     the green zone, on evidence from the CURRENT head
//   wait      checks still running — not a refusal, it will re-fire
//   recover   the PIPELINE can fix this itself, no human needed
//   escalate  a human decides
//   release   lift a `needs:human` the Merger applied that no longer means anything (RA-2097,
//             RA-2238) — never a merge; the next sweep evaluates the PR from scratch
//
// `recover` is the backstop for a hole that was closed UPSTREAM in the same change
// (RA-378): the Reviewer used to review alongside CI, and when a required check was still
// pending he posted a COMMENT verdict carrying an approve in its prose. Nothing
// converted it. Three of seven measured PRs — RA-1080, RA-1087, RA-1098 — ended there and
// were merged by hand, so a Merger reading review EVENTS would have stalled on
// roughly half of all PRs, permanently and silently.
//
// `agent-review.yml` now fires on CI's COMPLETION, so a COMMENT verdict should no
// longer be reachable. `recover` stays anyway, because that trigger change runs only
// from the default branch and therefore could not be exercised before it merged. A
// backstop for an untestable change is worth its near-dead code; if it never fires,
// that is the evidence the upstream fix works.
//
// ── EVERY ANSWER IS A REASON, NEVER A BOOLEAN ───────────────────────────────
// A refusal that does not say why is indistinguishable from a crash, and the
// pipeline's dominant failure this week was exactly that: three detectors calling a
// deadlocked project healthy while a PR sat for 19 hours. So the verdict carries
// the rule that fired, and the caller writes it onto the PR.

/**
 * Paths that must never be merged without a human are not written here (kanon#54). The
 * pipeline's own paths are Kanon's (`PIPELINE_ESCALATIONS`: `.github/**`, the `docs/qa/*.md`
 * playbooks, and the agent instructions and configuration, `AGENTS.md`, `CLAUDE.md` and
 * `.claude/`), and the project's pipeline code and high-risk paths are the
 * adopter's, declared in `docs/qa/escalation-paths.md` (`K-LAYOUT-8`). `main` reads that file
 * from the default branch (`K-MERGE-17`) and hands `escalatingPaths` of it to `mergeVerdict`,
 * so a pull request can't add or remove an escalation path for itself. An adopter whose
 * adoption record, on that branch, declares its production promotion human-gated has its
 * high-risk paths merge in the green zone, except those it marks `always` and those that are
 * judging inputs, and nothing else (`K-MERGE-4`, kanon#158, kanon#344).
 *
 * `docs/qa/specs/**` is deliberately never an escalation path: those specs are the project's
 * DELIVERABLE, and escalating them made the Merger decline every PR the project he exists for
 * produces (measured on RA-1057). A spec change is reviewed by the Reviewer against the brief.
 * What a spec edit can't do in the green zone is PROMOTE an invariant to `[confirmed]`
 * (`K-SPEC-9`): that escalates as `spec-promotion`, below.
 */
export { PIPELINE_ESCALATIONS } from './lib/escalation-paths.mjs';

/**
 * The two workflows the Merger must not wait on, because they are him and the review
 * that woke him. Named by `workflowName`; see the note at the check inspection. They are
 * the adopter's caller names, so they live with the other protocol strings, old spellings
 * included (#53, `lib/protocol-spellings.mjs`).
 */
export { SELF_CHECKS, REVIEW_EVENT_CHECKS, ESCALATION_HEADER, HANDBACK } from './lib/protocol-spellings.mjs';

/**
 * The JOBS of other workflows that start on the same `pull_request_review` event the Merger
 * does (RA-1177), so they are necessarily still running at the instant he reads the
 * rollup. Counting them made `checks-pending` the verdict on EVERY approval — observed
 * on PR RA-979: "wait (checks-pending): filter, revise, filter still running", everything
 * green and CLEAN a minute later — so the merge-on-approval path could never merge and
 * every merge fell through to the sweep, which only wakes when something ELSE lands on
 * main. Each is a decision about whether to act, never evidence about the merge:
 *
 *   - `Implement (Implementer) — revise` / `revise / filter` decides whether a changes-request
 *     needs answering. Since RA-2709 the lane is Kanon's reusable workflow, which this repo's
 *     `revise` job calls, so GitHub names its jobs `revise / <job>`. Its agent job
 *     (`revise / revise / run / run`, through the spine, with its `revise / revise / mint` before it
 *     since kanon#274) is NOT excluded: it runs the Implementer and
 *     pushes, and when it is genuinely running the Merger must wait for it.
 *   - `Merge Reconcile (Reviewer)` / `reconcile / filter` checks whether the PR is already
 *     MERGED, and skips every open one; its `reconcile` job never runs on an open PR. Since
 *     plan 0001 step 3 the lane is Kanon's reusable workflow, which the reference adopter's
 *     `reconcile` job calls, so GitHub names its jobs `reconcile / <job>`.
 *
 * `Lead (Lead) — revise` needs no entry: the only root job of its Kanon lane (`filter`,
 * reported as `revise / filter`) is gated at job level on `review.state ==
 * 'changes_requested'`, and every other job needs it — so on an approval the whole run is
 * SKIPPED at once (measured on a called workflow whose jobs all skip: the run concludes
 * `skipped`, Kanon run 37006558783).
 *
 * Keyed on workflow AND job, for the reason `checkPartition` gives: three workflows
 * define a `filter` job. `tests/unit/merge-gate-review-racers.test.ts` derives the rule
 * from the workflow files (through the Kanon lane a job calls, read from the checkout of the
 * pinned tag) — every root job of a review-triggered workflow must be either
 * listed here or gated on the review state — so a new racer, or a new real guard on the
 * review event, is a red test rather than a silent always-wait or a silent skip.
 *
 * Excluding them cannot merge over a commit one of them pushes: `apply` merges with
 * `--match-head-commit`, so a head that moved after the read refuses the merge.
 */
const isReviewEventRacer = (c) =>
  REVIEW_EVENT_CHECKS.some((r) => r.workflow === c.workflowName && r.job === c.name);

/**
 * The merger App's slug — the login GitHub derives from its NAME ("Example
 * Merger" gives `example-merger`). Exported so `agent-merge.yml` can compare it against the slug the
 * minted token actually authenticates as and FAIL on a mismatch, the way
 * `dispatch-sweep.mjs` does with `sweepLogin()`.
 *
 * Worth a machine check because the failure is silent: the workflow's `if:` guard
 * stops the Merger from processing his own comments and merges, and a slug that does
 * not match simply never matches — no error, just an agent answering its own
 * events. Four live Apps were named differently from the names
 * docs/qa/agent-identities.md once suggested, so drift is the normal case rather
 * than the unlucky one — which is why the register now records slugs and this is
 * read from its `Merger` row (RA-2701).
 */
export const MERGER_LOGIN = /** @type {string} */ (appLoginAtLoad('Merger')); // the register's `Merger` row (RA-2701)

// THE LOGINS ARE READ AT LOAD, BUT A REGISTER THAT CAN'T GIVE ONE DOESN'T STOP THE LOAD (kanon#1396):
// none, a partial one or a malformed one (`appLoginAtLoad`). The status core loads this file for
// `mergeVerdict` with every `kanon` command and on the hosted server, and passes the logins it read
// from the default branch. Every read below goes through these, which throw the register's own
// error when the constant is unset, so a lane with no usable register still stops before it
// compares a login, and its CLI entry asserts all three first (the end of this file). The exports
// are typed as the string they are wherever the register lists the role; they are
// `undefined` only where the register can't give them, and nothing in this file reads them there.
const mergerLogin = () => MERGER_LOGIN ?? appLogin('Merger');
const implementerLogin = () => IMPLEMENTER_LOGIN ?? appLogin('Implementer');
const reviewerLogin = () => REVIEWER_LOGIN ?? appLogin('Reviewer');

/**
 * Labels that always mean a human decides.
 *
 * `needs:human` is on this list because the Merger APPLIES it, and the hourly sweep
 * re-evaluates every open PR from scratch. The marker suppresses the repeat COMMENT,
 * never the verdict — so any escalation whose condition is transient (a flaked Issues
 * probe, a re-run flaky check, a momentary non-CLEAN merge state) used to clear itself
 * and merge an hour later, still wearing the label that said not to. It also gives the
 * label the meaning its NAME promises: a person can apply it by hand to stop a merge.
 *
 * WHICH TRANSIENTS STILL APPLY IT, AND WHICH NO LONGER CAN (RA-1773, RA-1319, RA-2256). A
 * condition GitHub is still settling is a `wait`, not an escalation, so it never reaches
 * the label: `UNKNOWN` mergeability, `UNSTABLE` while any check is running or within
 * `UNSTABLE_SETTLE_MS` of the last one settling, an unreadable Actions run listing, and a
 * conflict the rebase lane has not tried yet. A flaked Issues probe, a re-run check that
 * failed, `BLOCKED`/`BEHIND`, and an `UNSTABLE` that outlives the window still escalate.
 *
 * AND THE LABEL CAN EXPIRE, but only the Merger's own (RA-2097, RA-2238). When the last `labeled`
 * event is his App and every escalation he posted is in `LAPSES_WITH_HEAD` and about a
 * commit that is no longer the head — or the PR conflicts and the lane has not tried —
 * he lifts it (`release`) and the next sweep re-runs every gate. A label a PERSON applied
 * is never lifted; to hold a PR the Merger already labeled, remove and re-apply it by hand,
 * which makes you its last applier.
 */
export const ESCALATE_LABELS = ['sev:critical', 'qa:needs-info', 'blocked', 'needs:human'];

/**
 * The labels that mark a PR as the implementer's pipeline work — BOTH of the Implementer's
 * modes, not one of them.
 *
 * `agent-implement.yml` labels a feature PR `agent:implement`; the triage-fix
 * playbook labels a bug-fix PR `agent:triage` (docs/qa/triage-fix-playbook.md). They
 * are the same agent, held to the same gate: the Reviewer reviews both, and the red-test
 * verification job from RA-938/RA-940 is scoped to the two labels together. Nothing
 * about a triage PR carries less evidence than an implement one.
 *
 * Testing `agent:implement` alone made the Merger decline the label the triage playbook
 * MANDATES — quietly, because a `skip` posts nothing. Measured on the 2026-08-29
 * 06:43 sweep: 9 of ~20 open PRs (RA-1164, RA-1159, RA-908, RA-891, RA-888, RA-885, RA-829, RA-817,
 * RA-811) skipped on this rule, several approved and CLEAN for days. That is this
 * pipeline's own dominant failure class (RA-945) — a gate that finds nothing looks
 * identical to a gate with nothing to do — reproduced inside the gate meant to
 * close the human merge (RA-1188).
 */
export const IMPLEMENTER_LABELS = ['agent:implement', 'agent:triage'];

/**
 * A PROJECT BRIEF IS NEVER THE GREEN ZONE (plan 0005 §3.3, step L3). Briefs under
 * `docs/projects/` are the Lead's, and once the Lead and the Implementer share the Author App
 * (L4) a Lead agent steered by text it reads could open one marked `implementer`. So whatever
 * the adopter's escalation file says, a pull request touching one escalates through the same
 * `escalating-path` rule as a declared path, and a person merges it.
 * @type {readonly [RegExp, string]}
 */
export const PROJECT_BRIEFS = [/^docs\/projects\//, 'a project brief: the Lead\'s, and never the green zone (plan 0005 §3.3)'];

/** The implementer whose PRs the Merger merges — the same App the rebase lane authors as.
 *  Exported so the parity between the two gates is asserted against one constant each
 *  rather than against a literal re-spelled in a test (RA-2218). */
export const IMPLEMENTER_LOGIN = /** @type {string} */ (appLoginAtLoad('Implementer'));

/** The reviewer whose verdict the gate reads — `mergeVerdict`'s default. It was an inline
 *  literal in that signature; since RA-2701 it is the register's `Reviewer` row. */
export const REVIEWER_LOGIN = /** @type {string} */ (appLoginAtLoad('Reviewer'));

/**
 * Runs on a commit that are WORKFLOW STARTUP FAILURES rather than job failures (RA-2222).
 *
 * WHY THE PR'S CHECK ROLLUP CANNOT SEE THESE. A workflow file GitHub refuses to LOAD
 * never produces a job, so it produces no check run — and `statusCheckRollup` is a list
 * of check runs. The run exists, is `failure`, and is attached to the head SHA, but the
 * PR's rollup is green and `mergeVerdict` merges. Measured on run 35589620617: a caller
 * job carrying `${{ env.ISSUE_NUMBER }}`, which is a context that does not exist where a
 * caller's inputs are evaluated. Ten legitimate runs sat on the same SHA, all green.
 *
 * THE SIGNATURE IS THE `name`. A run GitHub could not load is named for the FILE
 * (`.github/workflows/agent-triage.yml`); every run it could load is named for the
 * workflow's `name:` key, or for its `run-name:` where one is set. `agent-review.yml`
 * sets one since RA-2314, so its runs read `Review (Reviewer) <sha>`, not `Review (Reviewer)`.
 * Neither form is a path, and a path is all this predicate reads. Measured over the last
 * 300 runs of this repo (before RA-2314): zero path-named runs, so this cannot fire on a
 * concurrency-cancelled run or a `workflow_dispatch`. Those carry workflow names. A gate that refuses on something benign is worse than the
 * gap it closes, so the predicate is narrow by construction rather than by filtering.
 *
 * KNOWN GAP, STATED RATHER THAN PAPERED OVER: on a FORKED head the push run lives in the
 * fork, so a query against the base repo returns empty rather than erroring and the
 * failure stays invisible. Every agent PR in this repo is in-repo, so this is theoretical
 * here — but an empty answer meaning "none" and an empty answer meaning "cannot see" are
 * the silent-absence pair this whole file exists to keep apart.
 *
 * THAT PAIR IS KEPT APART FOR A FAILED READ, which is the half that is not theoretical
 * (RA-2256). `readPr` carries `workflowRuns` as `null` when the listing itself failed — a
 * 403, a rate limit, a renamed `--json` field — and `mergeVerdict` WAITS on `null` rather
 * than handing it here, where it would read as "no startup failure" and merge. This
 * function is only ever asked about a list that was actually read.
 */
export const startupFailuresIn = (runs = []) =>
  runs
    .filter((r) => r?.conclusion === 'failure' && /^\.github\/workflows\/[\w.-]+\.ya?ml$/.test(String(r?.name ?? '')))
    .map((r) => String(r.name));

/**
 * Escalation rules whose condition is a property of ONE COMMIT, so a push that replaces
 * that commit answers them afresh (RA-2097).
 *
 * `needs:human` used to be permanent the moment the Merger applied it: the quiet
 * `escalating-label` arm returns before every check, review and merge-state gate, so a
 * PR escalated on `checks-failed` stayed parked after the push that fixed the check —
 * silently, because that arm is quiet, and with a `why` ("nothing has changed") that was
 * false. PR RA-2056 is the measured case: escalated on `9d90a79`'s red E2E, rebased to
 * `745fb7b` with all ten check runs green, and refused every hour after.
 *
 * AN ALLOWLIST, NOT A DENYLIST, so a rule added later stays sticky until someone decides
 * it expires. Deliberately ABSENT:
 *   · `escalating-path` — a property of the DIFF, which survives a rebase. A human owes a
 *     verdict on a pipeline or schema change whatever commit it is on.
 *   · `escalating-label` — a human's `sev:critical` / `blocked` / `qa:needs-info` is a
 *     statement about the work, not about a commit, and is re-read every sweep anyway.
 *
 * `queue-ejected` is here (kanon#1104): the queue removed the head the Merger queued, and a new
 * head is a new question for the queue too.
 */
export const LAPSES_WITH_HEAD = new Set([
  'workflow-startup-failure', 'files-unreadable', 'never-started', 'contradictory-verdicts',
  'checks-cancelled', 'checks-failed', 'undeclared-closes', 'closes-unverifiable', 'merge-state',
  'spec-diff-unreadable', 'queue-ejected',
]);

// The line under the Merger's persona header in every escalation comment it posts (plan 0005
// §3.3), `ESCALATION_HEADER`, is
// exported above from `lib/protocol-spellings.mjs` (#53), so `readPr` can tell an ESCALATION
// marker from a recover or release marker, which share the marker shape, in either spelling.

/**
 * How long an `UNSTABLE` merge state may disagree with a fully-settled rollup before it
 * is believed (RA-1773, RA-1319).
 *
 * `UNSTABLE` is GitHub saying a NON-required check is pending or failing. Twice it was
 * read in the seconds between siblings settling and GitHub catching up — PR RA-1314 went
 * CLEAN 71 seconds after the Merger escalated it, PR RA-1759 sat parked for 9 hours after an
 * evaluation made ~11 minutes after its last check completed — and each became a
 * terminal `needs:human` on a PR with nothing wrong with it. Inside this window it is a
 * `wait`; past it, with nothing running, the disagreement is real and still escalates.
 * Sized above the measured RA-1759 gap, and far below the hourly sweep, so a genuinely
 * failing non-required check escalates on the first sweep after it rather than never.
 */
export const UNSTABLE_SETTLE_MS = 20 * 60 * 1000;

/**
 * The marker rule of the Merger's hand-back of a red, approved head to the Implementer's revise
 * lane (kanon#1100), `HANDBACK`, is exported above from `lib/protocol-spellings.mjs`, because
 * the revise lane's filter reads it by its exact text. It is a `recover`, not an escalation: the
 * comment carries no escalation header, so `holdOn` never reads it as one.
 */

/** The label the hand-back adds, remove-then-add, which starts the revise lane (`K-WORK-12`). */
export const REVISE_LABEL = 'agent:revise';

/**
 * How long after a hand-back the Merger waits before it reads the head's red as the revise
 * lane's answer (kanon#1100). The lane's agent job registers as a running check within a minute
 * or two of the label; inside this window, a sweep that runs before it does waits instead of
 * escalating. Sized like `UNSTABLE_SETTLE_MS`, far below the hourly sweep.
 */
export const HANDBACK_SETTLE_MS = 20 * 60 * 1000;

/**
 * The check rollup, partitioned (RA-1974; exported for RA-1723's red-unreviewed detector).
 *
 * PURE, and the ONLY definition of "which check runs count" — `mergeVerdict` calls it, so a
 * second reader cannot drift from the gate. It applies, in order: the `SELF_CHECKS`
 * exclusion (`relevant`), the supersede rule (`live`), then splits `live` into three
 * DISJOINT sets:
 *
 *   pending    not COMPLETED — never superseded, whatever its siblings concluded (RA-1974)
 *   cancelled  COMPLETED and CANCELLED, with nothing conclusive to excuse it
 *   failed     COMPLETED, not CANCELLED, and not SUCCESS / SKIPPED / NEUTRAL
 *
 * Green means all three are empty AND `relevant` is not — zero checks is not "everything
 * passed" (RA-1147), and that judgement is the caller's.
 *
 * @typedef {{name: string, workflowName?: string, status: string, conclusion: string|null,
 *            startedAt?: string, completedAt?: string, databaseId?: number, runId?: string, jobId?: string}} Check
 * @param {Check[]} checks
 * @returns {{relevant: Check[], live: Check[], pending: Check[], cancelled: Check[], failed: Check[]}}
 */
export function checkPartition(checks) {
  const relevant = (checks ?? []).filter(
    (c) => !SELF_CHECKS.includes(c.workflowName ?? c.name) && !isReviewEventRacer(c));
  // SUPERSEDED IS NOT EVIDENCE, and it must drop out before EVERY partition (RA-1168).
  //
  // The rollup carries every run on the head, so a check dispatched twice — `opened`
  // then `labeled`, routine here — leaves its `cancel-in-progress` casualty in the
  // list forever, next to the run that then passed. PR RA-979 is the worked case:
  // `Red-test verification` passed TWICE on `1c93976` and the Merger still refused.
  //
  // The first version of this fix excluded the superseded run from `cancelled` alone
  // and left it in `failed`, where `'CANCELLED'` is not in the allowed list — so the
  // entry was excused by one rule and picked straight back up by the next. The Merger
  // still refused, still escalated, and now printed `checks-failed` with no
  // remediation at all, which is WORSE than the wrong-but-actionable message it
  // replaced. The issue said "before the pending / cancelled / failed partitions";
  // applying it to one of three changed the rule name and nothing else.
  //
  // KEYED ON WORKFLOW AND NAME, not name alone: job ids are not unique across this
  // repo's workflows — `agent-implement-revise`, `agent-merge-reconcile` and
  // `agent-review` all define a `filter` job, and the exclusions above (`SELF_CHECKS`,
  // plus two of those `filter` jobs since RA-1177) leave the rest in — so a
  // genuinely-cancelled `filter` from one would be excused by a
  // successful `filter` from another. Two dispatches of the SAME workflow share both
  // fields, so supersede still works where it should.
  //
  // SUPERSEDE APPLIES TO ANY CONCLUSION, NOT JUST `CANCELLED` (RA-1892).
  //
  // A check that FAILED and was then re-run to SUCCESS on the SAME head SHA used to
  // refuse forever: a concluded check run stays in `statusCheckRollup` permanently, so
  // `failed` still contained the stale FAILURE while GitHub's own ruleset — which takes
  // the latest run per name — was satisfied. Measured on PR RA-1885 head `28b64ff`, which
  // carried `check` twice: FAILURE at 18:11:46Z and SUCCESS at 18:12:15Z.
  //
  // THE PATH IS ROUTINE, WHICH IS WHY THIS MATTERS. `closing-refs.mjs`'s own
  // remediation and `reviewer-playbook.md` (RA-1351) both say a body-edit finding is
  // fixed by editing the body — which re-fires on `pull_request: edited` with NO new
  // commit. So the prescribed fix for that whole class of finding is exactly what
  // leaves a stale FAILURE beside a SUCCESS on one SHA. On a human PR the Merger skips at
  // `not-the-implementer`; on an Implementer PR he is the merge path and it blocks
  // permanently, with every required check green on GitHub.
  //
  // ── WHY THIS STILL DOES NOT GUESS AN ORDERING ───────────────────────────────
  // The previous comment here refused to order by time because the rollup's timestamp
  // exposure could not be verified from the authoring environment, noting that
  // "guessing an ordering is how this rule got its meaning wrong the first time". That
  // caution is kept, and the reason is unchanged: the Checks API 403s for a personal
  // token, so neither `statusCheckRollup` nor `/commits/{sha}/check-runs` can be read
  // outside CI. GraphQL introspection (which needs no Checks access) confirms `CheckRun`
  // exposes `startedAt`, `completedAt` and a monotonic `databaseId` — but whether gh's
  // own `--json statusCheckRollup` projection carries them through is a separate
  // question, and one that cannot be answered from here.
  //
  // So this DEGRADES rather than assumes. `newest()` returns the discriminator if one
  // is present and `null` if not; when every entry for a key is indistinguishable, the
  // supersede narrows to the old `CANCELLED`-only behaviour, i.e. today's conservative
  // refusal. A missing field therefore costs a false refusal that a no-op push clears —
  // never a merge over a genuinely failing check, which is the direction that must not
  // break. `why` names which path was taken, so the first real run answers the question
  // the authoring environment could not.
  const key = (c) => `${c.workflowName ?? ''}/${c.name}`;
  // Prefer an explicit completion time; fall back to start, then to the monotonic id.
  // `Date.parse` of a valid ISO string and a numeric id are both safe to compare within
  // one key — across keys they are never compared.
  //
  // MEASURED FROM CI, which the authoring environment could not do (RA-1965 review):
  // gh's `--json statusCheckRollup` projection carries `startedAt` and `completedAt`, so
  // the primary path is live. It does NOT carry `databaseId` — so `readPr` always maps
  // that to `undefined` and THE THIRD RUNG IS UNREACHABLE THROUGH THE ONLY CALLER. It is
  // kept as a documented fallback for a direct caller, not because it fires here.
  //
  // `completedAt` IS NOT ALWAYS THE LATER OF THE TWO on real data — a skipped job is
  // stamped from the run's creation rather than the job's finish, so it can precede
  // `startedAt` (observed on this PR's own head: `revise` reported completedAt 04:34:03Z
  // against startedAt 04:34:13Z). Preferring it is still correct for the re-run case
  // this rule exists for; do not "fix" the precedence on the strength of that inversion.
  const stamp = (c) => {
    const t = Date.parse(c.completedAt ?? c.startedAt ?? '');
    if (Number.isFinite(t)) return t;
    return Number.isFinite(c.databaseId) ? c.databaseId : null;
  };
  // ONLY A CONCLUSIVE RESULT MAY SUPERSEDE (RA-1965 review). A `SKIPPED` entry is a
  // dispatch whose job DID NOT RUN, and a `CANCELLED` one is a casualty — neither is
  // evidence about the check, so neither may displace a sibling that actually ran. That
  // is the same "superseded is not evidence" reasoning this rule is built on, pointed
  // the other way.
  //
  // Letting them into `newestFor` was a live hole, not a hypothetical one: `red-test.yml`
  // narrows by LABEL at the job level (`:99-104`), not in its trigger (`:28` includes
  // `labeled`), so every label event dispatches the workflow and registers a SKIPPED
  // check run. The Reviewer applies `agent:reviewer` mid-review — AFTER the real run has
  // concluded — so on the standard agent-PR flow the SKIPPED is always the newest entry
  // for that key. A genuinely failing `Red-test verification` would then drop out of
  // `live` and merge, and it is NOT a required context (`red-test.yml:21-23`), so this
  // partition is the only thing that blocks on it. Measured on RA-1929/RA-1944/RA-1941.
  const CONCLUSIVE = (c) => c.conclusion && !['SKIPPED', 'CANCELLED'].includes(c.conclusion);
  const newestFor = new Map();
  for (const c of relevant) {
    if (!CONCLUSIVE(c)) continue;
    const s = stamp(c);
    if (s === null) continue;
    const k = key(c);
    const prev = newestFor.get(k);
    if (prev === undefined || s > prev) newestFor.set(k, s);
  }
  const concluded = new Set(
    relevant.filter((c) => c.conclusion && c.conclusion !== 'CANCELLED').map(key));
  const live = relevant.filter((c) => {
    // ONLY A CONCLUSIVE RESULT MAY BE SUPERSEDED EITHER (RA-1974) — the other half of the
    // rule above. A run that has not COMPLETED is stamped with its START (it has no
    // completion yet) while its concluded siblings are stamped with their COMPLETION, and
    // those are not comparable: whenever the two overlapped, the in-flight entry's start
    // is the older stamp. So an older run still IN_PROGRESS beside a newer SUCCESS was
    // dropped here, before `pending` below could see it, and the Merger merged with a check
    // running on the head. Measured against the real function: `merge (green-zone)`.
    //
    // Not reachable today only because every PR-triggered workflow happens to set a
    // concurrency group that cancels or queues the older run — eight files, none of which
    // knows this rule depends on it. So an unfinished entry always survives to `pending`.
    // A genuinely stuck run then parks the PR on `checks-pending`, which is the fail-closed
    // direction, and is named in the sweep summary's wait list rather than silent (RA-1290).
    if (c.status !== 'COMPLETED') return true;
    const k = key(c);
    // Ordered path: a strictly older entry for this key is superseded, whatever it
    // concluded. Equal stamps keep both — two runs that completed in the same
    // millisecond are not evidence about each other.
    const s = stamp(c);
    if (s !== null && newestFor.has(k) && s < newestFor.get(k)) return false;
    // Unordered fallback: the pre-RA-1892 rule, unchanged.
    return !(c.conclusion === 'CANCELLED' && concluded.has(k));
  });

  const pending = live.filter((c) => c.status !== 'COMPLETED');
  const done = live.filter((c) => c.status === 'COMPLETED');
  const cancelled = done.filter((c) => c.conclusion === 'CANCELLED');
  const failed = done.filter((c) => c.conclusion !== 'CANCELLED' && !['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(c.conclusion));
  return { relevant, live, pending, cancelled, failed };
}

/**
 * The Merger's verdict for one PR.
 *
 * @param {{
 *   number: number, author: string, state: string, isDraft: boolean,
 *   labels: string[], files: string[], headSha: string,
 *   reviews: {id?: number, state: string, sha: string, author: string,
 *             reviewedSha?: string|null, supersedes?: string[]}[],
 *   checks: {name: string, conclusion: string|null, status: string}[],
 *   mergeStateStatus: string,
 *   mergeable: string,
 *   rebaseAttempted: boolean|null,
 *   closing: {mergeClosesUndeclared: number[], unverifiable: boolean},
 *   workflowRuns: {name: string, conclusion: string|null}[]|null,
 *   hold?: {labeledBy: string, escalations: {rule: string, sha: string}[]}|null,
 *   specDiff?: {promotions: {id: string, file: string, from: string|null}[], unreadable: string[]}|null,
 * }} pr
 * `specDiff` is `specPromotions` of the changed spec files' patches, and is read only when a
 * changed file is a spec (`isSpecFile`). Then anything but that shape is a failed listing,
 * which waits as `spec-diff-unlisted`, and a file it couldn't read escalates as
 * `spec-diff-unreadable`: a promotion nobody could look for is not "none" (kanon#273).
 * `workflowRuns` IS REQUIRED TOO, and `null` is a value, not an omission (RA-2256): it
 * means the Actions listing could not be read, and anything that is not an array is
 * treated the same way — a `wait`, never "no startup failure".
 *
 * `mergeQueue` is `mergeQueueOn`'s answer, read for `apply` and for one gate here: a head the
 * queue already removed after the Merger queued it escalates rather than merging (kanon#1104).
 * Absent or `null`, that gate doesn't apply, as it doesn't on a base without a queue.
 *
 * `handback` is read only when a check failed on the head: `false` when the Merger has not
 * handed this head back to the revise lane, `{ at }` when it has, `null` when its comments
 * couldn't be read (kanon#1100). Absent or `null`, a failed check escalates as `checks-failed`.
 *
 * `hold` is read only when `needs:human` is on the PR: who applied that label last, and
 * which (rule, head) pairs the Merger's own escalation comments name. Absent or `null` means
 * "unknown", and an unknown hold is a human's hold — the label stays sticky (RA-2097).
 * BOTH MERGEABILITY FIELDS ARE REQUIRED, not optional (RA-2184). `conflictState` THROWS
 * `ConflictFieldsUnread` on a `pr` carrying neither, and this function is called from
 * `main`'s sweep loop — so a caller that projects NEITHER ends a tick rather than
 * degrading. One that projects only `mergeStateStatus` does NOT throw: `conflictState`
 * reads it alone, a stale `CLEAN` returns `clear`, and the RA-1708/RA-2175 hole (a
 * conflicting PR reaching `gh pr merge`) is back with no signal at all. `readPr` always
 * projects both via `CONFLICT_JSON`; this typedef is the only place a future caller
 * learns it must too.
 *
 * @param {{escalations: Array<readonly [RegExp, string]>, implementer?: string, reviewer?: string, merger?: string, now?: number, ownRunId?: string|number|null, briefs?: boolean}} who
 * `implementer`, `reviewer` and `merger` are the logins it compares: the register's rows in the
 * working directory by default, as a lane runs it in its checkout of the default branch. The
 * status core passes the ones it read from the default branch over the API, since it may run
 * where there is no register at all (kanon#1396). `merger` decides whose `needs:human` hold
 * this is, and is read only when that label is on the pull request. `now` is injected for the
 * `UNSTABLE` settle window, so the decision stays a function of its arguments. `ownRunId` is injected the same way: the Actions run this decision runs in
 * (`GITHUB_RUN_ID`), whose jobs are never an unsettled check about the PR (kanon#812).
 * `escalations` is REQUIRED: `escalatingPaths` of the escalation file as the default branch
 * has it (kanon#54). There is no default, because a default would be a list
 * of paths the adopter never declared, and a missing list is a caller's bug that must throw
 * rather than merge a PR no path rule was applied to.
 * `briefs` is whether the path rule adds the built-in `PROJECT_BRIEFS` to `escalations`, and
 * is true unless a caller says otherwise. The Merger never does. Only the status core passes
 * `false`, when it asks the verdict again with every escalation path lifted to learn whether
 * a path is all that stops the Merger (`[STAT-7]`); keeping the brief there made a brief the
 * one escalation path that never was (kanon#1855).
 */
export function mergeVerdict(pr, { escalations, implementer = implementerLogin(), reviewer = reviewerLogin(), merger, now = Date.now(), ownRunId = null, briefs = true } = /** @type {any} */ ({})) {
  if (!Array.isArray(escalations) || escalations.length === 0) {
    throw new Error('mergeVerdict needs the escalating paths (`escalatingPaths` of docs/qa/escalation-paths.md), and was given none');
  }
  // `quiet` is on EVERY verdict, not only the ones that set it. A field present on
  // some branches of a union is one every caller has to narrow for, and the one that
  // forgets suppresses nothing — so the default is carried explicitly.
  const stop = (rule, why, quiet = false) => ({ action: 'escalate', rule, why, quiet });
  const wait = (rule, why) => ({ action: 'wait', rule, why, quiet: false });
  const recover = (rule, why) => ({ action: 'recover', rule, why, quiet: false });
  // `not-a-candidate` is silent on purpose: this trigger is repo-wide, so most PRs
  // are simply not the Merger's. Reporting them as escalations would bury the real ones.
  const skip = (rule, why) => ({ action: 'skip', rule, why, quiet: true });
  // LIFT a `needs:human` that Merger himself applied and that no longer means anything
  // (RA-2097, RA-2238). Never merges: `apply` comments and removes the label, and the NEXT
  // sweep evaluates the PR from scratch through every gate below.
  const release = (rule, why) => ({ action: 'release', rule, why, quiet: false });
  const slug = (s) => String(s ?? '').replace(/^app\//, '').replace(/\[bot\]$/, '');

  // ── Is this even a candidate? ─────────────────────────────────────────────
  if (pr.state !== 'OPEN') return skip('not-open', `PR is ${pr.state}`);
  if (pr.isDraft) return skip('draft', 'PR is a draft');

  // The green zone is the implementer's work. Everything else — a human's PR, a
  // brief from the Lead, a dependabot bump — is somebody else's call.
  // BY LOGIN AND BY MARKER (plan 0005 §3.3, step L4): the Implementer shares the Author App
  // with the Lead, the Explorer and the Overseer, so the login says which App and the PR
  // body's role marker which of its roles (`asRole`).
  if (!asRole('Implementer', { login: pr.author, expected: implementer, body: pr.body })) {
    return skip('not-the-implementer', `authored by \`${pr.author}\` without the Implementer's role marker, not ${implementer} as the Implementer`);
  }
  if (!IMPLEMENTER_LABELS.some((l) => pr.labels.includes(l))) {
    return skip('not-implementer-label', `carries no \`${IMPLEMENTER_LABELS.join('` / `')}\` label (has: ${pr.labels.join(', ') || 'none'})`);
  }
  // AND BY THE IMPLEMENTER STATUS ON THE HEAD (plan 0005 §3.3, question 6). The marker and
  // the label are text any Author lane's agent can write, so a steered Lead agent could open
  // a code PR wearing both. The status is set by a fixed step of the Implementer's lanes,
  // after the agent, with a token narrowed to Commit statuses write that no agent's token
  // holds (`K-AGENT-46`), and carried to a new head only along an unbroken chain of the App's
  // own commits: a person's push ends it, and a person merges that PR. The NEWEST status of
  // the context decides, so a later one from another App, or a failure, refuses rather than
  // being outvoted. An unread list waits, as every unread answer in this file does.
  if (!Array.isArray(pr.headStatuses)) {
    return wait('statuses-unreadable', `the commit statuses of the head could not be read, so whether it carries \`${IMPLEMENTER_STATUS}\` is unknown — not merging on an unread answer`);
  }
  const stamped = implementerStatusOn(pr.headStatuses, implementer);
  if (!stamped.ok) {
    return skip('not-the-implementer', `the head \`${String(pr.headSha).slice(0, 7)}\` is not provably the Implementer's: ${stamped.why} (its lanes set it after their agent, and a person's push ends the chain)`);
  }

  // ── Escalations, before any approval is considered ────────────────────────
  // REAL REASONS FIRST, the sticky label last. `needs:human` is one the Merger APPLIES, so
  // once it is on, matching it before anything else made it swallow every other
  // escalation: a later commit that newly touches `drizzle/` was absorbed into the
  // quiet arm and never announced. Checking it LAST means a new reason is still a new
  // announcement, and the label only silences when it is the ONLY thing left to say.
  const sev = pr.labels.filter((l) => ESCALATE_LABELS.includes(l) && l !== 'needs:human');
  if (sev.length) return stop('escalating-label', `carries \`${sev.join('`, `')}\``);

  const touched = pr.files.flatMap((f) => {
    const hit = (briefs ? [...escalations, PROJECT_BRIEFS] : escalations).find(([re]) => re.test(f));
    return hit ? [`\`${f}\` (${hit[1]})`] : [];
  });

  // WHOSE `needs:human` IS THIS? (RA-2097, RA-2238). `[]` means "a person's, or unknown" —
  // the label then stays sticky exactly as before. Only when the LAST `labeled` event
  // was the Merger's own App, and his own escalation comments say what it was about, is
  // there anything to reason from. A hand-applied label has no such comment and a
  // different actor, and is never lifted: it is the one manual brake in the pipeline.
  const head12 = String(pr.headSha).slice(0, 12);
  const mergersHold = () => {
    const h = pr.hold;
    if (!h || slug(h.labeledBy) !== (merger ?? mergerLogin())) return [];
    return Array.isArray(h.escalations) ? h.escalations : [];
  };
  const held = pr.labels.includes('needs:human') ? mergersHold() : [];
  const lapsesWithHead = (e) => LAPSES_WITH_HEAD.has(e.rule);
  const shas = (es) => [...new Set(es.map((e) => `\`${String(e.sha).slice(0, 7)}\``))].join(', ');
  const rules = (es) => [...new Set(es.map((e) => `\`${e.rule}\``))].join(', ');
  // The `merge-state` escalation of a PR the rebase lane has tried, or whose attempt could
  // not be read. One definition, so the review gates' refusal (kanon#1905) and the ruleset
  // arm below say the same thing under the same marker.
  const conflictEscalation = () => stop('merge-state', `${CONFLICT_WHY}. \`agent-rebase.yml\` ${pr.rebaseAttempted === null ? 'may already have attempted this head — its comments could not be read, and an unread answer escalates rather than stalls' : 'has already attempted this head and it still conflicts'}`);

  // ── A CONFLICT THE REBASE LANE HAS NOT TRIED YET COMES FIRST (RA-2218, RA-2238) ──
  // Before every gate that can escalate — the startup-failure, file, path, review,
  // check and closing rules alike — because any of them stamps `needs:human`, and that
  // label is first on `rebase-lane.mjs`'s refusal list. So a conflicting PR escalated
  // for ANY reason was disqualified from the only thing that resolves it. The conflict
  // comes first: the lane's push mints a new head, and every one of those rules is then
  // re-asked on it — re-reviewed by the Reviewer, re-run by CI, and path-escalated again if it
  // touches a path a human decides. `escalating-path` means "a human decides whether
  // this MERGES", never "a human must perform the rebase".
  //
  // IT WAS BELOW THE CHECK GATES, AND THAT FLAPPED THE LABEL (RA-2317 review). With the
  // wait placed only ahead of the path rule, a lift of the Merger's `checks-failed` on THIS
  // head was undone on the very next sweep: the check gate re-escalated before the wait
  // was reached, `apply` re-applied the label, and the sweep after lifted it again —
  // forever, with the lane racing the toggle. Here, the evaluation after a lift is this
  // same `wait`, which `apply` acts on not at all.
  //
  // RA-1147'S ANNOUNCEMENT IS MET BY THE LANE: a `wait` posts nothing, but
  // `rebase-lane.mjs` posts its `attemptComment` before its session, and the wait is
  // named in the sweep summary (RA-1290). Every refusal in the lane's `ineligible()` but
  // one is a gate this function has already returned at (see the RA-2218 parity tests), so
  // a PR waiting here is one the lane accepts. The one is its fork refusal (K-AGENT-48),
  // which no PR that reaches this wait can meet: see the note at the conflict escalation.
  //
  // Only `false` qualifies: tried-and-still-conflicting and unreadable both fall through
  // to the escalations they get today (`never-started` / `merge-state`, below).
  if (pr.rebaseAttempted === false && conflictState(pr) === 'conflicting') {
    // `{ UNKNOWN, CONFLICTING }` is GitHub still computing: wait on THAT, and neither lift
    // nor hand the PR to the lane on a half-computed answer. It settles into DIRTY or
    // stale-CLEAN by the next sweep, and both are answered here.
    if (pr.mergeStateStatus === 'UNKNOWN') {
      return wait('merge-state-unknown', 'GitHub is still computing mergeability');
    }
    if (pr.labels.includes('needs:human')) {
      // Lift the Merger's own label so the lane may act — but only when every escalation it
      // stands for is one a new head re-asks anyway (head-scoped, or the path rule that
      // re-fires on the resolved head). Anything else, or a label a person applied, stays
      // put and falls through to the gates below as before.
      if (held.length && held.every((e) => lapsesWithHead(e) || e.rule === 'escalating-path')) {
        return release('lifted-for-rebase', `this PR conflicts with \`main\`, and \`needs:human\` is the Merger's own escalation (${rules(held)} on ${shas(held)}) — which disqualifies it from \`agent-rebase.yml\`, the lane that resolves conflicts. Lifting it so the lane can act; the resolved head is re-reviewed, re-run and re-evaluated from scratch, and ${touched.length ? 'the path rule will escalate it again there, because a human still decides whether it merges' : 'anything still wrong there escalates again'} (RA-2238)`);
      }
    } else if (checkPartition(pr.checks).relevant.length === 0) {
      // "No CI has run on this head at all" IS the un-startable state `agent-rebase.yml`'s
      // header names as its population — reachable on the first sweep: a PR opened
      // already conflicting, or a revise commit pushed onto a branch that conflicts.
      return wait('never-started-rebasing', `${CONFLICT_WHY}. No CI has run on this head at all — which is the un-startable state \`agent-rebase.yml\` exists for. It owns this one and has not tried this head yet, so not escalating: \`needs:human\` would disqualify it from the lane that fixes it (RA-2218)`);
    } else {
      return wait('merge-state-rebasing', `${CONFLICT_WHY}. \`agent-rebase.yml\` owns this one and has not tried this head yet — not escalating${touched.length ? ` (it also touches ${touched.join(', ')}, which a human decides; the path rule escalates on the resolved head)` : ''}, because \`needs:human\` would disqualify it from the lane that fixes it (RA-2218, RA-2238)`);
    }
  }


  // A WORKFLOW THE HEAD SHA MADE UNLOADABLE (RA-2222). Checked HERE — before any path or
  // review rule and before `merge` is reachable — because it is invisible to everything
  // downstream: a file GitHub refuses to load produces no job, so no check run, so the
  // rollup those rules read is GREEN while the run sits on the SHA marked `failure`.
  //
  // Escalate rather than `wait`: this is deterministic on the commit, so re-firing
  // changes nothing and a human has to edit the file. Naming the file is the point — the
  // one real instance identified itself only by appearing where a workflow NAME belongs.
  //
  // AN UNREAD LIST IS NOT AN EMPTY ONE (RA-2256). This read used to be wrapped in a `catch`
  // that yielded `[]`, which the predicate reads as "none" — so a 403 or a renamed
  // `--json` field silently switched the rule off and the PR merged. `readPr` now carries
  // a failed read as `null`, and this WAITS on it rather than escalating: the likely cause
  // is transient (a rate limit, a flaked token), an escalation would stamp the sticky
  // `needs:human`, and a `wait` is re-asked next sweep. It is not silent — every `wait` is
  // named in the sweep summary (RA-1290), so a listing that never comes back is a PR number
  // against `runs-unreadable` in every run, not an absence.
  if (!Array.isArray(pr.workflowRuns)) {
    return wait('runs-unreadable', 'the Actions run listing for this head could not be read, so whether a workflow file failed to load on it is unknown — not merging on an unread answer (RA-2256)');
  }
  const broken = startupFailuresIn(pr.workflowRuns);
  if (broken.length) {
    return stop(
      'workflow-startup-failure',
      `${broken.length} workflow file(s) on this head cannot be loaded by GitHub, so they run no job and appear in no check: \`${broken.join('`, `')}\``,
    );
  }

  // AN EMPTY FILE LIST DISABLES EVERY PATH RULE, and does it silently — the verdict
  // still reads `green-zone … no escalating path`. A PR always changes at least one
  // file, so empty means the read failed, not that nothing was touched.
  if (!pr.files.length) {
    return stop('files-unreadable', 'the changed-file list came back empty, so the escalating-path rules could not be applied');
  }

  if (touched.length) {
    return stop('escalating-path', `touches ${touched.join(', ')} — a human decides these`);
  }

  // ONLY A HUMAN CONFIRMS AN INVARIANT (`K-SPEC-9`). A spec edit is the project's deliverable
  // and merges in the green zone, but the edit that makes a clause `[confirmed]` (a tag flipped
  // in place, a clause moved with its tag flipped, or a new clause written as `[confirmed]`)
  // is a promotion, and a promotion is the human's. An edit that keeps `[confirmed]` is not.
  if (pr.files.some(isSpecFile)) {
    const spec = pr.specDiff;
    // TWO DIFFERENT UNREADS (kanon#273). A listing that failed is the `runs-unreadable` case
    // above: likely transient, so it WAITS, because an escalation would stamp a `needs:human`
    // nothing lifts while the head stays put. A listing that came back without a changed
    // spec's patch is deterministic on the commit, so that one escalates.
    if (!spec || !Array.isArray(spec.promotions) || !Array.isArray(spec.unreadable)) {
      return wait('spec-diff-unlisted', 'this PR changes a spec, and its patch listing could not be read, so whether it promotes an invariant to `[confirmed]` is unknown — not merging on an unread answer (K-SPEC-9)');
    }
    if (spec.unreadable.length) {
      return stop('spec-diff-unreadable', `this PR changes a spec, and GitHub returned no diff for \`${spec.unreadable.join('`, `')}\`, so whether it promotes an invariant to \`[confirmed]\` is unknown (K-SPEC-9)`);
    }
    if (spec.promotions.length) {
      const list = spec.promotions.map((p) => `\`${p.id}\` in \`${p.file}\` (${p.from ? `was \`[${p.from}]\`` : 'new'})`);
      return stop('spec-promotion', `makes ${list.join(', ')} \`[confirmed]\`. Only a human confirms an invariant (K-SPEC-9)`);
    }
  }

  // Nothing else to say, and the label is on: refuse without repeating myself. A
  // different rule means a different marker means a SECOND comment, saying only that
  // the PR carries the label the Merger just applied — and this surface only works while
  // every message on it means something. `quiet` suppresses the announcement, never
  // the verdict, and a human applying the label by hand gets the same protection.
  if (pr.labels.includes('needs:human')) {
    // ── UNLESS THE COMMIT IT WAS ABOUT IS GONE (RA-2097) ──────────────────────────────
    // Every escalation the Merger made must be head-scoped AND about a commit other than
    // this head. One escalation naming THIS head, or one rule that does not lapse, and
    // the label means what it says. Released rather than merged through: the next sweep
    // re-reads the PR with the label gone and runs every gate, so a condition that still
    // holds on the new head is re-escalated — with a new marker, so it is re-announced.
    if (held.length && held.every((e) => lapsesWithHead(e) && String(e.sha).slice(0, 12) !== head12)) {
      return release('escalation-lapsed', `the Merger escalated ${rules(held)} on ${shas(held)}, and the head is now \`${String(pr.headSha).slice(0, 7)}\` — the commit that escalation was about no longer exists. Lifting \`needs:human\` so the next sweep re-evaluates this head from scratch; a label a person applies is never lifted (RA-2097)`);
    }
    return stop('escalating-label', held.length
      ? `already escalated — \`needs:human\` is on it for ${rules(held)} on ${shas(held)}`
      : 'already escalated — `needs:human` is on it, and it was not the Merger\'s own escalation (or who applied it could not be read), so it stays until a person removes it', true);
  }

  // ── DID ANYTHING EVEN RUN? (RA-1147) ────────────────────────────────────────
  // FIRST, and the position is the fix. This block used to sit with the other check
  // gates, below the review test — and `no-review-on-head` returns before it, so
  // `never-started` was UNREACHABLE for the exact case it was built for: a PR that
  // conflicts at open gets no merge ref, so no CI, so no Reviewer, so no review on head.
  // It exited as a `recover`, which posts "the Merger asked agent-review.yml to re-review
  // this commit" — reading as *the pipeline is handling it* — applied no
  // `needs:human`, and fired once because the marker is keyed on the head SHA.
  //
  // Its tests passed anyway, because the fixture defaults an APPROVED review on head
  // and the cases overrode only `checks` and `mergeStateStatus`. Every assertion about
  // an unstartable PR was made about a PR holding an approval the scenario cannot
  // produce. That is this pipeline's own failure class turned on its own test suite,
  // so the cases below now set `reviews: []` and would fail if this block moved back.
  //
  // Keyed on `relevant`, not `pr.checks`: one SELF_CHECKS entry on the head (the Reviewer's
  // own check run, which exists the instant he starts) would otherwise make the gate
  // miss and drop through to a `wait` that announces nothing.
  const { relevant, pending, cancelled, failed } = checkPartition(pr.checks);
  if (relevant.length === 0) {
    // THE SIXTH READER, CONVERTED (RA-2154). This asked `mergeStateStatus === 'DIRTY'`
    // and requested only that field, so on `{ mergeStateStatus: 'CLEAN', mergeable:
    // 'CONFLICTING' }` — the stale-field case `conflict-state.mjs` deliberately pins as
    // reachable — the five reconciler lanes said "blocked on a rebase" and the Merger read
    // CLEAN and went on to `merge`. RA-2152's stated invariant is one definition of
    // "conflicting" in `scripts/qa/`; it did not hold until this call.
    if (conflictState(pr) === 'conflicting') {
      // THE SAME ARBITRATION AS THE RULESET ARM BELOW, and it belongs here MORE than
      // there (RA-2218). "No CI has run on this head at all" IS the un-startable state,
      // and `agent-rebase.yml`'s own header names it as the population it was built
      // for. Fixing only the lower arm left the lane disqualified from exactly the PRs
      // it exists for, while this PR's docs asserted otherwise — which is worse than
      // not fixing it, because the claim is what a reader checks instead of the code.
      //
      // Reachable on the FIRST sweep, not as an edge case: a PR opened already
      // conflicting, or a revise commit pushed onto a branch that already conflicts —
      // no `pull_request` dispatch, so no checks on the new head.
      //
      // RA-1147'S ANNOUNCEMENT REQUIREMENT IS STILL MET, and by the same argument the
      // lower arm already accepted: a `wait` posts nothing, but `rebase-lane.mjs`
      // posts its `attemptComment` before its session, and `project-digest.mjs` still
      // renders this member as `:rotating_light:`. What RA-1147 forbids is a stall that
      // NOTHING announces; this one is announced by the agent that is acting on it.
      // `rebaseAttempted === false` waited above, ahead of every escalating gate (RA-2238).
      // The shared sentence VERBATIM, then this gate's own fact. Restating it in
      // the Merger's words is how the two drift while still agreeing logically.
      return stop('never-started', `${CONFLICT_WHY}. And no CI has run on this head at all, so no agent downstream can act: no CI means no review, and no review means no revise (RA-1147). \`agent-rebase.yml\` ${pr.rebaseAttempted === null ? 'may already have attempted this head — its comments could not be read, and an unread answer escalates rather than stalls' : 'has already attempted this head and it still conflicts'}`);
    }
    // Not conflicting, just early. Not-yet and never are different, and treating one
    // as the other is what most of this file's history is about.
    return wait('no-checks-yet', pr.checks.length
      ? `only this pipeline's own checks are reporting (${pr.checks.map((c) => c.name).join(', ')}) — CI has not registered yet`
      : 'no check runs have registered on this head yet');
  }

  // ── The evidence ──────────────────────────────────────────────────────────
  //
  // ON THE CURRENT HEAD, not anywhere. An approval for a superseded commit twice
  // reached the merge button this week (RA-964, RA-1057).
  //
  // CORRECTED 2026-08-27: an earlier version of this comment said
  // `dismiss_stale_reviews_on_push` is FALSE and that this check was therefore the
  // ONLY guard. It is TRUE — verified against ruleset 18630463 — so the ruleset does
  // dismiss a stale approval on push and this is the second line, not the first. The
  // check is right either way and is deliberately kept: it is cheap, it is local, and
  // agreeing with the ruleset independently is what makes a disagreement a finding.
  // WHAT THE REVIEW READ, NOT WHAT GITHUB FILED IT UNDER (RA-1680). `commit_id` is the
  // head at SUBMISSION time, and a reviewer run reads its diff minutes earlier — so a
  // push landing inside that window re-attributes the verdict to a commit the run
  // never saw, and this filter is the mechanism that then merges on it. The reviewer
  // job stamps the SHA it checked out into the review body; `reviewedSha` is that
  // stamp. Absent (every review posted before RA-1680, and any from a manual session)
  // it falls back to `commit_id`, which is exactly the pre-RA-1680 behaviour — the stamp
  // can prove the head was read, its absence proves nothing either way.
  // IMPORTED, NOT RE-DERIVED. This file hand-rolled `r.reviewedSha || r.sha` beside an
  // exported `evidenceSha` that had no callers — a second copy of the rule, and one
  // that had already drifted (`||` where the export uses `??`). The argument for
  // extracting `review-run-evidence.mjs` applies verbatim here.
  //
  // A REVIEW RECOVER IS REFUSED ON A CONFLICTING PR (K-MERGE-11, kanon#1905). Every
  // `recover` below re-dispatches the Reviewer, and on a conflicting head that buys a paid
  // review of a commit the conflict fix will replace. Worse, the same head gives the same
  // `recover` every sweep, so a PR the rebase lane already failed at never reached the
  // `merge-state` escalation further down. `rebaseAttempted === false` waited above, so a
  // conflicting PR here is one the lane has tried or whose attempt could not be read: it
  // gets that escalation now. `UNKNOWN` waits first, for the reason the escalation's own
  // note gives. `review-recovery.mjs` asks the same question before its own re-dispatch.
  // Only the recovers are guarded: `changes-requested` and the check gates keep their
  // order, and a PR that is not conflicting is untouched.
  const conflictOverRecover = (verdict) => {
    if (conflictState(pr) !== 'conflicting') return verdict;
    if (pr.mergeStateStatus === 'UNKNOWN') return wait('merge-state-unknown', 'GitHub is still computing mergeability');
    return conflictEscalation();
  };
  const onHead = pr.reviews.filter((r) => evidenceSha(r) === pr.headSha);
  // The Reviewer's reviews: its App's login and, from L4, its role marker (plan 0005 §3.3).
  const byReviewer = (r) => asRole('Reviewer', { login: r.author, expected: reviewer, body: r.body });
  const latestByReviewer = [...onHead].reverse().find(byReviewer);
  if (!latestByReviewer) {
    // NAMED SEPARATELY FROM A MERELY STALE APPROVAL, because the two look identical on
    // the PR and only one of them is a lie. A stale approval is honestly filed against
    // an older commit and any reader can see it; a mis-attributed one is filed against
    // THIS commit and reads as current — which is why it reached a merge gate at all.
    const misattributed = pr.reviews.filter((r) =>
      byReviewer(r) && r.sha === pr.headSha
      && r.reviewedSha && r.reviewedSha !== pr.headSha);
    if (misattributed.length) {
      const read = misattributed.map((r) => `\`${String(r.reviewedSha).slice(0, 7)}\``).join(', ');
      return conflictOverRecover(recover('review-misattributed',
        `GitHub filed ${reviewer}'s review under \`${pr.headSha.slice(0, 7)}\` because that was the head when it was SUBMITTED, but the run read ${read} — the head moved mid-review, so this is not evidence about this commit (RA-1680)`));
    }
    const elsewhere = pr.reviews.some(byReviewer);
    // RECOVERABLE either way: a review that never happened, and one attached to a
    // superseded commit, are both fixed by asking for a review of THIS commit.
    return conflictOverRecover(recover('no-review-on-head', elsewhere
      ? `${reviewer} has reviewed, but not commit \`${pr.headSha.slice(0, 7)}\` — the approval is stale`
      : `${reviewer} has not reviewed this commit`));
  }
  // ── TWO VERDICTS ON ONE COMMIT, AND ORDERING DECIDING WHICH WINS (RA-1334) ──
  //
  // `latestByReviewer` takes the last review. That is RIGHT three times over and
  // WRONG once, and the difference is whether the later verdict was FORMED KNOWING
  // about the earlier one:
  //
  //   · RA-1351's re-review — a finding whose remedy is a PR-BODY edit produces no new
  //     commit, so a human re-labels and the Reviewer re-reviews the same SHA.
  //     `request-changes` -> `approve` there is the pipeline working.
  //   · A run correcting ITSELF, which he does explicitly: "Correcting myself first. I
  //     approved this at 14:57 on what I believed was the head" (PR RA-1652).
  //   · Two runs that never saw each other. MEASURED on PR RA-1708 head `76a6a18`: six
  //     `agent-review` runs dispatched, two surviving the concurrency group because
  //     they had different ACTORS (the Implementer's labels, then the Merger's), and between them
  //     THREE review events — `APPROVED` 11:36:31, `CHANGES_REQUESTED` 11:37:47 and
  //     11:40:25. Had the approval arrived last, this file would have merged over two
  //     unanswered blocking reviews. PR RA-1324 is the same shape a week earlier: an
  //     `APPROVE` three minutes after a `CHANGES_REQUESTED` addressing neither of its
  //     findings, and its sibling recovered only because a human read both bodies.
  //
  // THE TRAILER IS WHAT SEPARATES THEM, on two fields. `supersedes` names the verdicts
  // this run deliberately replaced — a CI re-review of an unchanged commit only happens
  // past the `already reviewed <sha>` skip, so it can honestly claim that. `run` names
  // the run that posted, so a run correcting itself is visible as one author changing
  // its mind rather than two disagreeing. An approval carrying neither is a blind
  // second opinion, and merging on it is merging over findings nobody answered.
  //
  // NOT A DEDUPE. Collapsing identical same-SHA verdicts would have left PR RA-1708
  // fully broken — its three events do not agree, which is the whole danger.
  if (latestByReviewer.state === 'APPROVED') {
    const superseded = new Set((latestByReviewer.supersedes ?? []).map(String));
    const unanswered = onHead.filter((r) =>
      byReviewer(r) && r.state === 'CHANGES_REQUESTED'
      && !superseded.has(String(r.id))
      // SAME RUN, SO IT KNEW. A run that posts a request-changes and then an approval
      // read the earlier one by construction — it wrote it — and no concurrency key can
      // reach that case, so the run id is the only thing that can say so.
      && !(r.runId && latestByReviewer.runId && r.runId === latestByReviewer.runId));
    if (unanswered.length) {
      return stop('contradictory-verdicts',
        `${reviewer} has BOTH an approval and ${unanswered.length} unanswered \`CHANGES_REQUESTED\` on \`${pr.headSha.slice(0, 7)}\` (review ${unanswered.map((r) => `#${r.id}`).join(', ')}), and the approval does not say it supersedes ${unanswered.length > 1 ? 'them' : 'it'} — two runs disagreed and submission order is deciding it. Read both bodies; the findings of the losing one are invisible on every other surface (RA-1334)`);
    }
  }
  if (latestByReviewer.state === 'CHANGES_REQUESTED') {
    // SILENT, not an escalation. Requested changes are the pipeline working: the
    // implementer owns the next move and `agent-implement-revise.yml` fires it
    // (RA-1077). Escalating would put `needs:human` and a comment on every PR the Reviewer
    // sends back — the majority of them — and a surface that cries about normal
    // progress is a surface the developer stops reading, which is the one thing this
    // design cannot afford.
    return skip('changes-requested', `${reviewer} requested changes on this commit — the implementer owns it`);
  }
  if (latestByReviewer.state !== 'APPROVED') {
    // the Merger reads the EVENT, never the prose: a verdict written in English is not a
    // mechanism, and the ruleset cannot read it either. Since RA-965 the Reviewer reviews
    // only after CI settles, so the reason he used to post a COMMENT is gone — which
    // makes this an anomaly rather than the normal case, and a re-dispatch the right
    // response to it.
    return conflictOverRecover(recover('comment-verdict', `${reviewer}'s latest review on this commit is ${latestByReviewer.state}, not APPROVED — a re-review should convert it (RA-378)`));
  }

  // Every check that ran must have passed, and nothing may still be running —
  // EXCEPT the pipeline's own two agents.
  //
  // The Merger wakes on `pull_request_review`, which fires the moment the Reviewer SUBMITS.
  // The Review job then keeps running for its remaining steps, so `Review (Reviewer)`
  // is IN_PROGRESS at exactly the instant the Merger looks. Counting it would make
  // `checks-pending` fire on every single review event, pushing every merge onto the
  // hourly heartbeat while still reporting a healthy-looking "still running" — the
  // silent-degradation shape this pipeline keeps producing. The Merger's own check run
  // is excluded for the same reason: it cannot be a precondition of itself.
  //
  // The jobs that race him on that same event are excluded for the same reason (RA-1177,
  // `REVIEW_EVENT_CHECKS`). Every OTHER agent check — PR checks (which since RA-2597
  // carries the closing-references guard as well as the title taxonomy), Label guard,
  // a revise job that is actually revising — is a real guard on the merge and is
  // waited for.
  // The partition — the SELF_CHECKS exclusion, the supersede rule and the split — lives
  // in `checkPartition` above, so what counts as a check has exactly one definition.

  if (pending.length) return wait('checks-pending', `${pending.map((c) => c.name).join(', ')} still running`);
  // CANCELLED is called out separately from FAILURE because it means something
  // different: a run somebody stopped, or one a `concurrency:` group cancelled that
  // nothing re-ran (a re-run that concluded supersedes it in `checkPartition`), rather
  // than a defect. It is still a refusal —
  // a cancelled REQUIRED check leaves the ruleset unsatisfied — but naming it tells
  // the developer to re-run rather than to go looking for a defect that is not there.
  if (cancelled.length) {
    return stop('checks-cancelled', `${cancelled.map((c) => c.name).join(', ')} was cancelled and nothing re-ran it, so it never reported — re-run that check run (a fresh dispatch creates a new one and leaves this in the rollup)`);
  }
  // A RED HEAD THE REVIEWER APPROVED IS THE IMPLEMENTER'S FIRST (kanon#1100). By here the PR is
  // the Implementer's (login, marker and status chain) and the Reviewer approved this head, so
  // there is no changes-request for the revise lane to answer and nothing else of the pipeline's
  // acts on it. The failed check is the finding: hand the head back to the revise lane ONCE
  // (`HANDBACK`), and escalate only when it is still red after that. `pr.handback` is read only
  // when a check failed: `false` is "not handed back on this head", `{ at }` is when it was, and
  // `null` or absent is "could not be read", which escalates as before rather than risk a second
  // hand-back. A hand-back younger than `HANDBACK_SETTLE_MS` waits, so the sweep that follows it
  // doesn't escalate before the lane's run registers; once it has, its job is a running check
  // and `checks-pending` above waits on it.
  if (failed.length) {
    const named = failed.map((c) => `${c.name} (${c.conclusion})`).join(', ');
    const h = pr.handback;
    if (h === false) {
      return recover(HANDBACK, `${named} failed on \`${String(pr.headSha).slice(0, 7)}\` after ${reviewer} approved it — handing it back to the Implementer's revise lane, once for this head (kanon#1100)`);
    }
    if (h && typeof h.at === 'string' && now - Date.parse(h.at) < HANDBACK_SETTLE_MS) {
      return wait('handed-back', `${named} failed, and the Merger handed this head back to the Implementer's revise lane at ${h.at}; waiting for that run (kanon#1100)`);
    }
    return stop('checks-failed', h && typeof h.at === 'string'
      ? `${named} — the Merger handed this head back to the Implementer's revise lane at ${h.at}, and it is still red (kanon#1100)`
      : `${named} — whether this head was handed back to the Implementer could not be read, so not handing it back again (kanon#1100)`);
  }

  // ── The closing set ───────────────────────────────────────────────────────
  // A PR that closes an issue its body never declared is how RA-918 and RA-897 were
  // closed by a merge that had nothing to do with them (RA-1013, RA-1045). The check
  // exists in CI as a required status; the Merger asks again rather than trusting that
  // it ran, because "the guard could not fail the build" is a defect this repo has
  // shipped twice (RA-1089, RA-1092).
  //
  // The analysis comes from `closing-refs.mjs` — the same module CI runs — rather
  // than a second implementation here. Two implementations of one rule drift, and
  // the drift is invisible until they disagree about a merge.
  //
  // `mergeClosesUndeclared` is the field, not `willCloseButNotDeclared`: merges are
  // SQUASHED, so the commit message is re-parsed as plain text and closes issues the
  // PR link never claimed. That is the arm that caught RA-918/RA-897, where
  // `closingIssuesReferences` read only `[1013]`.
  const undeclared = pr.closing?.mergeClosesUndeclared ?? [];
  if (undeclared.length) {
    return stop('undeclared-closes', `the squash commit closes #${undeclared.join(', #')}, which the body does not declare`);
  }
  // Ambiguous, never assumed benign: an empty closing set means "closes nothing" OR
  // "Issues could not be read", and conflating those is what inverts this check.
  if (pr.closing?.unverifiable) {
    return stop('closes-unverifiable', 'the closing set could not be read, so what this merge closes is unknown');
  }

  // ── The ruleset's own answer ──────────────────────────────────────────────
  // Last, and deliberately not first: if this disagrees with everything above,
  // the disagreement is the finding. `CLEAN` is the only state that merges.
  // `UNKNOWN` is GitHub still COMPUTING mergeability, not a verdict about it. Treating
  // it as a refusal put `needs:human` and a comment on a PR that was merely mid-flight
  // — the "surface that cries about normal progress" this file's own reasoning says the
  // design cannot afford. It is a wait: the sweep asks again, and by then it resolves.
  if (pr.mergeStateStatus === 'UNKNOWN') {
    return wait('merge-state-unknown', 'GitHub is still computing mergeability');
  }
  // ── THE CONVERSE HOLE RA-2154 LEFT OPEN (RA-2175) ─────────────────────────────
  // RA-2164 converted only the `never-started` arm above, on an instruction that was
  // right about not COLLAPSING `!== 'CLEAN'` into `conflictState` and wrong to imply
  // nothing was needed here. `never-started` is reachable only when NO check has run;
  // every path where CI has already run — the commoner one, and RA-1708's measured shape
  // — fell through to the line below, which asks `mergeStateStatus` alone. So on
  // `{ mergeStateStatus: 'CLEAN', mergeable: 'CONFLICTING' }`, the stale-field case
  // `conflict-state.mjs` pins as reachable, the Merger returned `merge`.
  //
  // WHAT THAT COSTS IS NOT ONE PR. `apply` calls `gh pr merge` through `execFileSync`,
  // so a 405 ("Pull Request is not mergeable") THROWS, and until RA-2175 the sweep loop
  // had no `try` — every PR after it went unconsidered on that tick, hourly, until a
  // human resolved the conflict. The loop is now guarded too; both halves are needed,
  // because a guard here does not stop the next unguarded call from ending a sweep.
  //
  // AFTER THE `UNKNOWN` WAIT, DELIBERATELY. `conflictState` resolves the split case
  // `{ mergeStateStatus: 'UNKNOWN', mergeable: 'CONFLICTING' }` to `conflicting`, and
  // placing this first would stamp `needs:human` and a comment on a PR GitHub has not
  // finished computing — exactly what the wait above exists to prevent, on the surface
  // this file insists must stay meaningful. Waiting costs one tick; the answer settles
  // into either `DIRTY` or stale-`CLEAN`, and both are caught below.
  //
  // NOT COLLAPSED INTO THE NEXT LINE, which is a different predicate: `!== 'CLEAN'`
  // also stops on `BLOCKED`, `BEHIND` and `UNSTABLE`, all of which `conflictState`
  // reports as `clear` by design. It keeps the same `merge-state` rule so the marker,
  // the escalation path and everything keyed on the rule name are unchanged.
  if (conflictState(pr) === 'conflicting') {
    // ── WHO OWNS A CONFLICTING PR (RA-2218) ───────────────────────────────────
    // Escalating one used to disable the only thing that fixes it. `apply()` turns
    // every `escalate` into `--add-label needs:human`, and `rebase-lane.mjs`'s
    // `ineligible()` refuses any PR carrying it — first in its ordered list. So
    // the Merger stamping a conflict switched off RA-2150's conflict lane, permanently:
    // `needs:human` is in `ESCALATE_LABELS`, so the quiet `escalating-label` arm
    // returns before every other gate and no later state change re-admits the PR.
    // Both lanes fire on the same `workflow_run: CI/main`, and the Merger's extra hourly
    // cron means he usually got there first.
    //
    // THE ARBITRATION IS DERIVED, AND IT NEEDS ONLY ONE FACT: has the lane tried?
    //   · not yet  → WAIT. `apply` does nothing at all on a `wait`, so the label stays
    //                clean and the lane stays eligible. It is not silence: the lane
    //                posts its own "Resolving this conflict" comment before its
    //                session, so RA-1147's requirement is met by the agent that is acting.
    //   · tried, and it still conflicts → escalate. That is the state a human genuinely
    //                owns, and without it a PR the lane cannot fix would wait forever.
    //   · unreadable → escalate. Fail toward telling a human: a stall nobody is told
    //                about is worse than an escalation that turns out to be early. This
    //                is why `rebaseAttempted` is three-state and not a boolean.
    //
    // NO "WOULD THE LANE TAKE IT?" CHECK, and that is a deletion rather than an
    // omission. One was written and removed as UNREACHABLE: every refusal in
    // `rebase-lane.mjs`'s `ineligible()` — not open, `needs:human`, foreign author,
    // draft, no pipeline label — is also a gate THIS function returns at, earlier.
    // The lane's fork refusal (K-AGENT-48, kanon#1128) is the one with no gate here, and
    // it is unreachable for a PR that gets this far: the author gate admits only the
    // Implementer App, whose installation token pushes to this repository's branches and
    // reaches no fork, so its PRs' heads are this repository's. Its other half, an
    // `isCrossRepository` the lane could not read, can't arise either: GitHub types the
    // field non-null, and `gh` fails the whole read on a field it doesn't know. A gate
    // here would be a branch that cannot fire, so this note is what holds the parity.
    // `IMPLEMENTER_LABELS` is a subset of the lane's `PIPELINE_LABELS`, both use the
    // same implementer login, and `needs:human` returns at the sticky `escalating-label`
    // arm above. So a PR arriving here is one the lane accepts, by construction, and a
    // branch that cannot fire reads as protection while providing none.
    //
    // What keeps that true is a PARITY TEST rather than a runtime branch
    // (`tests/library/merge-gate.test.ts`, "RA-2218"): if the two rule sets ever diverge so
    // that this function admits a PR the lane refuses, that PR would wait forever, and
    // the test is what makes the divergence red instead of silent.
    // `rebaseAttempted === false` already waited, ahead of every escalating gate (RA-2238).
    return conflictEscalation();
  }
  // ── `UNSTABLE` IS NOT ALWAYS A VERDICT EITHER (RA-1773, RA-1319) ─────────────────
  // It means a NON-required check is pending or failing — and every check this function
  // can see has already passed by the time this line runs. Twice that disagreement was a
  // race, not a finding: GitHub still counting a check that was starting, or a superseded
  // run the rollup no longer lists. Each became a terminal `needs:human` on a PR that went
  // CLEAN on its own (RA-1314 in 71 s; RA-1759 parked 9 hours). The `UNKNOWN` argument above
  // applies verbatim, so the same answer — but BOUNDED, because `UNSTABLE` also covers a
  // non-required check that has genuinely failed, and a wait with no end is the silent
  // shape this file refuses:
  //   · anything ELSE on the head still running, this pipeline's own checks included → wait
  //   · only THIS run's jobs still running → settled; they are the `UNSTABLE` (kanon#812)
  //   · all settled, the last one inside `UNSTABLE_SETTLE_MS` → wait; the sweep re-asks
  //   · all settled for longer than that, or no timestamp to judge by → escalate as before
  // `BLOCKED` and `BEHIND` are untouched: neither is a check that has yet to settle.
  //
  // THIS RUN IS NOT A CHECK ON THE PR (kanon#812). A review-triggered Merger run shows on
  // the PR as `merge / merge`, a non-required check still running while it reads the
  // rollup — so GitHub reports `UNSTABLE` because of the very run asking, and the first
  // bullet used to make every review-triggered run wait on itself, leaving each approved
  // green-zone PR to the sweep. Keyed on the RUN ID (from the check's `detailsUrl`), not
  // the workflow name: every job of this run, and only this run, carries it, so an earlier
  // or concurrent Merger run on the head still counts. This run's jobs are also left out of
  // the settle window's timestamps: `merge / logins` completed seconds ago by definition.
  const ours = (c) => ownRunId != null && c.runId != null && String(c.runId) === String(ownRunId);
  let unstableIsUs = false;
  if (pr.mergeStateStatus === 'UNSTABLE') {
    const others = pr.checks.filter((c) => !ours(c));
    const unsettled = others.filter((c) => c.status !== 'COMPLETED');
    if (unsettled.length) {
      return wait('merge-state-unsettled', `GitHub reports \`UNSTABLE\` while ${unsettled.map((c) => c.name).join(', ')} ${unsettled.length > 1 ? 'are' : 'is'} still running — a non-required check that has not settled is not a verdict about this PR (RA-1773)`);
    }
    // ONLY OUR OWN JOBS ARE EXPLAINED AWAY, NOTHING ELSE. A check from another run that
    // concluded badly, the never-waited-on `SELF_CHECKS` and review-event jobs included, may
    // be what GitHub's `UNSTABLE` is about, so with one on the head this arm behaves exactly
    // as before kanon#812: the settle window, then escalate. `CANCELLED` is not a failure
    // here: a superseded run is routine, and a relevant one was already refused above.
    const failedElsewhere = others.some((c) => c.conclusion && !['SUCCESS', 'SKIPPED', 'NEUTRAL', 'CANCELLED'].includes(c.conclusion));
    unstableIsUs = !failedElsewhere && pr.checks.some((c) => ours(c) && c.status !== 'COMPLETED');
    const stamps = others.map((c) => Date.parse(c.completedAt ?? c.startedAt ?? '')).filter(Number.isFinite);
    const last = stamps.length ? Math.max(...stamps) : null;
    if (!unstableIsUs && last !== null && now - last < UNSTABLE_SETTLE_MS) {
      return wait('merge-state-unsettled', `GitHub reports \`UNSTABLE\`, but every check on this head has settled green here — the last ${Math.max(0, Math.round((now - last) / 60000))} min ago, inside the ${UNSTABLE_SETTLE_MS / 60000}-min settle window — so asking again next sweep rather than escalating a rollup that has not caught up (RA-1319). Past the window it escalates`);
    }
  }
  if (pr.mergeStateStatus !== 'CLEAN' && !unstableIsUs) {
    return stop('merge-state', `GitHub reports \`${pr.mergeStateStatus}\`, not CLEAN — the ruleset is not satisfied`);
  }

  // ── A HEAD THE QUEUE ALREADY TURNED AWAY (kanon#1104) ─────────────────────────
  // Everything above is green on the PR's own head, and stays green after the merge queue
  // ejects it: the queue's `merge_group` checks run on the PR on top of `main` and whatever is
  // ahead of it, which is exactly what the PR's checks don't see. So `merge` again meant queuing
  // it again on every sweep, each attempt re-running the queue's CI, until a person stepped in.
  // A person decides instead: queue it again by hand, or push a fix, a new head the Merger
  // judges from scratch. LAST, so it only ever replaces a `merge`: a conflict is still the
  // rebase lane's first, and every other gate still speaks first.
  //
  // `queuedHere` is the Merger's own record, a marker on the PR naming the head it queued. The
  // queue's removal event can't say which head it turned away: on Kanon's queue a merge's
  // `beforeCommit` is the merge commit on `main`, and a conflict's is empty. Read only when the
  // queue has removed the PR at least once and it isn't queued now, and `null` when the comments
  // couldn't be read, which waits rather than queuing on an unread answer.
  const q = pr.mergeQueue;
  if (q?.enabled === true && !q.queued && q.removed) {
    if (q.queuedHere === null) {
      return wait('queue-history-unread', 'the merge queue has removed this PR before, and whether the Merger queued this head could not be read — not queuing it again on an unread answer');
    }
    if (q.queuedHere === true) {
      return stop('queue-ejected', `the Merger added \`${String(pr.headSha).slice(0, 7)}\` to the merge queue, and the queue removed it (reason \`${q.removed.reason ?? 'unknown'}\`), though its own checks are green: the queue's checks run it on top of \`main\` and the PRs ahead of it. Not queuing it again on every sweep. Queue it again yourself if it was a flake, or push a fix, and the Merger judges the new head from scratch`);
    }
  }

  return { action: 'merge', rule: 'green-zone', quiet: false, why: `approved by ${reviewer} on \`${pr.headSha.slice(0, 7)}\`, all checks green, no escalating path or label${unstableIsUs ? '; GitHub\'s `UNSTABLE` is this Merger run\'s own job, still running' : ''}` };
}

// ── THE CALLER ──────────────────────────────────────────────────────────────
// Everything below touches GitHub. Nothing below decides anything.

import { execFileSync } from 'node:child_process';
import { analyse } from './closing-refs.mjs';
import { evidenceSha, readTrailer } from './review-trailer.mjs';
import { CONFLICT_JSON, CONFLICT_WHY, conflictState } from './conflict-state.mjs';
import { COMMENTS_JQ as REBASE_COMMENTS_JQ, attemptOn as rebaseAttemptOn } from './rebase-lane.mjs';
import { appLogin, appLoginAtLoad, appPersona } from './app-register.mjs';
import { IMPLEMENTER_STATUS, asRole, implementerStatusOn, signed } from './lib/role-marker.mjs';
import { escalatingPaths, printDefaults, readEscalationFileAt } from './lib/escalation-paths.mjs';
import { defaultBranchFile } from './lib/declarations.mjs';
import { readProductionPromotionAt } from './lib/production-promotion.mjs';
import { apiReader, judgingInputs } from './judging-inputs.mjs';
import { isSpecFile, specPromotions } from './lib/spec-promotions.mjs';
import {
  ESCALATION_HEADER, HANDBACK, REVIEW_EVENT_CHECKS, SELF_CHECKS, fixCommandsMarker, isEscalation, mergerMarker, mergerMarkerSpellings, mergerMarkersIn,
} from './lib/protocol-spellings.mjs';
import { recognise } from './lib/fix-commands.mjs';
import { isCliEntry } from './lib/cli-entry.mjs';
import { beforeApply } from './lib/labels.mjs';
import { laneCallerFile } from './lib/lane-caller.mjs';

const gh = (args, opts = {}) => {
  beforeApply(args, (a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
  return execFileSync('gh', args, { encoding: 'utf8', ...opts });
};

/** A read, parsed: the lane-caller lookup's, which returns every workflow's text (kanon#726). @param {string[]} args */
const readJson = (args) => JSON.parse(execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));

/** The review lane, whose caller the Merger dispatches to re-review a head. */
export const REVIEW_LANE_FILE = 'agent-review.yml';

/**
 * Block for a moment without pulling in a scheduler. This runs in a one-shot CI step
 * that has already merged; there is nothing else for it to be doing, and an injectable
 * `sleep` keeps the retry loop testable without making the suite wait.
 */
const sleepSync = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

// The `StatusContext` states that mean the status has not reported yet (#821).
const UNREPORTED_STATES = new Set(['PENDING', 'EXPECTED']);

/**
 * The entries of a `gh api --paginate --slurp` answer, which is an array of pages, or `null`
 * when it or any page is not a list (an error object is not an empty page) (kanon#1896).
 * @param {unknown} slurped @returns {any[] | null}
 */
const pagesOf = (slurped) =>
  Array.isArray(slurped) && slurped.every(Array.isArray) ? slurped.flat() : null;

/**
 * Gather one PR into the shape `mergeVerdict` expects.
 *
 * `opts` exists so a test can put a stubbed `gh` on PATH and assert the calls that are
 * actually made. Asserting on the source instead is what let the 100-file cap ship.
 */
export function readPr(number, repo, opts = {}) {
  // Every page of the reviews, bodies and all, outgrows `execFileSync`'s 1 MiB default on a
  // long PR (kanon#1896), as `force-push-notice.mjs` found reading the same listing.
  const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  const meta = JSON.parse(
    gh(['pr', 'view', String(number), '--repo', repo, '--json',
        `number,author,state,isDraft,labels,headRefOid,statusCheckRollup,title,body,closingIssuesReferences,commits,${CONFLICT_JSON}`]),
  );
  // NOT `gh pr view --json files`. That connection is hard-capped at `files(first: 100)`
  // with no pagination and no truncation signal, so on a PR of more than 100 files any
  // `drizzle/`, `src/db/`, `.github/` or payments/auth file sorting past position 100 is
  // invisible to the escalating paths — and `mergeVerdict` returns `merge` while still
  // reporting "no escalating path". The paginated REST endpoint is what
  // `agent-review.yml` already uses for the same list.
  //
  // Deliberately NOT wrapped in `|| true`: a failure here must THROW, because an empty
  // list disables every path rule. `mergeVerdict` refuses on an empty list too, so this
  // fails closed twice.
  const files = gh(['api', `repos/${repo}/pulls/${number}/files`, '--paginate', '--jq', '.[].filename'])
    .split('\n').map((f) => f.trim()).filter(Boolean);
  // `commit_id` per review, which `gh pr view --json reviews` does not expose — and
  // it is the whole point: an approval is evidence about ONE commit.
  //
  // EVERY PAGE (kanon#1896). Reviews are listed oldest first, so a first page of 100 drops
  // the NEWEST, and a `CHANGES_REQUESTED` filed after an approval of the same head would be
  // invisible to the contradictory-verdicts rule below. `--slurp` makes the pages one JSON
  // array of pages, which `--paginate` alone does not; a page that is not a list throws.
  const reviews = pagesOf(JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/pulls/${number}/reviews?per_page=100`])));
  if (!reviews) throw new Error(`#${number}: the reviews listing is not a list of pages`);
  // Runs attached to the head SHA, for the startup-failure rule above.
  //
  // THREE-STATE, like `rebaseAttempted` (RA-2256). `[]` is "listed, nothing failed"; `null`
  // is "could not list", and `mergeVerdict` waits on it. This used to be a `catch`
  // yielding `[]` — justified as "the same empty result a FORKED head produces", but a
  // forked head returns `[]` SUCCESSFULLY and never enters a `catch`. What the `catch`
  // covers is a 403, a rate limit, or a renamed flag or `--json` field, and it turned
  // every one of those into "no startup failure". The `files` read above throws and
  // `issuesReadable` is probed and carried; this was the one read in `readPr` whose
  // failure silently disabled its own rule.
  //
  // `--status failure` FILTERS SERVER-SIDE, measured on the recorded SHA `e6a35f69`: it
  // returns exactly the one startup-failure run of eleven. The predicate needs
  // `conclusion === 'failure'` anyway, so nothing it could fire on is filtered out — and
  // it removes the `--limit` truncation, which bit in the worst place: a startup failure
  // fires on PUSH, so it is the OLDEST run on the head and the first a newest-first cap
  // drops. (`--status startup_failure` is NOT an alternative; it returns `[]` on the real
  // run, which is why the predicate is the name shape.)
  let workflowRuns = null;
  try {
    const listed = JSON.parse(
      gh(['run', 'list', '--repo', repo, '--commit', meta.headRefOid, '--status', 'failure', '--limit', '100',
          '--json', 'name,conclusion']),
    );
    workflowRuns = Array.isArray(listed) ? listed : null;
  } catch (e) {
    console.log(`::warning title=merge-gate::#${number}: the Actions run listing could not be read, so this PR waits (runs-unreadable): ${String(e?.stderr || e?.message || e).trim().slice(0, 200)}`);
    workflowRuns = null;
  }
  // THE HEAD'S COMMIT STATUSES, newest first as the API lists them, for the implementer
  // status (plan 0005 §3.3). `null` on a failed read, which `mergeVerdict` waits on: an empty
  // list would read as "no status", which only skips, but an unread one is not an answer.
  // Every page, as `kanon status --pr` reads them (kanon#1896): a cut drops the oldest.
  let headStatuses = null;
  try {
    const listed = pagesOf(JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/commits/${meta.headRefOid}/statuses?per_page=100`])));
    headStatuses = listed
      ? listed.map((s) => ({ context: s.context, state: s.state, creator: s.creator?.login ?? '' }))
      : null;
  } catch (e) {
    console.log(`::warning title=merge-gate::#${number}: the head's commit statuses could not be read, so this PR waits (statuses-unreadable): ${String(e?.stderr || e?.message || e).trim().slice(0, 200)}`);
    headStatuses = null;
  }
  let issuesReadable = true;
  try {
    gh(['api', `repos/${repo}/issues?per_page=1`, '--jq', 'length'], { stdio: ['ignore', 'ignore', 'pipe'] });
  } catch {
    issuesReadable = false;
  }
  const checks = (meta.statusCheckRollup ?? []).map((c) => ({
    name: c.name ?? c.context,
    workflowName: c.workflowName,
    // Carried for the supersede rule (RA-1892). A `StatusContext` has `createdAt` and
    // no check-run id; a `CheckRun` has the other three. All are optional here —
    // `mergeVerdict` degrades to the CANCELLED-only rule when none survives.
    startedAt: c.startedAt ?? c.createdAt,
    completedAt: c.completedAt,
    databaseId: c.databaseId,
    // The Actions run a CheckRun's job belongs to, so the Merger can tell its own run's
    // jobs from the rest (kanon#812). gh's projection carries `detailsUrl`
    // (`…/actions/runs/<run>/job/<job>`); a StatusContext, or a check from another App,
    // has no such URL and is never ours.
    runId: /\/actions\/runs\/(\d+)(?:\/|$)/.exec(c.detailsUrl ?? '')?.[1],
    // The job's id, from the same URL, for `gh run view --job` (kanon#1173). NOT `databaseId`:
    // gh's projection carries none (above), and filling it would reorder the supersede rule's
    // third rung.
    jobId: /\/actions\/runs\/\d+\/job\/(\d+)(?:[/?#]|$)/.exec(c.detailsUrl ?? '')?.[1],
    // A StatusContext has `state` and no `status`; a CheckRun has both. Flattening
    // them here keeps the decision from having to know which kind it is looking at.
    // A status whose `state` is PENDING, or EXPECTED (a required context that has not
    // reported), has not finished: it keeps that state as its status and has no
    // conclusion, so `checkPartition` waits on it rather than counting it failed (#821).
    ...(c.status === undefined && UNREPORTED_STATES.has(c.state)
      ? { status: c.state, conclusion: null }
      : {
        status: c.status ?? 'COMPLETED',
        conclusion: c.conclusion ?? (c.state === 'SUCCESS' ? 'SUCCESS' : c.state ?? null),
      }),
  }));
  return {
    number: meta.number,
    author: meta.author?.login ?? '',
    // For the role marker beside the author's login (plan 0005 §3.3).
    body: meta.body ?? '',
    state: meta.state,
    isDraft: meta.isDraft,
    labels: meta.labels.map((l) => l.name),
    files,
    headSha: meta.headRefOid,
    headStatuses,
    workflowRuns,
    // `body` is read for the TRAILER, not for prose (RA-1680/RA-1334). The reviewer job
    // stamps the SHA it checked out and the review ids it supersedes into the body it
    // just posted, so the decision below can ask what a verdict actually read and what
    // it deliberately replaced — neither of which `commit_id` can answer.
    reviews: reviews.map((r) => ({
      id: r.id,
      state: r.state,
      sha: r.commit_id,
      author: r.user?.login ?? '',
      // For the role marker beside the login (plan 0005 §3.3).
      body: r.body ?? '',
      ...readTrailer(r),
    })),
    checks,
    mergeStateStatus: meta.mergeStateStatus,
    // CARRIED ALONGSIDE, NOT INSTEAD (RA-2154). The `DIRTY` arm below is a question about
    // git and is now `conflictState`'s to answer; the ruleset arm at the end of
    // `decide()` is a different predicate — it requires `CLEAN` and stops on `BLOCKED`,
    // `BEHIND` and `UNSTABLE` too, all of which `conflictState` reports as `clear` by
    // design. Collapsing the two would make the Merger merge a PR the ruleset refuses.
    mergeable: meta.mergeable,
    closing: analyse({
      body: meta.body,
      title: meta.title,
      willClose: meta.closingIssuesReferences.map((r) => r.number),
      commitMessages: meta.commits.map((c) => `${c.messageHeadline}\n${c.messageBody ?? ''}`),
      // As CI passes it, so a ref to another repository is dropped here too (kanon#1130).
      repo,
      issuesReadable,
    }),
    // HAS THE REBASE LANE ALREADY TRIED THIS HEAD? (RA-2218)
    //
    // ONLY ASKED OF A CONFLICTING PR, which is the whole reason this is affordable: it
    // is one extra `gh pr view --json comments` on a population measured at a handful of
    // PRs ever, not one per PR per sweep. Every other PR gets `false` without a read and
    // never reaches the branch that consults it.
    //
    // THREE-STATE, and the third is the point. `null` means the comments could not be
    // read, and `mergeVerdict` escalates on it — a stall nobody is told about is worse
    // than an escalation that turns out to be early. A boolean would have made an
    // unreadable answer indistinguishable from "not tried yet", which is the silent
    // direction this file spends most of its length refusing.
    rebaseAttempted: rebaseAttemptedOn(meta, repo, gh),
    // WHO APPLIED `needs:human`, AND WHAT THE MERGER SAID ABOUT IT (RA-2097, RA-2238). Read only
    // when the label is on, which is the only time `mergeVerdict` consults it.
    hold: meta.labels.some((l) => l.name === 'needs:human') ? holdOn(meta.number, repo, gh) : undefined,
    // WHETHER THE MERGER HANDED THIS HEAD BACK TO THE REVISE LANE (kanon#1100). Read only when a
    // check failed, the only time `mergeVerdict` consults it.
    handback: checkPartition(checks).failed.length ? handbackOn(meta.number, repo, gh, meta.headRefOid) : undefined,
    // THE SPEC PATCHES, read only when a spec changed (K-SPEC-9). `null` on a failed read,
    // which `mergeVerdict` waits on rather than reading as "no promotion" (kanon#273).
    specDiff: files.some(isSpecFile) ? specDiffOn(number, repo, gh) : undefined,
    // WHETHER A MERGE QUEUE SETS THE STRATEGY ON THIS PR'S BASE (kanon#1102), for `apply`.
    mergeQueue: mergeQueueOn(number, repo, gh, meta.headRefOid),
  };
}

/**
 * Whether the PR's base merges through a merge queue, whether the PR is in it already, and the
 * PR's node id, which the enqueue takes. `isMergeQueueEnabled` is the field `gh pr merge` reads
 * for the same question, and it answers for a queue a ruleset sets and one branch protection
 * sets alike; the rules endpoint answers only for the first.
 *
 * `null` on a failed or malformed read, which `apply` takes as "no queue" and squashes as it
 * did before: where a queue sets the strategy GitHub refuses that, and the PR lands under
 * "could not be considered" by name, rather than a guess deciding how it merges.
 *
 * THE SAME READ CARRIES THE QUEUE'S LAST REMOVAL OF THE PR (kanon#1104), its `reason` and time,
 * or `null` if the queue never removed it. Only then, and only while the PR is out of the queue,
 * does `queuedHere` ask whether the Merger queued THIS head, from its own marker comment; it is
 * `null` when the comments couldn't be read. The removal alone can't answer that: its
 * `beforeCommit` names the merge commit on a merge and nothing on a conflict (measured on
 * Kanon's queue), so it doesn't say which head was turned away.
 *
 * @returns {{enabled: boolean, queued: boolean, id: string, removed: {reason: string|null, at: string}|null, queuedHere?: boolean|null}|null}
 */
function mergeQueueOn(number, repo, gh, head) {
  const [owner, name] = repo.split('/');
  let found;
  try {
    const q = JSON.parse(gh([
      'api', 'graphql',
      '-f', 'query=query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){id isMergeQueueEnabled isInMergeQueue timelineItems(itemTypes:[REMOVED_FROM_MERGE_QUEUE_EVENT],last:1){nodes{... on RemovedFromMergeQueueEvent{createdAt reason}}}}}}',
      '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${number}`,
      '--jq', '.data.repository.pullRequest',
    ]));
    if (typeof q?.isMergeQueueEnabled !== 'boolean' || typeof q.isInMergeQueue !== 'boolean' || typeof q.id !== 'string'
      || !Array.isArray(q.timelineItems?.nodes)) {
      throw new Error(`no merge-queue state in ${JSON.stringify(q)}`);
    }
    const last = q.timelineItems.nodes.at(-1);
    found = {
      enabled: q.isMergeQueueEnabled, queued: q.isInMergeQueue, id: q.id,
      removed: last ? { reason: last.reason ?? null, at: last.createdAt } : null,
    };
  } catch (e) {
    console.log(`::warning title=merge-gate::#${number}: whether a merge queue sets the strategy could not be read, so a merge squashes as before (merge-queue-unread): ${String(e?.stderr || e?.message || e).trim().slice(0, 200)}`);
    return null;
  }
  if (!found.enabled || found.queued || !found.removed) return found;
  try {
    const said = gh(['api', `repos/${repo}/issues/${number}/comments?per_page=100`, '--paginate', '--jq',
      '.[] | {login: .user.login, body: .body} | @json'])
      .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    const spellings = mergerMarkerSpellings(QUEUED, head);
    found.queuedHere = said.some((c) => asRole('Merger', { login: c.login, expected: mergerLogin(), body: c.body })
      && spellings.some((m) => String(c.body).includes(m)));
  } catch {
    found.queuedHere = null;
  }
  return found;
}

/**
 * The changed spec files' patches, as `specPromotions` reads them, or `null` when the listing
 * could not be read. The REST files endpoint carries each file's `patch`, and omits it for a
 * diff too large to show, which `specPromotions` reports as unreadable.
 */
function specDiffOn(number, repo, gh) {
  try {
    const rows = gh(['api', `repos/${repo}/pulls/${number}/files`, '--paginate', '--jq',
      '.[] | [.filename, .patch, .changes] | @json'])
      .split('\n').map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l))
      .filter(([file]) => isSpecFile(file))
      .map(([file, patch, changes]) => ({ file, patch: patch ?? null, changes: Number(changes) || 0 }));
    return specPromotions(rows);
  } catch (e) {
    console.log(`::warning title=merge-gate::#${number}: the spec diff could not be read, so this PR waits (spec-diff-unlisted): ${String(e?.stderr || e?.message || e).trim().slice(0, 200)}`);
    return null;
  }
}

/**
 * Who last applied `needs:human`, and the (rule, head) of every escalation the Merger posted.
 *
 * `null` on ANY read failure — and `mergeVerdict` reads `null` as a person's hold, so an
 * unreadable answer keeps the label sticky rather than lifting it. Lifting is the
 * direction that can end in a merge, so it is the one that needs positive evidence.
 *
 * WHY THE ACTOR AND NOT ONLY THE MARKERS. A marker says the Merger escalated; it does not say
 * the label on the PR NOW is that escalation's. A person can remove it and re-apply it to
 * hold a PR on purpose, and the rebase lane's agent applies it for a product-decision
 * conflict — both leave the Merger's old markers in place. The last `labeled` event's actor
 * is what tells those apart. (A person who wants to hold a PR the Merger already labeled must
 * therefore re-apply the label: `ESCALATE_LABELS`' docblock says so.)
 *
 * @returns {{labeledBy: string, escalations: {rule: string, sha: string}[]}|null}
 */
export function holdOn(number, repo, gh) {
  try {
    const labeledBy = gh(['api', `repos/${repo}/issues/${number}/events?per_page=100`, '--paginate', '--jq',
      '.[] | select(.event == "labeled" and .label.name == "needs:human") | .actor.login'])
      .split('\n').map((l) => l.trim()).filter(Boolean).at(-1) ?? '';
    const comments = gh(['api', `repos/${repo}/issues/${number}/comments?per_page=100`, '--paginate', '--jq',
      '.[] | {login: .user.login, body: .body} | @json'])
      .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    const escalations = comments
      .filter((c) => asRole('Merger', { login: c.login, expected: mergerLogin(), body: c.body }) && isEscalation(c.body))
      .flatMap((c) => mergerMarkersIn(c.body));
    return { labeledBy, escalations };
  } catch {
    return null;
  }
}

/**
 * When the Merger handed `head` back to the Implementer's revise lane, from its own `HANDBACK`
 * marker comment (kanon#1100): `{ at }` (the comment's time), `false` when it hasn't, and `null`
 * when the comments couldn't be read, which `mergeVerdict` escalates on rather than hand back
 * again. Only the Merger's comment counts, by login and role marker, so a person or another
 * agent quoting the marker doesn't spend the hand-back.
 *
 * @returns {{at: string}|false|null}
 */
export function handbackOn(number, repo, gh, head) {
  try {
    const said = gh(['api', `repos/${repo}/issues/${number}/comments?per_page=100`, '--paginate', '--jq',
      '.[] | {login: .user.login, body: .body, at: .created_at} | @json'])
      .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    const mark = marker(HANDBACK, head);
    const found = said.find((c) => asRole('Merger', { login: c.login, expected: mergerLogin(), body: c.body })
      && String(c.body).includes(mark));
    return found ? { at: String(found.at) } : false;
  } catch {
    return null;
  }
}

/**
 * The keys in `lib/fix-commands.mjs` of the failed checks' fix commands, when every failed check
 * is an Actions job whose one failed step shows a failure that list knows, or `null` (kanon#1173).
 * Each job's failed steps' log is read with `gh run view --job <id> --log-failed`; a check with no
 * job id (`readPr`'s `jobId`, from the check's `detailsUrl`), or a log that can't be read, is
 * `null`. Only the key goes into the hand-back: the revise
 * lane runs the list's command for it, never one the log names.
 *
 * @param {{jobId?: string, runId?: string}[]} failed
 * @returns {string[]|null}
 */
export function fixKeysOf(failed, repo) {
  if (!failed.length) return null;
  const keys = new Set();
  for (const c of failed) {
    if (!c.jobId || !c.runId) return null;
    let log;
    try {
      log = gh(['run', 'view', '--job', c.jobId, '--repo', repo, '--log-failed'], { maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      return null;
    }
    const key = recognise(log);
    if (!key) return null;
    keys.add(key);
  }
  return [...keys].sort();
}

/**
 * Whether `agent-rebase.yml` has already posted its attempt marker for this head.
 *
 * The marker is the lane's, not this file's — imported rather than re-spelled, so the
 * two cannot drift about what an attempt looks like. It is written by the WORKFLOW
 * before the agent session starts, so its presence means "tried", including a session
 * that then crashed; that is exactly the reading the Merger wants, since a crashed attempt
 * leaves a PR no less stuck.
 *
 * The lane's read and its author filter are imported too: a marker counts only from the
 * Implementer App (kanon#1486). Anyone may comment on a public PR, and a forged marker read
 * here would make this escalate, and `needs:human` switches the lane off (RA-2218, above).
 *
 * TAKES `readPr`'S OWN `gh`, not the module-level one. `readPr` is driven in tests by a
 * stubbed `gh` on PATH via `opts.env`, and a helper that reached past `opts` would be
 * unreachable from that harness — which is how the first version of this shipped with
 * the wiring untested: replacing the call with a hardcoded `false` passed the suite.
 *
 * @returns {boolean|null} null when the comments could not be read
 */
function rebaseAttemptedOn(meta, repo, gh) {
  if (conflictState({ mergeable: meta.mergeable, mergeStateStatus: meta.mergeStateStatus }) !== 'conflicting') {
    return false;
  }
  let comments;
  try {
    comments = JSON.parse(gh(['pr', 'view', String(meta.number), '--repo', repo, '--json', 'comments',
      '--jq', REBASE_COMMENTS_JQ]));
  } catch {
    return null;
  }
  return rebaseAttemptOn(comments, meta.headRefOid, { implementer: implementerLogin() });
}

/**
 * ONE marker per (rule, head SHA). The heartbeat re-runs hourly and the review
 * trigger can fire several times on one commit, so without this an escalated PR
 * collects a comment an hour until someone looks at it — which trains the developer
 * to ignore exactly the surface this design uses to reach them.
 *
 * Keyed on the head SHA and not the PR, because a new commit is a new question: a
 * push that removes the `.github/` file SHOULD be re-evaluated and re-announced.
 */
const marker = mergerMarker;

/** The marker rule of the Merger's record that it added a head to the merge queue (kanon#1104). */
const QUEUED = 'queued';

/** The marker rule of its comment that a merge left a declared issue open, so it is said once. */
const UNCLOSED = 'issues-unclosed';

// A marker in an old spelling (#53) says the same thing, so it counts as said.
// Only the Merger's comment counts, by login and role marker, and every page is read, as
// `handbackOn` reads (kanon#1697). Anyone may comment on a public PR and the head SHA is public,
// so a quoted marker would stop a re-dispatch or an escalation; and comments come oldest first,
// so a read of one page misses the Merger's own record on a long thread and says it again.
const alreadySaid = (number, repo, rule, sha) => {
  try {
    const said = gh(['api', `repos/${repo}/issues/${number}/comments?per_page=100`, '--paginate', '--jq',
      '.[] | {login: .user.login, body: .body} | @json'])
      .split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
    const spellings = mergerMarkerSpellings(rule, sha);
    return said.some((c) => asRole('Merger', { login: c.login, expected: mergerLogin(), body: c.body })
      && spellings.some((m) => String(c.body).includes(m)));
  } catch {
    // Fail LOUD, not silent: if the check cannot run, say the thing again rather
    // than swallowing an escalation nobody would ever see.
    return false;
  }
};

/**
 * DID THE MERGE ACTUALLY CLOSE WHAT IT SAID IT WOULD?
 *
 * MEASURED on RA-1057, the Merger's first real merge: the PR declared `Closes RA-1049`,
 * GitHub linked it, the merge succeeded — and RA-1049 stayed OPEN with no `closed`
 * event at all. The same PRs merged by a human do produce one, attributed to the
 * merger. GitHub performs the auto-close AS THE MERGING ACTOR, so it needs
 * `Issues: write`, which this App was deliberately not granted.
 *
 * The failure is silent in the worst way: the merge reports success and the issue
 * simply never closes. Every autonomous merge would leave its issue open, which
 * breaks the milestone burndown AND `lead-reconcile.mjs`'s phase detection, since
 * that counts open issues to decide what is done. A project would look permanently
 * unfinished while every PR in it had landed.
 *
 * So the side effect is CHECKED rather than trusted. If the permission is ever
 * dropped again, this says so on the PR instead of quietly rotting the burndown.
 */
export function verifyClosed(pr, repo, say, { retries = 3, waitMs = 4000, sleep = sleepSync } = {}) {
  const declared = pr.closing?.willClose ?? [];
  if (!declared.length) return;
  const stillOpen = () => declared.filter((n) => {
    try {
      // Only an explicit `closed` counts as closed. Testing for `=== 'open'` put every
      // OTHER answer — an empty body, an error string, a rate-limit page — on the
      // benign branch, which is the exact silent-absence shape this function exists to
      // catch. A read that failed must never read as "it worked".
      return gh(['api', `repos/${repo}/issues/${n}`, '--jq', '.state']).trim() !== 'closed';
    } catch {
      return true;
    }
  });

  // RE-READ BEFORE CRYING WOLF. `gh pr merge` returns once the merge commit exists;
  // GitHub performs the linked-issue close downstream in its push processing, so an
  // immediate read can catch a close that is merely LATE rather than absent. With the
  // scope correctly granted that produced `⚠️ did not close — grant the scope`, which
  // is a false alarm telling the developer to fix something already fixed, posted on
  // the one surface this design cannot afford to make noisy.
  //
  // A retry is the right shape rather than a longer single wait: the common case
  // returns on the first read and costs nothing, and only a genuine miss pays.
  let open = stillOpen();
  for (let i = 0; open.length && i < retries; i += 1) {
    sleep(waitMs);
    open = stillOpen();
  }

  if (!open.length) return say(`closed #${declared.join(', #')}`);
  say(`MERGED but #${open.join(', #')} did not close`);
  // ONCE PER PR. The sweep checks a PR the queue merged on every run for a day after
  // (`followQueueMerges`), so without the marker a miss would be said on every sweep.
  if (alreadySaid(pr.number, repo, UNCLOSED, pr.headSha)) return say(`said so on #${pr.number} already`);
  // GUARDED. This is the only call site that can throw AFTER a merge has happened, so
  // an unhandled failure here ends the tick with the merge done and nothing recorded —
  // the worst combination available. RA-1122 covers the loop; this site cannot wait for
  // it, because it is the one that reports the merge.
  try {
    gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body', signed([
      `⚠️ **Merged, but #${open.join(', #')} did not close.**`,
      '',
      'GitHub performs the auto-close as the merging actor, so it needs `Issues: write`',
      "on this App's installation. Without it the merge succeeds and the issue silently",
      'stays open — which rots the milestone burndown and makes the reconciler read the',
      'project as unfinished.',
      '',
      'Close it by hand, and grant the scope so the next one closes itself.',
      '',
      marker(UNCLOSED, pr.headSha),
    ].join('\n'), 'Merger', appPersona('Merger'))]);
  } catch (e) {
    say(`could not comment about the unclosed issue: ${e.message}`);
  }
}

/**
 * Act on one verdict. On a `merge` verdict it returns what happened, which is what the sweep
 * counts (kanon#1104): `merged` (squashed, or would be on a dry run), `queued` (added to the
 * merge queue, or already in it), or `waited` (the head moved before the merge). A queued PR
 * is not merged yet, and a moved head merged nothing. Every other verdict returns nothing.
 *
 * @returns {'merged'|'queued'|'waited'|undefined}
 */
export function apply(pr, verdict, repo, { dryRun = true, json = readJson } = {}) {
  const say = (msg) => console.log(`  ${dryRun ? 'would ' : ''}${msg}`);
  if (verdict.action === 'merge') {
    // WHERE A MERGE QUEUE SETS THE STRATEGY, THE PR GOES INTO THE QUEUE (kanon#1102). GitHub
    // refuses `--squash` there, and `gh pr merge` with no strategy adds the PR through
    // `enablePullRequestAutoMerge`, which a repository with auto-merge switched off refuses
    // too ("Auto merge is not allowed for this repository"): both left an approved, green PR
    // under "could not be considered" (#1098, #1091). `enqueuePullRequest` adds it directly.
    const queue = pr.mergeQueue?.enabled === true;
    if (queue && pr.mergeQueue.queued) {
      say(`leave #${pr.number} where it is: it is already in the merge queue`);
      return 'queued';
    }
    if (queue && dryRun) {
      say(`queue #${pr.number} (the merge queue sets the strategy)`);
      return 'queued';
    }
    if (!queue) say(`merge #${pr.number} (squash)`);
    // NOT the default GITHUB_TOKEN. A merge pushed by it triggers NO workflows, so
    // release-please would never see the commit, no release PR would open, and
    // nothing would deploy — a silent break of the whole release chain. The workflow
    // hands this an App installation token, which does trigger them.
    if (dryRun) return 'merged';
    // Pinned to the head the verdict was computed on (RA-1177): the checks excluded as
    // review-event racers could still push a commit, and GitHub then refuses the merge
    // rather than squashing a head nobody reviewed. The enqueue keeps the same pin.
    try {
      if (queue) {
        gh(['api', 'graphql',
          '-f', 'query=mutation($id:ID!,$head:GitObjectID!){enqueuePullRequest(input:{pullRequestId:$id,expectedHeadOid:$head}){mergeQueueEntry{position}}}',
          '-f', `id=${pr.mergeQueue.id}`, '-f', `head=${pr.headSha}`], { stdio: ['ignore', 'pipe', 'pipe'] });
      } else {
        gh(['pr', 'merge', String(pr.number), '--repo', repo, '--squash', '--match-head-commit', pr.headSha]);
      }
    } catch (e) {
      // The pin doing its job is a WAIT, not a failure: the head moved between the read
      // and the merge, and the next event re-evaluates the new head. Letting it throw
      // put the PR under "could not be considered" and failed the run red.
      if (/head branch was modified/i.test(`${e?.message ?? ''}${e?.stderr ?? ''}`)) {
        say(`not merging #${pr.number}: the head moved since \`${String(pr.headSha).slice(0, 7)}\` was read — the next event re-evaluates it`);
        return 'waited';
      }
      throw e;
    }
    if (queue) {
      // THE RECORD OF THE HEAD IT QUEUED (kanon#1104). If the queue later removes the PR, this
      // is what tells the next sweep that it already tried this head, so it escalates rather
      // than queuing it again (`queue-ejected`). Written after the enqueue, so it never claims a
      // head the queue didn't take. A record that can't be written fails by name: without it, an
      // ejection would be queued again on every sweep, the loop this record exists to stop.
      try {
        gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body', signed([
          `🚦 Added \`${String(pr.headSha).slice(0, 7)}\` to the merge queue, which sets the strategy here. The queue merges it once its checks pass on top of \`main\`.`,
          '',
          'If the queue removes it, the Merger asks a person to decide rather than adding this head again.',
          '',
          marker(QUEUED, pr.headSha),
        ].join('\n'), 'Merger', appPersona('Merger'))], { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (e) {
        throw new Error(`queued #${pr.number}, but could not record the head it queued: ${String(e?.stderr || e?.message || e).trim().slice(0, 200)}`);
      }
      // Not merged yet, so no close to check here: `followQueueMerges` checks it once the queue
      // has merged it.
      say(`queued #${pr.number} (the merge queue sets the strategy)`);
      return 'queued';
    }
    verifyClosed(pr, repo, say);
    return 'merged';
  }
  if (verdict.action === 'escalate') {
    // A quiet escalation still refuses; it just does not announce itself again.
    if (verdict.quiet) return say(`escalated already, staying quiet on #${pr.number}: ${verdict.why}`);
    const mark = marker(verdict.rule, pr.headSha);
    if (alreadySaid(pr.number, repo, verdict.rule, pr.headSha)) {
      // THE MARKER DEDUPES THE COMMENT, NEVER THE LABEL. Returning before `--add-label`
      // meant a label that had been lifted (RA-2097/RA-2238) or removed stayed off while the
      // escalation it stood for still held on this very commit — refused every sweep, with
      // nothing on the PR saying so. `--add-label` is idempotent, so this is re-applied.
      say(`already escalated #${pr.number} on this commit`);
      if (!dryRun && !(pr.labels ?? []).includes('needs:human')) {
        gh(['pr', 'edit', String(pr.number), '--repo', repo, '--add-label', 'needs:human']);
      }
      return;
    }
    const body = [
      ESCALATION_HEADER,
      '',
      `Rule: \`${verdict.rule}\``,
      `Why: ${verdict.why}`,
      '',
      'This one is yours to decide. Nothing else in the pipeline will act on it.',
      '',
      mark,
    ].join('\n');
    say(`escalate #${pr.number}: ${verdict.rule}`);
    if (!dryRun) {
      // Signed as the Merger (plan 0005 §3.3): its header and role marker open every post.
      gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body', signed(body, 'Merger', appPersona('Merger'))]);
      gh(['pr', 'edit', String(pr.number), '--repo', repo, '--add-label', 'needs:human']);
    }
    return;
  }
  if (verdict.action === 'recover' && verdict.rule === HANDBACK) {
    // THE HAND-BACK (kanon#1100). COMMENT FIRST, then the label: the revise lane's filter looks
    // for this comment's marker when the label starts it, so a label ahead of the comment would
    // start a run that refuses the head. The comment is also the once-per-head record. A label
    // that fails after it leaves the record, and the sweep after the settle window escalates.
    // RE-ASKED AS THE VERDICT ASKED IT, by `handbackOn`, not by `alreadySaid`, which reads an
    // unreadable thread as not said: here that would hand the head back again. Anything but
    // `false` (handed back already, or unreadable) acts on nothing, and the next sweep's verdict
    // escalates instead.
    const mark = marker(HANDBACK, pr.headSha);
    if (handbackOn(pr.number, repo, gh, pr.headSha) !== false) return say(`already handed #${pr.number} back to the revise lane on this commit, or its comments could not be read`);
    say(`hand #${pr.number} back to the Implementer's revise lane: ${verdict.why}`);
    if (!dryRun) {
      const failed = checkPartition(pr.checks).failed;
      const failing = failed.map((c) => `- \`${c.workflowName ? `${c.workflowName} / ` : ''}${c.name}\` (${c.conclusion})${
        c.runId ? `: \`gh run view ${c.runId} --repo ${repo} --log-failed\`` : ''}`);
      const fixes = fixKeysOf(failed, repo);
      gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body', signed([
        `🔁 **Handing this back to the Implementer.** The Reviewer approved \`${String(pr.headSha).slice(0, 7)}\`, and then these checks failed on it:`,
        '',
        ...failing,
        '',
        `The failed check is the finding. The Merger added \`${REVISE_LABEL}\`, which starts the Implementer's revise lane on this head. Its push dismisses the approval, so the Reviewer reviews the new head before anything merges. This happens once per head: if this head is still red after that run, the Merger asks a person (\`needs:human\`).`,
        ...(fixes ? ['', `Each failed check has a fix command Kanon knows (${fixes.map((k) => `\`${k}\``).join(', ')}), so the revise lane runs it first, and runs the model only if it changes nothing (kanon#1173).`, fixCommandsMarker(fixes)] : []),
        '',
        mark,
      ].join('\n'), 'Merger', appPersona('Merger'))]);
      // Remove-then-add, as the reconciler's `revise-churn` does: a label already on the PR adds
      // no event, so the removal is what makes the add start the lane. The remove may fail.
      try {
        gh(['pr', 'edit', String(pr.number), '--repo', repo, '--remove-label', REVISE_LABEL]);
      } catch {
        // not labelled yet; the add below is still the event
      }
      gh(['pr', 'edit', String(pr.number), '--repo', repo, '--add-label', REVISE_LABEL]);
    }
    return;
  }
  if (verdict.action === 'recover') {
    const mark = marker(verdict.rule, pr.headSha);
    if (alreadySaid(pr.number, repo, verdict.rule, pr.headSha)) return say(`already re-dispatched for #${pr.number} on this commit`);
    say(`re-dispatch the reviewer for #${pr.number}: ${verdict.rule}`);
    if (!dryRun) {
      // The review lane's CALLER, under whatever name the adopter gave it (kanon#726): a
      // dispatch of the lane's own file fails wherever the caller lives elsewhere.
      const caller = laneCallerFile(REVIEW_LANE_FILE, { repo, json });
      gh(['workflow', 'run', caller, '--repo', repo, '-f', `pr_number=${pr.number}`]);
      // The record IS the idempotence key, so it is written even though it is noise
      // on a healthy PR. A re-dispatch that leaves no trace re-fires every hour.
      gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body',
          signed(`🔁 the Merger asked \`${caller}\` to re-review this commit — ${verdict.why}\n\n${mark}`, 'Merger', appPersona('Merger'))]);
    }
    return;
  }
  if (verdict.action === 'release') {
    // COMMENT FIRST, then lift. A lift that fails after the comment is retried next sweep
    // and the marker keeps it from saying so twice; a comment that fails after a lift
    // would leave the label gone with nothing on the PR saying why.
    const mark = marker(verdict.rule, pr.headSha);
    say(`lift needs:human on #${pr.number}: ${verdict.rule}`);
    if (!dryRun) {
      if (!alreadySaid(pr.number, repo, verdict.rule, pr.headSha)) {
        gh(['pr', 'comment', String(pr.number), '--repo', repo, '--body',
            signed(`🔓 **the Merger — lifting \`needs:human\`.**\n\nRule: \`${verdict.rule}\`\nWhy: ${verdict.why}\n\nTo hold this PR on purpose, re-apply \`needs:human\` by hand — the Merger never lifts a label a person applied.\n\n${mark}`, 'Merger', appPersona('Merger'))]);
      }
      gh(['pr', 'edit', String(pr.number), '--repo', repo, '--remove-label', 'needs:human']);
    }
    return;
  }
  say(`nothing to do (${verdict.action}: ${verdict.rule})`);
}

/** Rules that are NOT the Merger's to merge, and legitimately dominate every sweep.
 *  Folded into one bucket so the interesting reasons are not lost in them. */
const BENIGN_SKIPS = new Set(['not-the-implementer', 'not-open', 'draft']);

/** The skip distribution, for the step summary (RA-1201).
 *
 *  A SKIP IS INVISIBLE ON EVERY SURFACE A HUMAN READS: `skip()` sets `quiet`, so
 *  `apply` posts nothing on the PR, and the summary counted only merges and
 *  escalations. So a sweep that declined most of the open PRs on ONE wrong rule read
 *  exactly like a sweep with nothing to do.
 *
 *  Measured, in RA-1188: on the 2026-08-29 06:43 sweep, 9 of ~20 open PRs were skipped on
 *  the single `not-agent-implement` rule — several approved and CLEAN for days — and
 *  the summary said `merged: 0`, `waiting on you: 0`. The rule sat wrong for days
 *  because nothing distinguished that from healthy.
 *
 *  An individual skip is genuinely not a finding, which is what the comment at the loop
 *  says and it is right. The DISTRIBUTION is a finding, and that is the distinction the
 *  old summary could not express.
 *
 *  `not-the-implementer` / `not-open` / `draft` are the ones that legitimately dominate
 *  — most open PRs are not the Merger's — so they are folded into one line. A flat
 *  histogram would bury a spike under them, which is the noise failure the issue warns
 *  about: a summary nobody reads is the state being fixed. */
export function skipSummary(skips) {
  const total = [...skips.values()].reduce((a, b) => a + b, 0);
  if (!total) return [];
  const benign = [...skips].filter(([r]) => BENIGN_SKIPS.has(r)).reduce((a, [, n]) => a + n, 0);
  const notable = [...skips].filter(([r]) => !BENIGN_SKIPS.has(r)).sort((a, b) => b[1] - a[1]);
  return [
    `- skipped: ${total}`,
    ...(benign ? [`  - not the Merger's to merge (not-the-implementer / not-open / draft): ${benign}`] : []),
    ...notable.map(([rule, n]) => `  - ${rule}: ${n}`),
  ];
}

/**
 * Consider every PR, and let none of them end the sweep (RA-2175).
 *
 * WHY THIS IS A FUNCTION AND NOT A `for` INSIDE `main`. Every call in a PR's body can
 * throw — `readPr` on an unreadable PR, `mergeVerdict` via `conflictState`'s
 * `ConflictFieldsUnread`, and `apply` on any `gh` non-zero, most sharply `gh pr merge`
 * returning 405 ("Pull Request is not mergeable"). Unguarded, the first such throw
 * propagated to `main().catch`, exited 1, and left EVERY LATER PR IN THE LIST
 * UNCONSIDERED — hourly, until a human resolved it, with a red run as the only signal
 * and nothing in it naming the PRs skipped as collateral.
 *
 * `main` shells out to `gh` for everything, so a guard written inside it is a guard no
 * test can reach. The loop takes `consider` as an argument for exactly that reason, and
 * the property worth testing — "a throw on one PR does not stop the next" — is then a
 * three-line test instead of an integration harness.
 *
 * IT COLLECTS RATHER THAN SWALLOWS. The caller re-throws once the sweep is done, so the
 * run is still red; a `try` that exited 0 would turn a broken sweep into a silent one.
 *
 * IT COUNTS WHAT HAPPENED, NOT WHAT WAS DECIDED (kanon#1104). A `merge` verdict carries `apply`'s
 * `outcome`: only `merged` is a merge; `queued` is listed apart, since the queue merges it later
 * or turns it away; and `waited`, a head that moved before the merge, is a wait like any other.
 * A `merge` with no outcome counts as merged, the reading before outcomes existed.
 *
 * @param {string[]} numbers
 * @param {{consider: (n: string) => {action: string, rule: string, outcome?: string}}} io
 */
export function sweep(numbers, { consider }) {
  let merged = 0;
  const queued = [];
  const escalated = [];
  const waiting = [];
  const released = [];
  const skips = new Map();
  const failed = [];
  for (const n of numbers ?? []) {
    try {
      const verdict = consider(n);
      if (verdict.action === 'merge') {
        if (verdict.outcome === 'queued') queued.push(`#${n}`);
        else if (verdict.outcome === 'waited') waiting.push(`#${n} — head-moved`);
        else merged += 1;
      }
      if (verdict.action === 'escalate') escalated.push(`#${n} — ${verdict.rule}`);
      if (verdict.action === 'wait') waiting.push(`#${n} — ${verdict.rule}`);
      if (verdict.action === 'release') released.push(`#${n} — ${verdict.rule}`);
      if (verdict.action === 'skip') skips.set(verdict.rule, (skips.get(verdict.rule) ?? 0) + 1);
    } catch (err) {
      const why = String(err?.stderr || err?.message || err).trim().slice(0, 300);
      console.log(`::error title=merge-gate::#${n} could not be considered: ${why}`);
      failed.push(`#${n} — ${why}`);
    }
  }
  return { merged, queued, escalated, waiting, released, skips, failed };
}

/**
 * The step summary, as data (RA-1290) — pure, so what a reader sees is testable.
 *
 * A `WAIT` WAS THE ONE VERDICT NO SURFACE SHOWED. `apply` posts nothing for it, and the
 * summary counted merges, escalations and skips — so a PR parked on `checks-pending` by
 * a check run that never completes read, every hour, exactly like a healthy quiet sweep.
 *
 * NAMED, NOT COUNTED, for the reason RA-2175 gave for failures: a bare count is the
 * always-present line RA-1201 warns a reader learns to skip, and it cannot tell a PR that
 * is waiting for the first time from one that has waited all week. A PR number against a
 * rule, in run after run, is the finding — and one sweep's summary beside the last is
 * enough to see it without any state this stateless script would have to keep.
 *
 * `queued` is its own line, apart from `merged` (kanon#1104): a PR in the merge queue is not merged
 * yet. Shown only when the sweep queued something, like the other optional lines.
 *
 * @param {{considered: number, dryRun: boolean, merged: number, escalated: string[], queued?: string[],
 *          waiting?: string[], released?: string[], failed?: string[], skips?: Map<string, number>}} s
 */
export function summaryLines({ considered, dryRun, merged, escalated, queued = [], waiting = [], released = [], failed = [], skips = new Map() }) {
  return [
    '### The Merger', '',
    `Considered ${considered} PR(s)${dryRun ? ' — DRY RUN' : ''}.`, '',
    `- merged: ${merged}`,
    ...(queued.length ? [`- queued (in the merge queue, which merges them): ${queued.length}`, ...queued.map((q) => `  - ${q}`)] : []),
    `- waiting on you: ${escalated.length}`,
    ...escalated.map((e) => `  - ${e}`),
    ...(waiting.length ? [`- waiting on the pipeline (re-checked next sweep; the same PR here run after run is stuck): ${waiting.length}`, ...waiting.map((w) => `  - ${w}`)] : []),
    ...(released.length ? [`- lifted a lapsed \`needs:human\`: ${released.length}`, ...released.map((r) => `  - ${r}`)] : []),
    // NAMED, NOT COUNTED (RA-2175). "1 failed" sends a reader to the whole log; the PR
    // number and the first line of the error send them to the one PR.
    ...(failed.length ? [`- could not be considered: ${failed.length}`, ...failed.map((f) => `  - ${f}`)] : []),
    ...skipSummary(skips),
  ];
}

/**
 * How long after a merge the sweep still checks the PR's declared issues closed (kanon#1104).
 * With a merge queue the sweep runs on a review and on the hourly schedule, not on the queue's
 * merge (its push is the queue's, which the lane's gate turns away), so a day spans many sweeps.
 */
export const FOLLOW_UP_MS = 24 * 60 * 60 * 1000;

/**
 * CHECK THE CLOSE THE QUEUE'S MERGE WAS SUPPOSED TO MAKE (kanon#1104). `apply` runs `verifyClosed`
 * right after a squash, but a PR it queues merges later, in the queue, and nothing else of the
 * Merger's sees it again: the sweep reads open PRs only. So each sweep lists the PRs merged in
 * the last `FOLLOW_UP_MS`, in one read, keeps those merged as the Merger, and hands each to
 * `verifyClosed`. Through a queue the merge is recorded as its enqueuer's, and GitHub closes the
 * issue as that actor, so the scope `verifyClosed` exists to catch is the Merger's either way.
 * MEASURED FOR THE MERGER ITSELF (kanon#1124): on Kanon's queue, the 9 PRs the Merger App added
 * between 2026-10-22 and 2026-10-25 (#1268, #1269, #1289, #1369, #1405-#1408 and #1417) each read
 * back with the Merger as the queue event's actor, the merge event's actor and
 * `mergedBy`, and the two declared issues sampled (#1397 of #1405, #1410 of #1417) were closed
 * by the Merger's bot two seconds after the merge. `gh pr list --json mergedBy` spells it `{"is_bot":true,"login":"app/<slug>"}`
 * (GraphQL itself gives the bare slug, the REST events `<slug>[bot]`), which `slug` below reduces
 * to the register's slug. A PR a person queued reads as that person on all three, never as the
 * queue's own bot.
 *
 * Why not the merge-reconcile lane, the one reader of a merged PR already there: it is the
 * Reviewer's lane, its filter holds only the workflow's read token, and the comment this posts
 * is the Merger's, so it would need the Merger's token minted in another role's lane.
 *
 * A PR the Merger squashed itself is checked again too, which costs one read per declared issue
 * and says nothing new: a miss it already reported is said once (`verifyClosed`'s marker). No
 * retries, since the close happened long before the sweep. A list that can't be read throws, so
 * the run says so by name rather than reading as nothing to check, and a list it read is
 * counted in one line, so a sweep that matched nothing says so too (kanon#1117).
 *
 * @param {string} repo
 * @param {{run?: (args: string[]) => string, verify?: typeof verifyClosed, now?: number, say?: (m: string) => void}} [io]
 * @returns {number[]} the PRs whose issues were checked
 */
export function followQueueMerges(repo, { run = gh, verify = verifyClosed, now = Date.now(), say = (m) => console.log(`  ${m}`) } = {}) {
  const since = now - FOLLOW_UP_MS;
  // search-zero: an empty answer only defers. Each run re-reads the last day's queue merges, so a
  // merge this run doesn't list is checked by a later one inside the window (kanon#1322).
  const listed = JSON.parse(run(['pr', 'list', '--repo', repo, '--state', 'merged', '--search', `merged:>=${new Date(since).toISOString()}`,
    '--limit', '100', '--json', 'number,headRefOid,mergedAt,mergedBy,closingIssuesReferences']));
  if (!Array.isArray(listed)) throw new Error(`the merged PRs could not be listed: ${JSON.stringify(listed).slice(0, 200)}`);
  const slug = (s) => String(s ?? '').replace(/^app\//, '').replace(/\[bot\]$/, '');
  const recent = listed.filter((p) => Date.parse(p?.mergedAt) >= since);
  const merger = mergerLogin();
  const ours = recent.filter((p) => slug(p?.mergedBy?.login) === merger);
  // SAID EVERY TIME, matched or not (kanon#1117). The rule above that a queue merge is recorded
  // as its enqueuer's is measured for a person and for the Merger App (kanon#1124). If GitHub ever
  // records an App's as another actor, nothing here matches, so the line names who merged the
  // rest: an empty check reads as one, not as the absence of `#n: closed` lines.
  const others = new Map();
  for (const p of recent.filter((q) => !ours.includes(q))) {
    const by = p?.mergedBy?.login || 'an unknown actor';
    others.set(by, (others.get(by) ?? 0) + 1);
  }
  const rest = others.size === 0 ? ''
    : `; the other${recent.length - ours.length === 1 ? '' : 's'} by ${[...others].map(([by, n]) => `${by} (${n})`).join(', ')}`;
  say(`${recent.length} PR${recent.length === 1 ? '' : 's'} merged in the last day, ${ours.length} as the Merger (${merger}): ${ours.length === 0 ? 'nothing to check' : `checking ${ours.map((p) => `#${p.number}`).join(', ')}`}${rest}`);
  for (const p of ours) {
    verify({ number: p.number, headSha: p.headRefOid, closing: { willClose: (p.closingIssuesReferences ?? []).map((r) => r.number) } },
      repo, (m) => say(`#${p.number}: ${m}`), { retries: 0 });
  }
  return ours.map((p) => p.number);
}

/**
 * The escalating paths, from the escalation file on the repository's default branch
 * (`K-MERGE-17`, kanon#54). `run` is `gh`, injected so the reader is testable: a 404 on the
 * contents read is "the file doesn't exist there", and any other failure is a read failure.
 * A read failure, or a malformed file, throws `DeclarationError` by name, through
 * `readEscalationFileAt`. No file, or no section, is Kanon's default (plan 0005 §5.2): only the
 * pipeline's own paths escalate, and `print` is given the line that says so.
 *
 * A HUMAN-GATED PRODUCTION PROMOTION (`K-MERGE-4`, kanon#158) is read from the adoption record
 * on the same default branch, never from a PR, so a PR that declares one is still judged
 * without it. Declared, the project's high-risk paths merge in the green zone, except each one
 * marked `always`, which still escalates (kanon#344), and `inputsAt` gives the judging inputs on
 * that branch, so a high-risk path that is also one still escalates (`escalatingPaths`). It is read only when the opt-in is declared: the default costs
 * no extra read. A record that can't be read, is malformed, or a judging-input set that can't
 * be read, throws by name: a sweep with the wrong rules would merge what a human decides.
 * `print` is given one line either way: the default, or what the declaration widened.
 * @param {string} repo
 * @param {(args: string[], opts?: object) => string} [run]
 * @param {(line: string) => void} [print]
 * @param {(branch: string) => string[]} [inputsAt] the judging inputs at a ref, read over the API
 */
export function readEscalations(repo, run = gh, print = (line) => console.log(line), inputsAt = (branch) => judgingInputs(apiReader(repo, branch))) {
  const { branch, read } = defaultBranchFile(repo, run);
  const file = readEscalationFileAt(branch, (path) => read(path));
  printDefaults('merge-gate', file, print);
  const promotion = readProductionPromotionAt(branch, (path) => read(path));
  printDefaults('merge-gate', promotion, print);
  if (promotion.gate === null) return escalatingPaths(file);
  // Only the unmarked entries are relaxed: an entry marked `always` keeps escalating, so the
  // line that names the widening counts only what it widens (kanon#344).
  const relaxed = file.paths.filter(({ always }) => !always).length;
  print(`merge-gate: the production promotion is human-gated (${promotion.gate}), as docs/qa/adoption.md on \`${branch}\` declares, so the project's ${relaxed} high-risk path${relaxed === 1 ? '' : 's'} under \`## Escalation paths\` not marked \`always\` merge${relaxed === 1 ? 's' : ''} in the green zone. The pipeline's own paths, the project's pipeline code, every high-risk path marked \`always\` and every judging input still escalate (K-MERGE-4)`);
  return escalatingPaths(file, { judgingInputs: inputsAt(branch) });
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo) {
    console.error('merge-gate: GITHUB_REPOSITORY must be set');
    process.exit(2);
  }
  const dryRun = !process.argv.includes('--apply');
  const i = process.argv.indexOf('--pr');
  const explicit = i > -1 ? [process.argv[i + 1]] : null;

  // THE ESCALATION FILE, FROM THE DEFAULT BRANCH (`K-MERGE-17`, kanon#54). Read once, before
  // any PR, and a malformed file ends the run by name: a sweep with no path rules would merge
  // PRs that touch the project's high-risk paths. A missing file or section is Kanon's default,
  // only the pipeline's own paths (plan 0005 §5.2), said in the log and in the summary. So is
  // the adoption record's production promotion (`K-MERGE-4`, kanon#158): declared human-gated,
  // it widens the zone to the project's high-risk paths, and the line saying so is in both too.
  /** @type {string[]} */
  const defaults = [];
  const escalations = readEscalations(repo, gh, (line) => { console.log(line); defaults.push(line); });

  // No --pr: sweep every open PR. This is the heartbeat's mode, and it is what makes
  // a missed event recoverable rather than terminal — the failure this pipeline
  // produces over and over is a trigger that silently did not fire.
  const numbers = explicit ?? JSON.parse(
    gh(['pr', 'list', '--repo', repo, '--state', 'open', '--limit', '100', '--json', 'number']),
  ).map((p) => String(p.number));

  const { merged, queued, escalated, waiting, released, skips, failed } = sweep(numbers, {
    consider: (n) => {
      const pr = readPr(n, repo);
      const verdict = mergeVerdict(pr, { escalations, ownRunId: process.env.GITHUB_RUN_ID || null });
      // Skips are the majority and are not findings. Printed at one line so a run is
      // still auditable, but never summarised as if something happened.
      console.log(`#${n} → ${verdict.action} (${verdict.rule}): ${verdict.why}`);
      const outcome = apply(pr, verdict, repo, { dryRun });
      return { ...verdict, outcome };
    },
  });

  // The PRs the queue has merged since, whose declared issues nothing else checks (kanon#1104).
  // The sweep's, as it is the heartbeat; a review's run on one PR leaves it to the next sweep.
  // A dry run changes nothing, and `verifyClosed` comments, so it is skipped there too.
  if (!dryRun && !explicit) {
    console.log('PRs merged in the last day as the Merger: checking their declared issues closed');
    try {
      followQueueMerges(repo);
    } catch (err) {
      const why = String(err?.stderr || err?.message || err).trim().slice(0, 300);
      console.log(`::error title=merge-gate::the merged PRs' declared issues could not be checked: ${why}`);
      failed.push(`merged PRs' declared issues — ${why}`);
    }
  }

  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [...summaryLines({ considered: numbers.length, dryRun, merged, queued, escalated, waiting, released, failed, skips }), ...defaults.map((d) => `- ${d}`)];
    execFileSync('bash', ['-c', `cat >> "$GITHUB_STEP_SUMMARY"`], { input: lines.join('\n') + '\n' });
  }

  // RED AFTER THE SWEEP, not during it. Re-thrown so the run still fails — a caught
  // error that exits 0 is a broken sweep reported as a healthy one — but only once
  // every other PR has had its verdict.
  if (failed.length) {
    throw new Error(`${failed.length} PR(s) could not be considered: ${failed.join('; ')}`);
  }
}

// Importing this module with no argv[1] must not crash (RA-1071); `isCliEntry` holds that.
// The lane stops on a register it can't read before it reads anything, as it did when the
// logins were read only at load (kanon#1396): each throws the register's own error.
if (isCliEntry(import.meta.url)) {
  mergerLogin(); implementerLogin(); reviewerLogin();
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
