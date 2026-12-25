import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { writeStub } from '../unit/helpers/stub-bin.js';
import { ESCALATE_PATHS } from './helpers/escalations.js';

const { appLogin } = await import('../../scripts/app-register.mjs');
const { IMPLEMENTER_STATUS, headerLine, markerPhase, setMarkerPhase, signed } = await import('../../scripts/lib/role-marker.mjs');
const { mergeVerdict, holdOn, readPr, ESCALATION_HEADER } = await import('../../scripts/merge-gate.mjs');
const { mergerMarker } = await import('../../scripts/lib/protocol-spellings.mjs');
const { classify, isSweepComment, MARKER } = await import('../../scripts/dispatch-sweep.mjs');
const { explorerQaComments, retroPosted, holdSaid, holdMarker } = await import('../../scripts/lead-reconcile.mjs');
const { briefPrs } = await import('../../scripts/brief-revise-recovery.mjs');
const { ineligible } = await import('../../scripts/rebase-lane.mjs');
const { reviewerVerdicts } = await import('../../scripts/incremental-review.mjs');
const { verdictOnHead } = await import('../../scripts/review-recovery.mjs');
const { agentSpokeSince } = await import('../../scripts/implement-crash.mjs');
const { byImplementer, classifyDispatch, holdReason, HELD_MARKER } = await import('../../scripts/project-digest.mjs');

/**
 * Plan 0005 steps L3 and L4: every reader in §3.3's table reads the role marker beside the
 * login, through `asRole` (`scripts/lib/role-marker.mjs`). L3 read it without requiring it;
 * L4, which puts two roles in each App, requires it.
 *
 * Each reader runs against one object authored by the role's App three ways: with the role's
 * own marker, with ANOTHER role's marker, and with none. Under L3's phase (`additive`) the
 * three read the same, the login's answer. Under L4's (`required`, shipped) the own marker
 * still gives that answer, and the other two flip, named per reader in `L4_FLIPS`. A reader
 * that stops routing through `asRole` reads the same under both phases and fails here.
 *
 * NOT IN THE TABLE, and why (§3.3): the reads of an event with no body carry no marker and stay
 * by login: the Merger's `needs:human` hold (`mergersHold`, the label's last actor), the
 * review lane's churn evidence (`reviewAttempts`, a run's actor), and the sweep's trigger
 * check (`makeSweepTriggerCheck`, a run's triggering actor).
 */

const HEAD = 'ee4530d1111111111111111111111111111111111'.slice(0, 40);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the untyped library's role names
const login = (role: string) => `${appLogin(role as any)}[bot]`;
const own = (role: string, body = 'body') => `${headerLine(role)}\n\n${body}`;
const OTHER: Record<string, string> = { Implementer: 'Lead', Reviewer: 'Merger', Merger: 'Reviewer', Lead: 'Implementer', Explorer: 'Overseer' };
const variants = (role: string, body = 'body') => ({
  own: own(role, body),
  other: own(OTHER[role]!, body),
  none: body,
});
type Variant = keyof ReturnType<typeof variants>;

/** One reader: run it with the given author body, return what it decided, as a comparable value. */
type Reader = { role: string; read: (body: string) => unknown };

const NOW = Date.parse('2026-08-23T12:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3600_000).toISOString();

/** The implementer status on the head (L4), so each reader is judged on its marker alone. */
const STAMPED = [{ context: IMPLEMENTER_STATUS, state: 'success', creator: login('Implementer') }];
const gatePr = (over: Record<string, unknown> = {}) => ({
  number: 1234, author: login('Implementer'), body: own('Implementer'), state: 'OPEN', isDraft: false,
  labels: ['agent:implement'], files: ['src/app/page.tsx'], headSha: HEAD,
  reviews: [{ state: 'APPROVED', sha: HEAD, author: login('Reviewer'), body: own('Reviewer') }],
  checks: [{ name: 'E2E (Playwright)', workflowName: 'CI', status: 'COMPLETED', conclusion: 'SUCCESS' }],
  mergeStateStatus: 'CLEAN', mergeable: 'MERGEABLE', rebaseAttempted: false,
  closing: { mergeClosesUndeclared: [], unverifiable: false }, workflowRuns: [],
  headStatuses: STAMPED,
  ...over,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a fixture of the untyped library
const verdictOf = (p: any) => {
  const v = mergeVerdict(p, { escalations: ESCALATE_PATHS, now: NOW });
  return `${v.action}:${v.rule}`;
};

const READERS: Record<string, Reader> = {
  // #312: two readers §3.3's table omitted, folded in here.
  'implement-crash: did the Implementer speak during the run (agentSpokeSince)': {
    role: 'Implementer',
    read: (body) => agentSpokeSince([{ login: appLogin('Implementer'), body, createdAt: ago(1) }], ago(2)),
  },
  'project-digest: the Implementer\'s comments, for its last word and the page it is on (byImplementer)': {
    role: 'Implementer',
    read: (body) => byImplementer({ login: login('Implementer'), body }),
  },
  'project-digest: the Implementer\'s last word (classifyDispatch)': {
    role: 'Implementer',
    read: (body) => classifyDispatch({ comments: [{ login: login('Implementer'), body: `${body}\n\nStopped: waiting on data`, createdAt: ago(2) }],
      labels: ['agent:implement'], ageDays: 9, now: new Date(NOW) }).disposition,
  },
  'merge-gate: the PR author (mergeVerdict)': {
    role: 'Implementer',
    read: (body) => verdictOf(gatePr({ body })),
  },
  'merge-gate: the Reviewer\'s verdicts (mergeVerdict)': {
    role: 'Reviewer',
    read: (body) => verdictOf(gatePr({ reviews: [{ state: 'APPROVED', sha: HEAD, author: login('Reviewer'), body }] })),
  },
  'merge-gate: the Merger\'s escalation comments (holdOn)': {
    role: 'Merger',
    read: (body) => {
      const comment = { login: login('Merger'), body: `${body.replace(/body$/, '')}${ESCALATION_HEADER}\n\n${mergerMarker('checks-failed', HEAD)}` };
      const gh = (args: string[]) => (String(args[1]).includes('/events')
        ? login('Merger')
        : JSON.stringify(comment));
      return holdOn(1, 'o/r', gh)?.escalations.length;
    },
  },
  'dispatch-sweep: the Implementer\'s comments (classify)': {
    role: 'Implementer',
    read: (body) => classify({ number: 1, title: 't', createdAt: ago(1000) },
      [{ login: login('Implementer'), createdAt: ago(300), body }], false, { now: NOW }).state,
  },
  'dispatch-sweep: the sweep\'s own comments (isSweepComment)': {
    role: 'Lead',
    // Without the sweep's MARKER, so only the login (and from L4 the role marker) can say it.
    // `classify` excludes these from the conversation, and while the Lead has its own App the
    // exclusion is invisible there (the Lead is a bot either way), so the predicate is read.
    read: (body) => isSweepComment({ login: appLogin('Lead'), body }),
  },
  'lead-reconcile: the Explorer\'s verification rounds (explorerQaComments)': {
    role: 'Explorer',
    read: (body) => explorerQaComments([{ author: { login: appLogin('Explorer') }, body: `${body}\n<!-- qa:verified -->` }]).length,
  },
  // kanon#1399: two control signals the reconciler read from any commenter.
  'lead-reconcile: the Lead\'s retro, which reads an open tracking issue as reopened (retroPosted)': {
    role: 'Lead',
    read: (body) => retroPosted([{ author: { login: appLogin('Lead') }, body: `${body}\n<!-- qa:lead-retro -->` }]),
  },
  'lead-reconcile: the Lead\'s hold comment, which says a hold once (holdSaid)': {
    role: 'Lead',
    read: (body) => holdSaid([{ author: { login: appLogin('Lead') }, body: `${body}\n${holdMarker(['why'])}` }], ['why']),
  },
  // kanon#1415: the digest's hold reason, which a person reads to decide what the hold owes them.
  'project-digest: the Lead\'s hold reason (holdReason)': {
    role: 'Lead',
    read: (body) => holdReason([{ user: { login: login('Lead') }, body: `${body}\n- why\n${HELD_MARKER}` }]),
  },
  'brief-revise-recovery: the Lead\'s brief PRs (briefPrs)': {
    role: 'Lead',
    read: (body) => briefPrs([{ state: 'OPEN', author: { login: `app/${appLogin('Lead')}` }, body, files: [{ path: 'docs/projects/p.md' }] }]).length,
  },
  'rebase-lane: the Implementer\'s PRs (ineligible)': {
    role: 'Implementer',
    read: (body) => ineligible({ state: 'OPEN', author: { login: `app/${appLogin('Implementer')}` }, body, isDraft: false, isCrossRepository: false, labels: [{ name: 'agent:implement' }], headStatuses: STAMPED }) === null,
  },
  'incremental-review: the Reviewer\'s verdicts (reviewerVerdicts)': {
    role: 'Reviewer',
    read: (body) => reviewerVerdicts([{ id: 1, user: { login: login('Reviewer') }, state: 'APPROVED', body }], appLogin('Reviewer')).length,
  },
  'review-recovery: the Reviewer\'s verdict on the head (verdictOnHead)': {
    role: 'Reviewer',
    read: (body) => verdictOnHead({ headRefOid: HEAD, reviews: [{ author: { login: login('Reviewer') }, state: 'APPROVED', body, commit: { oid: HEAD } }] }) !== null,
  },
};

/** What L4 flipped: the variants whose answer changed under `required`. The same for every reader. */
const L4_FLIPS: Variant[] = ['other', 'none'];

afterEach(() => { setMarkerPhase('required'); });

describe('plan 0005 L4: each reader of §3.3 requires the role marker beside the login', () => {
  it('ships the `required` phase (L4), not L3\'s `additive`', () => {
    expect(markerPhase()).toBe('required');
  });

  it.each(Object.entries(READERS))('%s: the own marker reads as the role, and another\'s or none does not', (_, { role, read }) => {
    const v = variants(role);
    // L3's answer, the login alone, is what the own marker still gives.
    setMarkerPhase('additive');
    const byLogin = read(v.none);
    expect(read(v.other), 'under L3 the marker changed nothing').toEqual(byLogin);
    setMarkerPhase('required');
    expect(read(v.own)).toEqual(byLogin);
    for (const flip of L4_FLIPS) expect(read(v[flip]), `${flip} flipped at L4`).not.toEqual(byLogin);
  });

  it('covers every reader §3.3 names that has a body to carry a marker', () => {
    // §3.3's ten, the #312 readers, kanon#1399's two, and kanon#1415's one.
    expect(Object.keys(READERS)).toHaveLength(16);
  });
});

describe('the Merger reads the bodies its markers ride on', () => {
  it('readPr carries the PR body and each review\'s body into the verdict', () => {
    const dir = mkdtempSync(join(tmpdir(), 'role-marker-readpr-'));
    try {
      const meta = {
        number: 1234, author: { login: login('Implementer') }, state: 'OPEN', isDraft: false,
        labels: [{ name: 'agent:implement' }], headRefOid: HEAD, statusCheckRollup: [],
        mergeStateStatus: 'CLEAN', mergeable: 'MERGEABLE', title: 't', body: own('Implementer', 'Closes #1'),
        closingIssuesReferences: [{ number: 1 }], commits: [{ messageHeadline: 'x', messageBody: '' }],
      };
      const reviews = [{ id: 1, state: 'APPROVED', commit_id: HEAD, user: { login: login('Reviewer') }, body: own('Reviewer') }];
      writeStub(join(dir, 'gh'), `#!/usr/bin/env bash
case "$*" in
  "pr view"*)           printf '%s' '${JSON.stringify(meta)}' ;;
  *"/files"*)           printf '%s\\n' 'src/a.ts' ;;
  *"/reviews"*)         printf '%s' '${JSON.stringify([reviews])}' ;;
  *"issues?per_page"*)  printf '%s' '0' ;;
  "run list"*)          printf '%s' '[]' ;;
esac
`);
      const read = readPr(1234, 'o/r', { env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } });
      expect(read.body).toBe(meta.body);
      expect(read.reviews.map((r: { body?: string }) => r.body)).toEqual([own('Reviewer')]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('plan 0005 L3: the Merger refuses a pull request that touches docs/projects/', () => {
  it('escalates it as an escalating path, whatever the adopter\'s escalation file says', () => {
    const v = mergeVerdict(gatePr({ files: ['src/app/page.tsx', 'docs/projects/42.md'] }), { escalations: ESCALATE_PATHS, now: NOW });
    expect(v.action).toBe('escalate');
    expect(v.rule).toBe('escalating-path');
    expect(v.why).toContain('`docs/projects/42.md`');
  });

  it('merges the same pull request without the brief', () => {
    expect(verdictOf(gatePr())).toBe('merge:green-zone');
  });
});

describe('the sweep\'s own comment', () => {
  it('counts by the Lead\'s login and, once required, its role marker, never by the sweep MARKER alone (kanon#1902)', () => {
    const stop = { login: 'a-human', association: 'MEMBER', createdAt: ago(50), body: 'stop' };
    const read = (body: string) => classify({ number: 1, title: 't', createdAt: ago(1000) },
      [{ login: login('Lead'), createdAt: ago(100), body }, stop], false, { now: NOW });
    const bare = `${MARKER}\nre-dispatching`;
    setMarkerPhase('additive');
    expect(read(bare)).toMatchObject({ state: 'human-held', redispatches: 1 });
    setMarkerPhase('required');
    expect(read(bare)).toMatchObject({ state: 'never-ran', redispatches: 0 });
    expect(read(signed(bare, 'Lead'))).toMatchObject({ state: 'human-held', redispatches: 1 });
    expect(read(signed(bare, 'Implementer')), 'another role of the App').toMatchObject({ redispatches: 0 });
  });
});
