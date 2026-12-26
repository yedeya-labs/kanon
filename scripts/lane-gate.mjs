// The membership gate every agent lane runs before it mints a token (`K-AGENT-45`, kanon#46).
//
// A lane starts real work only when the actor of the triggering event is a member: GitHub's
// `author_association` of `OWNER`, `MEMBER` or `COLLABORATOR`, or one of the repository's own
// agent Apps, `<slug>[bot]` for a slug on a role's row of the App register (`K-LAYOUT-6`),
// never on an `Other App` row, an App that isn't an agent (`K-AGENT-3`). On a public
// repository anyone can leave a review, and a stranger's changes-request would otherwise
// start an agent whose App token can push, with the stranger's text as its input.
//
// WHO THE ACTOR IS, per event (the `github` context of a called workflow is its caller's):
//   pull_request_review      the reviewer: `review.user` and `review.author_association`.
//   issue_comment `created`  the commenter: `comment.user` and `comment.author_association`
//                            (kanon#1649). Only the implement lane acts on it, and only on a
//                            reply to the Implementer's scope-first bail, which restarts the
//                            run. Any other `issue_comment` action is refused.
//   issues / pull_request    `labeled`: whoever applied the label, `sender`. The payload
//                            carries no association for the sender, so it is read from
//                            `GET /repos/{o}/{r}/collaborators/{login}/permission`, which needs
//                            only the Metadata read every workflow token holds.
//   pull_request `closed`    whoever merged it, `pull_request.merged_by` (else `sender`),
//                            checked like a label's sender.
//   issues `closed`          whoever closed it, `sender`, checked the same way. The reconciler
//                            ticks on it (plan 0004 step 8): an issue a merge closes is closed
//                            by whoever merged, and one closed by hand by whoever closed it.
//   pull_request `opened`    whoever opened it, `sender`, checked the same way.
//   pull_request_target      whoever set the milestone, `sender`, checked the same way. Only
//     `milestoned`           the issue backstop acts on it, and only to take the milestone off
//                            (`K-WORK-7`, kanon#1242). Setting a milestone needs triage access,
//                            so a member who did it always passes; an App outside the register
//                            is refused. The `issues` event's `milestoned` is refused.
//   pull_request_target      whoever marked the pull request ready, `sender`, checked the same
//     `ready_for_review`     way (kanon#1652). Only the review lane acts on it, and only on a pull
//                            request carrying a review label. A pull request's author can mark it
//                            ready, so an outside contributor's labelled draft is refused here:
//                            a member re-applies the label, which is judged by who applied it.
//                            The `pull_request` event's `ready_for_review` is refused.
//   issues `opened`          REFUSED, EXCEPT on a lane whose gate step sets
//                            `LANE_GATE_ISSUE_OPENED=anyone`: there it is admitted whoever
//                            opened it, with no lookup. Only the issue backstop sets it
//                            (kanon#768, Owner decision 2026-10-14): it runs no model, reads no
//                            issue text, and writes only a bucket and labels, so an outsider
//                            who opens an issue cannot steer it, and an outsider's issue gets
//                            its bucket like any other (`K-WORK-1`). The Kanon pin is still
//                            checked. tests/unit/lane-gate-run.test.ts holds that no other lane
//                            sets it, and that every other lane refuses an opened issue.
//   pull_request_target      as `pull_request`: the review lane's label trigger runs the base
//                            branch's copy of its caller, with the same payload. EXCEPT
//                            `closed`, which a lane acts on only as a MERGE (the Overseer's
//                            runtime-version trigger, kanon#423, and the rebase lane's start
//                            after a merge, kanon#484): it is judged by `pull_request.merged_by`
//                            alone, never `sender`, and a pull request closed unmerged is
//                            refused. Anyone may close their own pull request, a fork's
//                            included, and this event runs with the base's secrets. On a
//                            merge-queue merge, `merged_by` is the member who queued it.
//   workflow_run             whoever started the finished workflow,
//                            `workflow_run.triggering_actor` (else `workflow_run.actor`),
//                            checked the same way. That is a pusher only when a push started
//                            it: CI finishing on the default branch, which the merge and rebase
//                            lanes fire on. On a lane caller that a label, an opened pull
//                            request or a dispatch started (the implement and triage runs the
//                            rebase lane and the dispatch sweep's re-ask follow, the runs the
//                            Lead reconcile's re-ask follows), it is the person or App who
//                            labelled, opened or dispatched, never a pusher. With a merge
//                            queue the pusher is `github-merge-queue[bot]`, an App outside the
//                            register, so that trigger is refused (kanon#79, docs/lanes.md):
//                            the merge lane's sweep waits for its schedule. The rebase lane
//                            and the Overseer judge who merged instead, below.
//   workflow_run, merge      THE REBASE LANE AND THE OVERSEER set `LANE_GATE_WORKFLOW_RUN=merge`
//                            (kanon#1913). On a finished run that a push to the default branch
//                            started, they are judged by who merged the pull requests that push
//                            carried, never the pusher: on a merge queue that is the queue. See
//                            `mergersOf`. A direct push is no merge, and is refused, whoever made
//                            it. A run any other event started is judged as above.
//   workflow_run, review     THE REVIEW LANE sets `LANE_GATE_WORKFLOW_RUN=review-label` and
//                            is judged by whoever applied the review label on the PR, not the
//                            pusher (kanon#81). Its CI completion is a deferred label: a label
//                            added while CI runs waits for it, and on a dependency bot's PR the
//                            pusher is that bot, which is not the repository's App, so the
//                            member's request was refused. The PR is the first open one whose
//                            head is the commit (the lane's filter picks the same), and the
//                            actor is the user on the latest `labeled` event among the review
//                            labels on it now. No such PR, or no review label: refused. A
//                            fork's head is refused here first, by name, before that read.
//   release `published`      whoever published it, `sender`, checked the same way: a person by
//                            the permission lookup, an App by the register, where the Releaser
//                            that publishes a promotion is (kanon#1190). Only the release
//                            announcement acts on it. Only someone with write access, or an App
//                            the repository installed, can publish a release; a release made
//                            with the workflow token starts no run. Every other release action
//                            is refused.
//   workflow_dispatch        whoever ran it, `GITHUB_TRIGGERING_ACTOR` (else `GITHUB_ACTOR`),
//                            checked the same way. Only someone with write access can
//                            dispatch, so this cannot refuse a human today; it is checked
//                            anyway so that every path through every lane asks one question,
//                            and so that a dispatch by an App outside the register is refused.
//   schedule                 the user GitHub runs it as, `GITHUB_ACTOR`: whoever last changed
//                            the cron in the caller on the default branch, or changed the
//                            default branch itself. It has no other actor, and that user is
//                            the one GitHub holds to the schedule. Checked the same way, so a
//                            schedule set by someone who has since lost access is refused,
//                            not run on their behalf. The rebase lane's daily floor runs on it.
//                            EXCEPT the merge queue: where merges go through one, every merge
//                            changes the default branch as the queue, so GitHub runs every
//                            schedule as it, and `GITHUB_ACTOR` is then `github-merge-queue`,
//                            without the `[bot]` an App's login carries (measured on Kanon's
//                            own `main`, 2026-10-07: the run's API record names
//                            `github-merge-queue[bot]`). On a schedule alone, it is admitted:
//                            only someone with write access (a member, or an App the
//                            repository installed) can queue a merge, and a schedule runs the
//                            default branch's code, not a stranger's text. Refusing it would leave
//                            every scheduled lane skipped forever on a merge-queue repository,
//                            and the schedules are the floor the queue's refused push and
//                            CI-completion triggers fall back to (kanon#263). On every other
//                            event the queue is still an App outside the register, and refused.
//   anything else            refused: no lane acts on another event, and a lane that starts
//                            to must decide who its actor is here first.
//
// WHAT A MEMBER IS, per source of the answer:
//   a login ending `[bot]`   only the App register decides. A bot is never a collaborator,
//                            and an App the repository did not register, or registered as
//                            an `Other App`, is not its agent.
//   an association           `OWNER`, `MEMBER` or `COLLABORATOR`.
//   a permission lookup      triage access or more. On a public repository the endpoint
//                            answers `read` for ANY user, so read is not membership; and
//                            applying a label, merging and dispatching all need triage or
//                            more, so a member who did the act always passes.
//
// THE REGISTER IS READ FROM THE DEFAULT BRANCH, over the API (a filter job has no checkout),
// and only when the actor is a bot. Not from the pull request's base: a stacked pull
// request's base is another pull request's branch, which its author can write
// (`K-MERGE-17`). A missing register means no App is registered, so a bot is refused; a
// malformed one, or any failed API call, fails the step by name rather than guessing.
//
// A TRANSIENT READ IS RETRIED (kanon#1160). On #1156 `commits/<sha>/pulls` answered an empty
// body once, and the review CI's completion should have started was dropped for good, since
// nothing re-asks a failed filter. So every read the gate makes, with its parse, goes through
// `readWithRetry`: 4 attempts, waiting 1, 2 and 4 s between them. Transient is an empty body on
// any read, a truncated one on a JSON read (the parse's `SyntaxError`), a 5xx, a 429, or a 403
// for a secondary rate limit. The register and the caller are read raw, with no parse, so
// `nonEmpty` throws that `SyntaxError` for them (kanon#1206): neither file is ever really empty,
// and an empty caller read as no pin was a member's run dropped green. A truncated raw body has
// nothing to notice it, and is not retried. A 404, a 401, a plain 403 refusal and anything else
// fail at once, as before, so a register's or a caller's 404 still reads as none. When every
// attempt fails, the step still fails closed, by name, saying `after 4 attempts`. Telling the
// pull request that its review was dropped is a follow-up, a sweep that re-asks (Owner decision
// on #1160).
//
// THE CALLER'S KANON PIN IS CHECKED TOO, for a member (kanon#69): a lane run from a branch
// other than the default whose caller pins a different Kanon version than the default branch's
// caller is refused the same way. See `caller-pin.mjs`.
//
// A REFUSAL IS VISIBLE: a notice and a line in the step summary naming who was refused and
// why, and `member=false` in the step's outputs. The lane's later steps and jobs read
// `member` and skip. It exits 0, so a refused event is a skipped lane, not a red run.
//
// NODE BUILTINS ONLY: lanes run it from the action cache through `kanon-path`, in a filter
// job with no install. It calls `gh`, which GitHub's hosted runners provide.

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

import { parseAppRegister } from './app-register.mjs';
import { checkCallerPin } from './caller-pin.mjs';
import { isCliEntry } from './lib/cli-entry.mjs';

/** The `author_association` values that make a member (`K-AGENT-45`). */
export const MEMBER_ASSOCIATIONS = ['OWNER', 'MEMBER', 'COLLABORATOR'];

/** GitHub's merge queue, as `GITHUB_ACTOR` names it on a schedule, and as its login. */
export const MERGE_QUEUE_ACTOR = 'github-merge-queue';
export const MERGE_QUEUE_LOGIN = 'github-merge-queue[bot]';

/** The repository permissions, from the lookup's `user.permissions`, that make a member. */
const MEMBER_PERMISSIONS = ['admin', 'maintain', 'push', 'triage'];

/**
 * @typedef {{ login: string, association?: string, source: string, admitted?: string }} Actor
 * @typedef {{ actor: Actor } | { refuse: string }} ActorResult
 * @typedef {{ member: boolean, reason: string }} Verdict
 * @typedef {{ login?: string } | null | undefined} User
 * @typedef {{
 *   action?: string,
 *   sender?: User,
 *   review?: { user?: User, author_association?: string },
 *   comment?: { user?: User, author_association?: string },
 *   pull_request?: { merged?: boolean, merged_by?: User },
 *   workflow_run?: { event?: string, head_branch?: string | null, triggering_actor?: User, actor?: User, head_sha?: string, head_repository?: { full_name?: string } },
 *   schedule?: string,
 *   repository?: { default_branch?: string },
 * }} GitHubEvent
 */

/**
 * Who triggered the event, and where that answer came from.
 *
 * @param {string} eventName `GITHUB_EVENT_NAME`
 * @param {GitHubEvent} event the payload at `GITHUB_EVENT_PATH`
 * @param {Record<string, string | undefined>} env for `GITHUB_TRIGGERING_ACTOR` and `GITHUB_ACTOR`
 * @returns {ActorResult}
 */
export function triggeringActor(eventName, event, env) {
  /** @param {string | undefined} login @param {string} source @param {string} [association] @returns {ActorResult} */
  const found = (login, source, association) =>
    login ? { actor: { login, source, ...(association === undefined ? {} : { association }) } } : { refuse: `the ${eventName} event names no ${source}` };
  switch (eventName) {
    case 'pull_request_review':
      return found(event.review?.user?.login, 'reviewer', event.review?.author_association ?? '');
    case 'issue_comment':
      // A reply to the Implementer's scope-first bail restarts its run (kanon#1649).
      return event.action === 'created'
        ? found(event.comment?.user?.login, 'commenter', event.comment?.author_association ?? '')
        : { refuse: `the issue_comment event's \`${event.action ?? ''}\` action is not one a lane acts on` };
    case 'issues':
    case 'pull_request':
    case 'pull_request_target':
      if (event.action === 'labeled') return found(event.sender?.login, 'user who applied the label');
      if (event.action === 'opened' && eventName === 'issues' && env.LANE_GATE_ISSUE_OPENED === 'anyone') {
        // The issue backstop's exception (kanon#768, see the header): admitted, never looked up.
        return {
          actor: {
            login: event.sender?.login ?? 'someone',
            source: 'user who opened the issue',
            admitted: 'this lane admits whoever opens an issue: it runs no model, reads no issue text and writes only a bucket and labels (kanon#768, Owner decision 2026-10-14)',
          },
        };
      }
      if (eventName !== 'issues' && event.action === 'opened') return found(event.sender?.login, 'user who opened it');
      // The issue backstop takes a milestone off a pull request (`K-WORK-7`, kanon#1242).
      if (eventName === 'pull_request_target' && event.action === 'milestoned') return found(event.sender?.login, 'user who set the milestone');
      // The review lane reviews a labelled draft once it is marked ready (kanon#1652).
      if (eventName === 'pull_request_target' && event.action === 'ready_for_review') return found(event.sender?.login, 'user who marked it ready for review');
      if (event.action === 'closed') {
        // A `pull_request_target` close is acted on only as a merge, and judged by who merged it.
        if (eventName === 'pull_request_target') {
          return event.pull_request?.merged === true
            ? found(event.pull_request.merged_by?.login, 'user who merged it')
            : { refuse: 'the pull_request_target event closed a pull request without merging it, and a lane acts on that close only as a merge' };
        }
        return eventName !== 'issues' && event.pull_request?.merged_by?.login
          ? found(event.pull_request.merged_by.login, 'user who merged it')
          : found(event.sender?.login, 'user who closed it');
      }
      return { refuse: `the ${eventName} event's \`${event.action ?? ''}\` action is not one a lane acts on` };
    case 'release':
      return event.action === 'published'
        ? found(event.sender?.login, 'user who published the release')
        : { refuse: `the release event's \`${event.action ?? ''}\` action is not one a lane acts on` };
    case 'workflow_dispatch':
      return found(env.GITHUB_TRIGGERING_ACTOR || env.GITHUB_ACTOR, 'user who ran it');
    case 'workflow_run':
      return found(event.workflow_run?.triggering_actor?.login || event.workflow_run?.actor?.login, 'user who started the finished workflow');
    case 'schedule':
      // The merge queue, on a schedule alone: admitted, and named by its login (see the header).
      if (env.GITHUB_ACTOR === MERGE_QUEUE_ACTOR || env.GITHUB_ACTOR === MERGE_QUEUE_LOGIN) {
        return {
          actor: {
            login: MERGE_QUEUE_LOGIN,
            source: 'merge queue that last changed the default branch',
            admitted: 'on a schedule the merge queue is admitted, since only someone with write access (a member, or an App the repository installed) can queue the merges it makes',
          },
        };
      }
      return found(env.GITHUB_ACTOR, 'user who last changed the schedule');
    default:
      return { refuse: `no lane acts on a ${eventName || 'nameless'} event` };
  }
}

/** The labels that ask the review lane for a review (its filter reads the same three). */
export const REVIEW_LABELS = ['review:please', 'agent:triage', 'agent:implement'];

/**
 * @typedef {{ number?: number, state?: string, head?: { sha?: string }, labels?: { name?: string }[] }} PullRef
 * @typedef {{ event?: string, label?: { name?: string }, actor?: User }} IssueEvent
 */

/**
 * On a review lane's `workflow_run`, the actor is whoever applied the review label (kanon#81).
 *
 * @param {string | undefined} sha `workflow_run.head_sha`
 * @param {() => PullRef[]} pullsFor the open-or-closed PRs whose head is that commit
 * @param {(n: number) => IssueEvent[]} eventsOf the PR's issue events, oldest first
 * @param {string} [fork] `workflow_run.head_repository.full_name`, when it isn't this repository:
 *   a fork's head, which `commits/<sha>/pulls` on this repository doesn't list (kanon#368), so it
 *   is refused by name before that read rather than as a commit no pull request has
 * @returns {ActorResult}
 */
export function reviewLabeller(sha, pullsFor, eventsOf, fork) {
  if (!sha) return { refuse: 'the workflow_run event names no head commit' };
  if (fork) return { refuse: `the head ${sha.slice(0, 7)} is on a fork, ${fork}, and the review lane never runs a fork's code in a job that holds an App key` };
  const pr = pullsFor().find((p) => p.state === 'open');
  if (!pr?.number) return { refuse: `no open pull request has ${sha.slice(0, 7)} as its head` };
  const onIt = new Set((pr.labels ?? []).map((l) => l.name).filter((n) => n !== undefined && REVIEW_LABELS.includes(n)));
  if (onIt.size === 0) return { refuse: `pull request #${pr.number} carries no review label (${REVIEW_LABELS.join(', ')})` };
  const login = eventsOf(pr.number)
    .filter((e) => e.event === 'labeled' && onIt.has(e.label?.name ?? ''))
    .at(-1)?.actor?.login;
  return login
    ? { actor: { login, source: `user who applied the review label on #${pr.number}` } }
    : { refuse: `pull request #${pr.number}'s timeline names no one who applied its review label` };
}

/** The repository activity types that are a merge; a direct push is `push` or `force_push`. */
export const MERGE_ACTIVITIES = ['pr_merge', 'merge_queue_merge'];

/** The most commits `mergersOf` follows in one push: a merge queue groups at most 100 pull requests. */
export const MAX_PUSH_COMMITS = 100;

/**
 * @typedef {{ activity_type?: string, before?: string, after?: string }} Activity
 * @typedef {{ number?: number, merged_at?: string | null, merge_commit_sha?: string | null, base?: { ref?: string } }} MergedRef
 */

/**
 * On a merge-judged lane's `workflow_run`, the actors are the people and Apps who merged what the
 * push carried (kanon#1913). One queue push can carry several merges, and only its last commit has
 * runs, so judging that commit alone would admit a run another merge in the group helped cause.
 * Every merge in the push is found, and the gate admits only when each merger is a member.
 *
 * GITHUB SAYS WHETHER IT WAS A MERGE: the repository's activity names the push that left the branch
 * at this commit, its type and the commit before it. A direct push is refused by that type even when
 * its commits belong to a pull request. From the pushed commit back to the one before, along first
 * parents, each commit must resolve to a pull request merged into the default branch whose
 * `merge_commit_sha` is that commit, or a later one of this push (a rebase merge leaves several
 * commits, and names the last). Anything unresolved refuses the whole push.
 *
 * @param {{ head_sha?: string, head_branch?: string | null }} run the finished run
 * @param {string | undefined} defaultBranch
 * @param {{
 *   activities: (settled: (found: Activity[]) => boolean) => Activity[],
 *   pullsFor: (sha: string, settled: (found: MergedRef[]) => boolean) => MergedRef[],
 *   parentOf: (sha: string) => string | undefined,
 *   mergedBy: (n: number) => string | undefined,
 * }} reads the branch's activity, newest first; the pull requests of a commit; its first parent;
 *   and who merged a pull request. `settled` says whether an answer is the one waited for: GitHub
 *   may list a push or its pull request a moment late, so the first two read again until it is
 * @returns {{ actors: Actor[] } | { refuse: string }} the last merge first
 */
export function mergersOf({ head_sha: head, head_branch: branch }, defaultBranch, { activities, pullsFor, parentOf, mergedBy }) {
  if (!head) return { refuse: 'the workflow_run event names no head commit' };
  if (!defaultBranch) return { refuse: 'the event names no default branch' };
  if (branch !== defaultBranch) return { refuse: `the finished run was on a push to \`${branch ?? ''}\`, not to the default branch \`${defaultBranch}\`` };
  const short = (/** @type {string} */ sha) => sha.slice(0, 7);
  const isIt = (/** @type {Activity} */ a) => a.after === head;
  const push = activities((found) => found.some(isIt)).find(isIt);
  if (!push) return { refuse: `GitHub's activity for \`${defaultBranch}\` lists no push that left it at ${short(head)}, so whether it was a merge is unknown` };
  if (!MERGE_ACTIVITIES.includes(push.activity_type ?? '')) return { refuse: `${short(head)} reached \`${defaultBranch}\` by a direct push (\`${push.activity_type ?? ''}\`), not a merge` };
  /** @type {Set<string>} */
  const seen = new Set();
  /** @type {Map<number, Actor>} */
  const mergers = new Map();
  for (let sha = head; sha !== push.before;) {
    if (seen.size >= MAX_PUSH_COMMITS) return { refuse: `the push of ${short(head)} carries more than ${MAX_PUSH_COMMITS} commits, so not every merge in it was read` };
    seen.add(sha);
    const isMerge = (/** @type {MergedRef} */ p) => Boolean(p.number && p.merged_at) && p.base?.ref === defaultBranch && seen.has(p.merge_commit_sha ?? '');
    const pr = pullsFor(sha, (found) => found.some(isMerge)).find(isMerge);
    if (!pr?.number) return { refuse: `${short(sha)} resolves to no pull request merged into \`${defaultBranch}\`` };
    if (!mergers.has(pr.number)) {
      const login = mergedBy(pr.number);
      if (!login) return { refuse: `pull request #${pr.number} names no one who merged it` };
      mergers.set(pr.number, { login, source: `user who merged #${pr.number}` });
    }
    const parent = parentOf(sha);
    if (!parent) return { refuse: `${short(sha)} has no parent, so the push it belongs to could not be followed` };
    sha = parent;
  }
  return mergers.size ? { actors: [...mergers.values()] } : { refuse: `the push of ${short(head)} carries no commit` };
}

/**
 * Is the actor a member?
 *
 * @param {Actor} actor
 * @param {{
 *   registeredApps: () => Map<string, string>,
 *   permissionOf: (login: string) => { permissions?: Record<string, boolean>, role_name?: string },
 * }} lookups the register (role → slug) and the permission lookup, each called only when needed
 * @returns {Verdict}
 */
export function decide(actor, { registeredApps, permissionOf }) {
  if (actor.admitted) return { member: true, reason: actor.admitted };
  const bot = /^(.+)\[bot\]$/.exec(actor.login);
  if (bot) {
    const slug = bot[1];
    // Since plan 0005's L4 several roles share one App's slug (§3.4): name them all. An App that
    // isn't an agent has an `Other App` row (K-AGENT-3), which `parseAppRegister` leaves out of the
    // map, so it is refused here as an App the register doesn't name ([REG-3], issue #990).
    const roles = [...registeredApps()].filter(([, s]) => s === slug).map(([r]) => r);
    const role = roles.length ? roles.join(', ') : undefined;
    return role
      ? { member: true, reason: `it is the repository's ${role} App in the App register` }
      : { member: false, reason: `it is an App that is not in the App register (docs/qa/agent-identities.md on the default branch)` };
  }
  if (actor.association !== undefined) {
    return MEMBER_ASSOCIATIONS.includes(actor.association)
      ? { member: true, reason: `its author_association is ${actor.association}` }
      : { member: false, reason: `its author_association is ${actor.association || 'empty'}, not ${MEMBER_ASSOCIATIONS.join(', ')}` };
  }
  const { permissions = {}, role_name: roleName = '' } = permissionOf(actor.login);
  const held = MEMBER_PERMISSIONS.find((p) => permissions[p] === true);
  return held
    ? { member: true, reason: `it has ${roleName || held} access to the repository` }
    : { member: false, reason: `it has ${roleName || 'no'} access to the repository; a member has triage or more` };
}

/** `gh api …`, or throw with what `gh` said. @param {string[]} args @returns {string} */
const ghApi = (args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** @param {unknown} e @returns {string} */
const stderrOf = (e) => {
  const err = /** @type {{ stderr?: string | Buffer, message?: string }} */ (e);
  return String(err.stderr || err.message || e).trim();
};

/** How many times the gate tries a read before it fails closed (kanon#1160). */
export const READ_ATTEMPTS = 4;

/** Block for `ms`: `main` is synchronous, and the gate has Node's builtins alone. @param {number} ms */
const sleepSync = (ms) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/**
 * Is a failed read worth another try? An empty or truncated body (the parse's `SyntaxError`), a
 * 5xx, a 429, or a 403 for a secondary rate limit. A refusal, a 404 and anything else are not.
 *
 * @param {unknown} e
 * @returns {boolean}
 */
export function isTransient(e) {
  if (e instanceof SyntaxError) return true;
  const said = stderrOf(e);
  return /\bHTTP (5\d\d|429)\b/.test(said) || (/\bHTTP 403\b/.test(said) && /secondary rate limit|abuse/i.test(said));
}

/**
 * `read()`, again after a transient failure, waiting 1, 2, then 4 s. A failure that isn't
 * transient is thrown as it came; when every attempt fails, the last failure is thrown with the
 * number of attempts on it, for `afterAttempts`.
 *
 * @template T
 * @param {() => T} read the read and its parse, together: the parse is what throws on an empty body
 * @param {{ attempts?: number, sleep?: (ms: number) => void }} [options]
 * @returns {T}
 */
export function readWithRetry(read, { attempts = READ_ATTEMPTS, sleep = sleepSync } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return read();
    } catch (e) {
      if (!isTransient(e)) throw e;
      if (attempt >= attempts) throw Object.assign(new Error(stderrOf(e)), { attempts: attempt });
      sleep(1000 * 2 ** (attempt - 1));
    }
  }
}

/**
 * A raw read's body, or the `SyntaxError` `isTransient` retries when it is empty (kanon#1206).
 *
 * @param {string} text
 * @param {string} what the file, for the message
 * @returns {string}
 */
const nonEmpty = (text, what) => {
  if (text.trim() === '') throw new SyntaxError(`empty body for ${what}`);
  return text;
};

/** ` after N attempts` for a read `readWithRetry` gave up on, else nothing. @param {unknown} e @returns {string} */
const afterAttempts = (e) => {
  const n = /** @type {{ attempts?: number }} */ (e).attempts;
  return n && n > 1 ? ` after ${n} attempts` : '';
};

/**
 * Run the gate for this job's event, and write its outputs and summary.
 *
 * @param {Record<string, string | undefined>} [env]
 * @param {{ sleep?: (ms: number) => void }} [options] the retry's wait, which a test records instead
 * @returns {number}
 */
export function main(env = process.env, { sleep = sleepSync } = {}) {
  /** @template T @param {() => T} read @returns {T} */
  const retried = (read) => readWithRetry(read, { sleep });
  const repo = env.GITHUB_REPOSITORY;
  if (!repo) {
    console.error('lane-gate: GITHUB_REPOSITORY must be set; the runner sets it, and the gate never guesses a repository');
    return 2;
  }
  const eventName = env.GITHUB_EVENT_NAME ?? '';
  /** @type {GitHubEvent} */
  let event = {};
  if (env.GITHUB_EVENT_PATH) event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, 'utf8'));

  /** @param {string} name @param {string} value */
  const output = (name, value) => env.GITHUB_OUTPUT && appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
  /** @param {string} line */
  const summary = (line) => env.GITHUB_STEP_SUMMARY && appendFileSync(env.GITHUB_STEP_SUMMARY, `${line}\n`);
  /** @param {string} line */
  const refuse = (line) => {
    output('member', 'false');
    console.log(`::notice title=Membership gate::${line}`);
    summary(`**Membership gate: refused.** ${line} This lane acts only on members' work (K-AGENT-45).`);
  };

  // A pure read of the payload, except on the review lane's `workflow_run`, which asks the API
  // who applied the review label, and on a merge-judged lane's, which asks it who merged. A failed
  // read fails the step by name, as the lookups below do.
  /** @type {{ actors: Actor[] } | { refuse: string }} */
  let who;
  if (eventName === 'workflow_run' && env.LANE_GATE_WORKFLOW_RUN === 'review-label') {
    const wr = event.workflow_run ?? {};
    const headRepo = wr.head_repository?.full_name;
    try {
      const labeller = reviewLabeller(
        wr.head_sha,
        () => retried(() => JSON.parse(ghApi([`repos/${repo}/commits/${wr.head_sha}/pulls`]))),
        (n) => retried(() => JSON.parse(ghApi(['--paginate', '--slurp', `repos/${repo}/issues/${n}/events?per_page=100`]))).flat(),
        headRepo && headRepo.toLowerCase() !== repo.toLowerCase() ? headRepo : undefined,
      );
      who = 'refuse' in labeller ? labeller : { actors: [labeller.actor] };
    } catch (e) {
      console.log(`::error title=Membership gate::could not read who applied the review label for ${wr.head_sha ?? 'the head'} on ${repo}${afterAttempts(e)}: ${stderrOf(e)}`);
      return 1;
    }
  } else if (eventName === 'workflow_run' && env.LANE_GATE_WORKFLOW_RUN === 'merge' && event.workflow_run?.event === 'push') {
    const wr = event.workflow_run;
    const branch = event.repository?.default_branch;
    /**
     * A list, read again while it isn't the one waited for, then taken as it is.
     * @template T @param {string[]} args @param {(found: T[]) => boolean} settled @returns {T[]}
     */
    const settle = (args, settled) => {
      for (let attempt = 1; ; attempt++) {
        const found = /** @type {T[]} */ (retried(() => JSON.parse(ghApi(args))));
        if (settled(found) || attempt >= READ_ATTEMPTS) return found;
        sleep(1000 * 2 ** (attempt - 1));
      }
    };
    try {
      who = mergersOf(wr, branch, {
        activities: (settled) => settle([`repos/${repo}/activity?ref=${encodeURIComponent(`refs/heads/${branch}`)}&per_page=100`], settled),
        pullsFor: (sha, settled) => settle([`repos/${repo}/commits/${sha}/pulls`], settled),
        parentOf: (sha) => retried(() => JSON.parse(ghApi([`repos/${repo}/git/commits/${sha}`]))).parents?.[0]?.sha,
        mergedBy: (n) => retried(() => JSON.parse(ghApi([`repos/${repo}/pulls/${n}`]))).merged_by?.login,
      });
    } catch (e) {
      console.log(`::error title=Membership gate::could not read who merged ${wr.head_sha ?? 'the head'} on ${repo}${afterAttempts(e)}, so nothing was admitted: ${stderrOf(e)}`);
      return 1;
    }
  } else {
    const one = triggeringActor(eventName, event, env);
    who = 'refuse' in one ? one : { actors: [one.actor] };
  }
  if ('refuse' in who) {
    output('actor', '');
    refuse(`Refused because ${who.refuse}.`);
    return 0;
  }
  try {
    /** @type {Map<string, string> | undefined} */
    let register;
    const lookups = {
      registeredApps: () => {
        if (register) return register;
        let text;
        try {
          text = retried(() => nonEmpty(ghApi([`repos/${repo}/contents/docs/qa/agent-identities.md`, '-H', 'Accept: application/vnd.github.raw']), 'the App register'));
        } catch (e) {
          if (/\b404\b/.test(stderrOf(e))) return new Map();
          throw new Error(`could not read the App register from the default branch of ${repo}${afterAttempts(e)}: ${stderrOf(e)}`);
        }
        register = parseAppRegister(text);
        return register;
      },
      permissionOf: (/** @type {string} */ login) => {
        try {
          return retried(() => JSON.parse(ghApi([`repos/${repo}/collaborators/${encodeURIComponent(login)}/permission`, '--jq', '{permissions: .user.permissions, role_name}'])));
        } catch (e) {
          throw new Error(`could not read ${login}'s permission on ${repo}${afterAttempts(e)}: ${stderrOf(e)}`);
        }
      },
    };
    // Every actor must be a member: a push that carried several merges has several (kanon#1913).
    const judged = who.actors.map((a) => ({ actor: a, verdict: decide(a, lookups) }));
    const { actor, verdict } = /** @type {typeof judged[number]} */ (judged.find((j) => !j.verdict.member) ?? judged[0]);
    output('actor', actor.login);
    if (verdict.member) {
      // THE CALLER'S KANON PIN (kanon#69): a lane run from a branch other than the default runs
      // the version the default branch pins, or not at all. Checked for members only, so a
      // refused stranger costs no read. `scripts/caller-pin.mjs` says when and why.
      const pin = checkCallerPin(
        { workflowRef: env.GITHUB_WORKFLOW_REF, workflowSha: env.GITHUB_WORKFLOW_SHA, repo, defaultBranch: event.repository?.default_branch },
        (path, ref) => {
          try {
            return retried(() => nonEmpty(ghApi([`repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`, '-H', 'Accept: application/vnd.github.raw']), `${path} at ${ref}`));
          } catch (e) {
            if (/\b404\b/.test(stderrOf(e))) return null;
            throw new Error(`could not read the caller ${path} at ${ref} on ${repo}${afterAttempts(e)}: ${stderrOf(e)}`);
          }
        },
      );
      if (!pin.ok) {
        output('member', 'false');
        console.log(`::notice title=Kanon pin::Refused because ${pin.reason}.`);
        summary(`**Kanon pin: refused.** ${actor.login} is a member, but ${pin.reason}. Run it from the default branch, or merge the pin there first.`);
        return 0;
      }
      output('member', 'true');
      for (const { actor: a, verdict: v } of judged) {
        console.log(`→ ${a.login}, the ${a.source}, is a member: ${v.reason}`);
        summary(`Membership gate: ${a.login}, the ${a.source}, is a member (${v.reason}).`);
      }
    } else {
      const group = judged.length > 1 ? ` The push carried ${judged.length} merges, and the lane runs only when a member made each.` : '';
      refuse(`Refused ${actor.login}, the ${actor.source} of this ${eventName} event: ${verdict.reason}.${group}`);
    }
    return 0;
  } catch (e) {
    console.log(`::error title=Membership gate::${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

if (isCliEntry(import.meta.url)) {
  process.exitCode = main();
}
