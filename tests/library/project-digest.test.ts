import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ADOPTER, ROOT } from './helpers/adopter.js';
import { SPAWNS } from '../unit/helpers/spawns.js';
const {
  BAIL_RE,
  BRIEF_DIR,
  QUIET_AFTER_DAYS,
  closesIssue,
  briefTitle,
  buildMessage,
  narrativeMissing,
  classifyDispatch,
  classifyProject,
  readBrief,
  readBriefs,
  renderMember,
  renderProject,
  holdReason,
  holdReasonOf,
  dispatchCommentsOf,
  memberHitsOf,
  openPullsOf,
  membersOf,
  stopReason,
  HELD_MARKER,
  STOPPED,
  isStopped,
  projectSection,
  dryRunReport,
} = await import('../../scripts/project-digest.mjs');
const { validate, measure, renderText, LIMITS } = await import('../../scripts/lib/notify-contract.mjs');
const { payload: slackPayload } = await import('../../actions/notify/slack/slack.mjs');
const { headerLine, signed } = await import('../../scripts/lib/role-marker.mjs');
const { appLogin } = await import('../../scripts/app-register.mjs');
/** A comment as the REST API returns it, by the Lead's App and signed with the Lead's role marker. */
const byLeadApp = (body: string) => ({ user: { login: `${appLogin('Lead')}[bot]` }, body: signed(body, 'Lead') });
const { CONFLICT_SHORT } = await import('../../scripts/conflict-state.mjs');
const { SEARCH_READS } = await import('../../scripts/lib/search.mjs');
const { agentLogin, classify: sweepClassify, LANES } = await import('../../scripts/dispatch-sweep.mjs');
const AGENT_LOGIN = agentLogin();
const reconciler = await import('../../scripts/lead-reconcile.mjs');
const closure = await import('../../scripts/project-closure.mjs');
const { carriedOut: reconcilerCarriedOut, openGatingWork, parseProposed, renderHoldComment } = await import('../../scripts/lead-reconcile.mjs');

/**
 * RA-1438 — the daily project digest. Moved from the reference adopter with the digest's lane
 * (plan 0004 step 10). The adopter keeps the case that holds its own on-demand skill to this
 * script; the lane's own wiring is tested in `tests/unit/digest-lanes.test.ts`.
 *
 * The defect this digest exists to prevent is a HUMAN one: RA-1305 bailed awaiting
 * a decision and sat for three days. So the tests that matter are not about
 * formatting, they are about the two derivations that decide whether the post
 * sends the reader to the right action:
 *
 *   1. bail vs stall — opposite responses, identical labels and PR state;
 *   2. unfiled vs active vs complete — all three are facts about the project
 *      alone. There used to be a fourth, `starved`, derived from the project's
 *      POSITION relative to its neighbours; RA-1483 deleted the pick rule it read
 *      and RA-1490 deleted the classification.
 *
 * Getting either backwards is worse than posting nothing, so both are pinned.
 */

const member = (over = {}) => ({
  number: 1305,
  title: 'Delete the Authorize.net gateway',
  url: 'https://github.com/o/r/issues/1305',
  state: 'OPEN',
  ageDays: 3,
  waitedDays: 3,
  disposition: 'bail',
  ...over,
});

const NOW = new Date('2026-09-02T12:00:00Z');
/** The Implementer's login, as the API returns it — with the `[bot]` suffix. */
const IMPL = `${AGENT_LOGIN}[bot]`;
/** A comment the way the API returns it, oldest first — by default the Implementer's. */
// The Implementer's own comments open with its persona header (plan 0005 §3.3), which the
// digest's readers require beside the login since L4.
const c = (body: string, createdAt = '2026-09-02T12:00:00Z', login: string = IMPL) =>
  ({ login, body: login === IMPL ? signed(body, 'Implementer') : body, createdAt });
/** A human's comment. */
const h = (body: string, createdAt = '2026-09-02T12:00:00Z') => c(body, createdAt, 'maintainer');
const BAIL = '## SCOPE-FIRST BAIL — credential change. Plan below; label kept; no PR opened.';

describe('readBrief — the digest counts what the reconciler would file (cleanup round 5)', () => {
  const D = '## 5. Decomposition\n';

  it('counts `### Issue X —` items in the decomposition, two-character keys included', () => {
    expect(readBrief(`${D}### Issue A — one\n### Issue A2 — two\n`).proposed).toBe(2);
  });

  it('does not count prose headings, or deeper headings beneath an item', () => {
    // 961.md really has `### The class, and the evidence that it is one class`.
    expect(readBrief('### The class, and the evidence that it is one\n' +
      `${D}### Issue A — real\n#### Issue A.1 — detail\n`).proposed).toBe(1);
  });

  it('handles a brief that decomposes into nothing', () => {
    expect(readBrief('# A brief\n## 1. Scope\n').proposed).toBe(0);
  });

  // THE DISAGREEMENTS THE OLD WHOLE-FILE COUNT HAD. Each of these read as one size in the
  // "unfiled" line and the fallback denominator and another in the closure join.
  it.each([
    ['an item heading OUTSIDE the decomposition', `### Issue Z — in the rationale\n${D}### Issue A — real\n`],
    ['an item heading with the wrong separator', `${D}### Issue A — real\n### Issue B: not taken\n`],
    ['item headings with no decomposition section at all', '### Issue A — one\n### Issue B — two\n'],
  ])('%s: `proposed` is exactly the parse the closure join uses', (_why, md) => {
    const { proposed, briefItems } = readBrief(md);
    expect(briefItems).toEqual(parseProposed(md));
    expect(proposed).toBe(parseProposed(md).length);
  });
});

describe('ONE brief grammar, ONE closure rule — the digest and the reconciler share them', () => {
  // Identity, not equality: the same function object, so there is no second copy that
  // could drift, and the reconciler re-exports rather than re-defines.
  it.each(['parseProposed', 'openGatingWork', 'carriedOut', 'itemSatisfied', 'declaresMembership'] as const)(
    '`%s` is the shared module\'s own function in the reconciler', (name) => {
      expect(typeof closure[name]).toBe('function');
      expect(reconciler[name]).toBe(closure[name]);
    });

  it('the digest imports them from the shared module and keeps no grammar of its own', () => {
    const src = readFileSync(join(ROOT, 'scripts/project-digest.mjs'), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toMatch(/import \{[^}]*\bparseProposed\b[^}]*\} from '\.\/project-closure\.mjs'/);
    // Not the reconciler: importing it pulls its CLI's top level into the digest job.
    expect(code).not.toMatch(/from '[^']*lead-reconcile\.mjs'/);
    // No second reader of item headings — the old `countProposed` regex, or any other.
    expect(code).not.toMatch(/Issue \[A-Z/);
    expect(code).not.toMatch(/\bcountProposed\b/);
  });

  it('the shared module is pure — it imports nothing', () => {
    const src = readFileSync(join(ROOT, 'scripts/project-closure.mjs'), 'utf8');
    // Any static import, re-export-from, or dynamic import — a re-export from the reconciler
    // would load its CLI top level into the digest just as surely as an import.
    expect(src).not.toMatch(/^\s*import\b/m);
    expect(src).not.toMatch(/\bfrom\s*['"]/);
    expect(src).not.toMatch(/\bimport\s*\(/);
    expect(src).not.toMatch(/\brequire\s*\(/);
  });
});

describe('membersOf — membership by the reconciler\'s position rule (kanon#174)', () => {
  const marker = '<!-- qa:project 12 -->';
  const hit = (number: number, body: string) => ({ number, body });

  it('counts an issue whose LAST non-empty line is the marker', () => {
    expect(membersOf([hit(1, `Part of #12.\n\n${marker}\n\n`)], 12).map((i: { number: number }) => i.number)).toEqual([1]);
  });

  it('does not count a body that QUOTES the marker mid-body, which the reconciler does not either', () => {
    const quote = hit(2, `The filer appends \`${marker}\` as the last line.\n${marker}\nMore prose after it.`);
    expect(membersOf([quote], 12)).toEqual([]);
    expect(reconciler.declaresMembership(quote.body, 12)).toBe(false);
  });

  it('does not count another project\'s marker, or a spacing variant the reconciler rejects', () => {
    expect(membersOf([hit(3, '<!-- qa:project 120 -->'), hit(4, '<!--qa:project 12-->')], 12)).toEqual([]);
  });

  it('the I/O path selects members with it, and keeps no marker regex of its own', () => {
    const src = readFileSync(join(ROOT, 'scripts/project-digest.mjs'), 'utf8');
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).toMatch(/const members = membersOf\(hits, b\.number\);/);
    expect(code).not.toMatch(/<!--[^`'"]*qa:project/);
  });
});

describe('briefTitle', () => {
  it('strips the "Project brief —" boilerplate', () => {
    expect(briefTitle('# Project brief — make the credential surfaces safe', 'x'))
      .toBe('make the credential surfaces safe');
  });

  it('strips the "Project #N —" form', () => {
    expect(briefTitle('# Project #961 — close the order-settlement class', 'x'))
      .toBe('close the order-settlement class');
  });

  it('falls back to the tracking issue title when there is no H1', () => {
    expect(briefTitle('no heading here', 'Fallback')).toBe('Fallback');
  });
});

describe('classifyDispatch — the classification the digest must not get wrong', () => {
  const d = (over = {}) => classifyDispatch({ now: NOW, ...over });

  it('reads a scope-first bail as awaiting a DECISION, not as a stall', () => {
    expect(d({ comments: [c(BAIL)], hasPr: false, ageDays: 99 }).disposition).toBe('bail');
  });

  it('does not let age alone turn a bail into a stall', () => {
    expect(d({ comments: [c(BAIL)], hasPr: false, ageDays: 365 }).disposition).not.toBe('stall');
  });

  it('reads an answered bail as awaiting a RE-DISPATCH, not another decision', () => {
    const comments = [c(BAIL, '2026-08-30T20:10:00Z'), h('AUTHORISED — proceed.')];
    expect(d({ comments, hasPr: false, ageDays: 3 }).disposition).toBe('authorised');
  });

  it('reads silence past the quiet threshold as a stall', () => {
    expect(d({ comments: [], hasPr: false, ageDays: QUIET_AFTER_DAYS }).disposition).toBe('stall');
  });

  it('does not call a fresh dispatch a stall', () => {
    expect(d({ comments: [], hasPr: false, ageDays: 0 }).disposition).toBe('dispatched');
  });

  it('an open PR that CLOSES the issue outranks everything — it is being built', () => {
    expect(d({ comments: [c(BAIL)], hasPr: true, ageDays: 99 }).disposition).toBe('building');
  });

  // kanon#179 — authorship decides, not the keyword.
  it('an Implementer stop WITHOUT `SCOPE-FIRST BAIL` awaits a human, naming its heading — not a stall', () => {
    const stop = '## Stopped: the data precondition is still unmet — no code change made\n\nDetails…';
    const v = d({ comments: [c(stop, '2026-08-30T00:00:00Z')], ageDays: 3 });
    expect(v.disposition).toBe('bail');
    expect(v.reason).toBe('stopped: “Stopped: the data precondition is still unmet — no code change made”');
    expect(v.waitedDays).toBe(3);
  });

  it('a fresh Implementer stop awaits a human too — the sweep\'s 48h is patience, not a run', () => {
    expect(d({ comments: [c('Stopping without a PR — this is the dispatch the brief predicted')], ageDays: 0 }).disposition).toBe('bail');
    // A human who spoke before the FIRST run was not answering it.
    expect(d({ comments: [h('context for whoever builds this'), c('Stopped: needs data')], ageDays: 0 }).disposition).toBe('bail');
  });

  it('a member with NO Implementer comment is still a stall — a human quoting the bail phrase is not a bail', () => {
    expect(d({ comments: [], ageDays: 9 }).disposition).toBe('stall');
    expect(d({ comments: [h('quoting the scope-first bail above')], ageDays: 9 }).disposition).toBe('stall');
    // The crash job's marker is the workflow's, not the Implementer's: still never ran.
    expect(d({ comments: [c('<!-- qa:implement-crash -->', undefined, 'github-actions[bot]')], ageDays: 9 }).disposition).toBe('stall');
  });

  it('labels a stop `scope-first bail` only when it says so', () => {
    expect(d({ comments: [c(BAIL)], ageDays: 1 }).reason).toBe('scope-first bail');
    // Kanon text (plan 0011 §3.1): `<`, `>` and `&` are characters, which each hook escapes for its
    // system; a markup character is escaped with `literal`, so the stop's words arrive as written.
    expect(stopReason('<!-- marker -->\n**Blocked** on <prod> & data')).toBe('stopped: “Blocked on <prod> & data”');
    expect(stopReason('## Run `migrate` on [prod]_db')).toBe('stopped: “Run \\`migrate\\` on \\[prod]\\_db”');
    expect(stopReason('')).toBe('stopped');
    // The persona header the Implementer's comments open with (plan 0005 §3.3) is not the stop.
    expect(stopReason('**Implementer** <!-- kanon:role=implementer -->\n\n**Blocked** on <prod> & data')).toBe('stopped: “Blocked on <prod> & data”');
    expect(stopReason('**The Builder (Implementer)** <!-- kanon:role=implementer -->\n\n## Waiting on the schema\nmore')).toBe('stopped: “Waiting on the schema”');
    expect(stopReason('**Implementer** <!-- kanon:role=implementer -->')).toBe('stopped');
  });

  it('a human parked with `qa:needs-info` reads as awaiting an answer; a reply to the sweep as held', () => {
    expect(d({ comments: [c(BAIL), h('built by hand')], labels: ['agent:implement', 'qa:needs-info'], ageDays: 2 }).disposition).toBe('needs-info');
    const sweep = { login: 'example-lead[bot]', body: signed('<!-- qa:dispatch-sweep -->\nRe-dispatching.', 'Lead'), createdAt: '2026-09-01T00:00:00Z' };
    expect(d({ comments: [c(BAIL, '2026-08-30T00:00:00Z'), sweep, h('stop, this needs design', '2026-09-01T06:00:00Z')], ageDays: 2 }).disposition).toBe('human-held');
  });

  // kanon#1657: an issue the sweep holds for a person's decision is never called a stalled dispatch.
  it('a member labelled decision:needed reads as awaiting a decision, never as a stall', () => {
    const r = d({ comments: [], labels: ['agent:implement', 'decision:needed'], ageDays: 30 });
    expect(r.disposition).toBe('decision-held');
    expect(STOPPED.has('decision-held')).toBe(true);
    // Without the label the same silent, old member is the stall it was.
    expect(d({ comments: [], labels: ['agent:implement'], ageDays: 30 }).disposition).toBe('stall');
  });

  it('out of re-dispatches: an answered stop stays authorised, silence stays a stall', () => {
    const sweep = (at: string) => ({ login: 'example-lead[bot]', body: signed('<!-- qa:dispatch-sweep -->', 'Lead'), createdAt: at });
    const spent = [sweep('2026-08-27T00:00:00Z'), sweep('2026-08-29T00:00:00Z')];
    expect(d({ comments: [c(BAIL, '2026-08-25T00:00:00Z'), h('go', '2026-08-26T00:00:00Z'), ...spent], ageDays: 4 }).disposition).toBe('authorised');
    expect(d({ comments: spent, ageDays: 4 }).disposition).toBe('stall');
  });

  it('the I/O path hands classifyDispatch the member\'s labels, so a park is seen', () => {
    const src = readFileSync(join(ROOT, 'scripts/project-digest.mjs'), 'utf8');
    expect(src).toMatch(/\.\.\.classifyDispatch\(\{ comments, labels, hasPr,/);
  });

  it('the digest and the dispatch sweep cannot disagree — one state per issue (parity)', () => {
    // Every digest disposition is a function of the sweep's state for the same comments.
    const expected: Record<string, string[]> = {
      'never-ran': ['stall', 'dispatched'], 'answered': ['authorised'], 'awaiting-human': ['bail'],
      'in-flight': ['bail', 'authorised'], 'human-held': ['human-held'], 'parked': ['needs-info'], 'decision-held': ['decision-held'],
      'exhausted': ['authorised', 'stall', 'dispatched'],
    };
    const shapes = [
      [], [c(BAIL)], [c(BAIL, '2026-08-20T00:00:00Z')], [c(BAIL), h('go')], [h('hello')],
      [c('Stopped.'), h('ok'), c('Stopped again.')],
      // Stops the Implementer's App left unmarked, which the sweep still re-dispatches (kanon#393).
      [{ login: IMPL, body: 'Stopping: this needs design.', createdAt: '2026-08-20T00:00:00Z' }],
      [c(BAIL, '2026-08-20T00:00:00Z'), { login: IMPL, body: 'Stopping: this needs design.', createdAt: '2026-08-25T00:00:00Z' }],
    ];
    for (const comments of shapes) {
      for (const labels of [['agent:implement'], ['agent:implement', 'qa:needs-info'], ['agent:implement', 'decision:needed']]) {
        const sweep = sweepClassify({ labels: labels.map((name) => ({ name })) }, comments, false, { now: NOW.getTime(), lane: LANES[0] });
        expect(expected[sweep.state], `${sweep.state} for ${JSON.stringify(comments)}`)
          .toContain(d({ comments, labels, ageDays: 2 }).disposition);
      }
    }
  });

  it("BAIL_RE matches agent-implement.yml's marker as the prompt spells it", () => {
    // Guards the coupling: the workflow prompt says "SCOPE-FIRST BAIL", and if
    // that wording changes this regex must change with it.
    expect(readFileSync(join(ROOT, '.github/workflows/agent-implement.yml'), 'utf8')).toMatch(BAIL_RE);
  });

  // kanon#1669: the narrative prompt names the third cause the digest's member line already does.
  it('the narrative prompt names a decision hold as a third cause of an implement issue with no PR', () => {
    const flat = readFileSync(join(ROOT, '.github/workflows/agent-project-digest.yml'), 'utf8').replace(/\s+/g, ' ');
    expect(flat).toContain('with no PR has three causes that look identical and need different responses');
    expect(flat).toContain('a DECISION HOLD — the issue also carries `decision:needed`');
    expect(flat).not.toMatch(/has two causes that look identical/);
    // The prompt quotes the member line's own words, which the digest renders.
    expect(flat).toContain('its digest line says "awaiting a decision"');
    expect(renderMember(member({ disposition: 'decision-held' }))).toContain('awaiting a decision');
  });

  // ---- RA-1443 review, finding 2 --------------------------------------------
  it('A BAIL NEVER CLEARS A BAIL — a re-dispatch that bails again still wants a decision', () => {
    // The failure this pins: keying off the FIRST bail made the second bail look
    // answered by the first one's reply, and the issue went silent while still
    // unambiguously awaiting a decision.
    const comments = [c(BAIL, '2026-08-25T10:00:00Z'), h('AUTHORISED'), c(BAIL, '2026-08-30T20:10:00Z')];
    expect(d({ comments, ageDays: 3 }).disposition).toBe('bail');
  });

  it('clears a bail only with a comment that is not itself a bail', () => {
    const twoBails = [c(BAIL, '2026-08-25T10:00:00Z'), c(BAIL, '2026-08-30T20:10:00Z')];
    expect(d({ comments: twoBails, ageDays: 3 }).disposition).toBe('bail');
    expect(d({ comments: [...twoBails, h('go ahead')], ageDays: 3 }).disposition).toBe('authorised');
  });

  it("reproduces RA-1305's real comment shape — implementer, human, implementer", () => {
    // The Implementer (bail) -> a person (authorisation) -> the Implementer (progress). Answered.
    const comments = [c(BAIL, '2026-08-30T20:10:00Z'), h('AUTHORISED — proceed.'), c('Building now.')];
    expect(d({ comments, ageDays: 0 }).disposition).toBe('authorised');
  });

  it('a re-run that stops again after an answer awaits the reader once it is stale (kanon#179)', () => {
    const comments = [c(BAIL, '2026-08-25T10:00:00Z'), h('go'), c('Stopped: still blocked', '2026-08-29T00:00:00Z')];
    expect(d({ comments, ageDays: 4 })).toMatchObject({ disposition: 'bail', reason: 'stopped: “Stopped: still blocked”' });
  });

  // ---- RA-1443 review, finding 4 --------------------------------------------
  it('reports the wait from the BAIL COMMENT, not from updatedAt', () => {
    // RA-1305: bail at 2026-08-30T20:10Z, updatedAt bumped to 2026-09-02T19:37Z by a
    // later label change. Reporting `ageDays` printed 0d for a three-day-old bail,
    // and that number is the only urgency on the line.
    const { waitedDays } = d({ comments: [c(BAIL, '2026-08-30T20:10:00Z')], ageDays: 0 });
    expect(waitedDays).toBe(2);
  });

  it('falls back to the silence age when the bail comment carries no timestamp', () => {
    expect(d({ comments: [{ login: IMPL, body: signed(BAIL, 'Implementer') }], ageDays: 7 }).waitedDays).toBe(7);
  });

  it('never reports a negative wait', () => {
    expect(d({ comments: [c(BAIL, '2027-01-01T00:00:00Z')], ageDays: 0 }).waitedDays).toBe(0);
  });
});

// ---- RA-1443 review, finding 1 ----------------------------------------------
describe('closesIssue — a closing reference, never a prose mention', () => {
  it('matches every closing keyword GitHub honours', () => {
    for (const kw of ['Closes', 'closed', 'Fixes', 'fixed', 'Resolves', 'resolve']) {
      expect(closesIssue(`${kw} #1305`, 1305)).toBe(true);
    }
  });

  it('rejects a prose mention — the exact failure RA-1443 demonstrated', () => {
    // This PR's own body names RA-1305 without implementing it. Reported as
    // "building", it would have SUPPRESSED the bail line entirely.
    expect(closesIssue('#1305 bailed on 2026-08-30 awaiting a human decision', 1305)).toBe(false);
  });

  it('does not match a different issue number sharing a prefix', () => {
    expect(closesIssue('Closes #13050', 1305)).toBe(false);
    expect(closesIssue('Closes #1305', 130)).toBe(false);
  });

  it('tolerates the colon form and an empty body', () => {
    expect(closesIssue('Closes: #1305', 1305)).toBe(true);
    expect(closesIssue(null, 1305)).toBe(false);
  });

  it('recognises every spelling GitHub\'s linker acts on, not only #N (RA-1733)', () => {
    const repo = 'owner/repo';
    for (const ref of ['#1305', `${repo}#1305`, 'GH-1305', `https://github.com/${repo}/issues/1305`]) {
      expect(closesIssue(`Closes ${ref}`, 1305, repo), ref).toBe(true);
    }
  });

  it('does not count a closing ref to ANOTHER repository (RA-1733)', () => {
    expect(closesIssue('Closes other/repo#1305', 1305, 'owner/repo')).toBe(false);
    expect(closesIssue('Closes https://github.com/other/repo/issues/1305', 1305, 'owner/repo')).toBe(false);
  });
});

describe('classifyProject', () => {
  const members = [{ state: 'OPEN' }, { state: 'CLOSED' }];

  it('calls a brief with proposals and nothing filed NEVER RECONCILED', () => {
    expect(classifyProject({ proposed: 9, members: [], held: false }))
      .toMatchObject({ status: 'unfiled', filed: 0 });
  });

  // ---- RA-1490 -------------------------------------------------------------
  // These two WERE the `starved` cases. `agent-lead-reconcile.yml` reconciled one
  // project per tick, lowest-numbered first, so every other open project was
  // classified `starved` — and RA-1483 deleted that rule. The 07:35 digest was
  // posting a red stall line about RA-1291 and RA-1292 while their issues were being
  // dispatched normally, in the report whose job is saying what is stopped.
  it('does not call a project starved for having a lower-numbered neighbour', () => {
    // The old fixture, asserting the opposite of what it used to.
    expect(classifyProject({ proposed: 9, members: [], held: false }).status)
      .toBe('unfiled');
    expect(classifyProject({ proposed: 5, members, held: false }).status)
      .toBe('active');
  });

  it('no classification depends on any other project', () => {
    // The property, not an example: `classifyProject` takes nothing about the rest
    // of the fleet any more, so there is no argument through which position could
    // re-enter. A reinstated `isNext` would be ignored rather than honoured.
    expect(classifyProject({ proposed: 5, members, held: false, isNext: false } as never).status)
      .toBe('active');
    expect(classifyProject({ proposed: 9, members: [], held: false, isNext: false } as never).status)
      .toBe('unfiled');
  });

  it('never emits `starved` at all', () => {
    const every = [
      classifyProject({ proposed: 9, members: [], held: false }),
      classifyProject({ proposed: 5, members, held: false }),
      classifyProject({ proposed: 2, members: [{ state: 'CLOSED' }], held: false }),
      classifyProject({ proposed: 5, members, held: true }),
    ];
    expect(every.map((c) => c.status)).toEqual(['unfiled', 'active', 'complete', 'held']);
  });

  it('calls a project with open members ACTIVE', () => {
    expect(classifyProject({ proposed: 5, members, held: false }))
      .toMatchObject({ status: 'active', open: 1, closed: 1 });
  });

  it('calls every-member-closed COMPLETE', () => {
    expect(classifyProject({ proposed: 2, members: [{ state: 'CLOSED' }], held: false }))
      .toMatchObject({ status: 'complete', open: 0, closed: 1 });
  });

  it('HELD outranks active — the tracking issue needs a human', () => {
    expect(classifyProject({ proposed: 5, members, held: true }))
      .toMatchObject({ status: 'held' });
  });

  // ---- RA-1462 -------------------------------------------------------------
  // `needs:human` stops the tick entirely, so every other status names an action
  // the reconciler cannot take. These pin that `held` outranks ALL of them.
  it('HELD outranks unfiled — a project held before its first filing is not "never reconciled"', () => {
    // The reported shape: hold() fires on a FAILED action, and the canonical
    // example (a brief naming a nonexistent milestone) fails in the file phase,
    // i.e. with zero members. This printed the digest's loudest line for a
    // project the Lead stopped on purpose.
    expect(classifyProject({ proposed: 9, members: [], held: true }))
      .toMatchObject({ status: 'held' });
  });

  it('HELD outranks complete — a held project cannot be verified or closed either', () => {
    // Decided explicitly rather than inherited from the reordering (RA-1462 asked
    // for it): the tick that would run verification is stopped, so "ready to
    // verify and close" is the same wrong instruction. Nothing is lost — the
    // header still carries the counts.
    const allClosed = [{ state: 'CLOSED' }, { state: 'CLOSED' }];
    expect(classifyProject({ proposed: 2, members: allClosed, held: true }))
      .toMatchObject({ status: 'held', closed: 2, filed: 2 });
  });

  it('a held project still reports its real progress, so ranking held first loses nothing', () => {
    const mixed = [{ state: 'CLOSED' }, { state: 'CLOSED' }, { state: 'OPEN' }];
    expect(classifyProject({ proposed: 3, members: mixed, held: true }))
      .toMatchObject({ status: 'held', open: 1, closed: 2, filed: 3 });
  });

  it('leaves every UNHELD classification exactly as it was', () => {
    // The reorder must be inert when `held` is false — this is the regression
    // surface of moving a branch to the top.
    expect(classifyProject({ proposed: 9, members: [], held: false }).status).toBe('unfiled');
    expect(classifyProject({ proposed: 2, members: [{ state: 'CLOSED' }], held: false }).status).toBe('complete');
    expect(classifyProject({ proposed: 5, members, held: false }).status).toBe('active');
  });

  it('does not call an unfiled project complete just because it has no open members', () => {
    // `members.length === 0` must not satisfy "every member closed".
    expect(classifyProject({ proposed: 4, members: [], held: false }).status)
      .not.toBe('complete');
  });
});

describe('renderMember', () => {
  it('asks for a decision on a bail, and says how long it has waited', () => {
    const line = renderMember(member({ disposition: 'bail', waitedDays: 3 }));
    expect(line).toContain('awaiting your decision');
    expect(line).toContain('3d');
  });

  it('reports an authorised bail as decided-and-PR-less, and asserts no action', () => {
    // It must NOT say "needs a re-dispatch": without `actions: read` the script
    // cannot see a run already in flight, and telling the reader to redo
    // something they just did is the same error class as calling a bail a stall.
    const line = renderMember(member({ disposition: 'authorised', waitedDays: 2 }));
    expect(line).toContain('authorised');
    expect(line).toContain('no PR yet');
    expect(line).not.toContain('awaiting your decision');
    expect(line).not.toMatch(/re-dispatch/i);
  });

  it('says "stalled" only for a stall', () => {
    expect(renderMember(member({ disposition: 'stall' }))).toContain('stalled dispatch');
    // kanon#1657: a decision-held member names the label and what to do, and no stall.
    const held = renderMember(member({ disposition: 'decision-held' }));
    expect(held).toContain('**awaiting a decision** — it carries `decision:needed`');
    expect(held).not.toContain('stalled dispatch');
    expect(renderMember(member({ disposition: 'bail' }))).not.toContain('stalled');
  });

  it('stays silent about issues needing nothing', () => {
    expect(renderMember(member({ disposition: null }))).toBeNull();
    expect(renderMember(member({ disposition: 'dispatched' }))).toBeNull();
  });

  // ---- RA-1443 review, finding 3 -------------------------------------------
  it('surfaces qa:needs-info — a member parked on a human, same shape as a bail', () => {
    const line = renderMember(member({ disposition: 'needs-info' }));
    expect(line).toContain('awaiting your answer');
  });

  it('surfaces qa:needs-split — a member awaiting the Lead’s split PR (RA-1781)', () => {
    expect(renderMember(member({ disposition: 'needs-split' }))).toContain('awaiting a split');
    const src = readFileSync(join(ROOT, 'scripts/project-digest.mjs'), 'utf8');
    expect(src, 'the label maps to the disposition').toMatch(/labels\.includes\('qa:needs-split'\) \? 'needs-split'/);
  });

  it('surfaces a verification member rather than dropping it', () => {
    expect(renderMember(member({ disposition: 'verify' }))).toContain('verification');
  });

  it('truncates a long title rather than breaking the line', () => {
    const line = renderMember(member({ title: 'x'.repeat(200) }));
    expect(line).toContain('…');
    expect(line!.length).toBeLessThan(200);
  });

  // Plan 0011 N7: one Kanon-text bullet, its number a link, its title through `literal`.
  it('is one Kanon-text bullet, with the issue linked and its title written as it is', () => {
    const line = renderMember(member({ title: 'Support Array<string> **now**', disposition: 'stall' }));
    expect(line).toBe('- [#1305](https://github.com/o/r/issues/1305) Support Array<string> \\*\\*now\\*\\* — **no PR after 3d** — likely a stalled dispatch');
    expect(line).not.toContain('\n');
  });
});

describe('renderProject', () => {
  const base = { number: 1291, url: 'u', title: 't', proposed: 9, filed: 0, closed: 0, open: 0, members: [] };

  it('emits the brief path, per amended AC 4', () => {
    expect(renderProject({ ...base, status: 'active' })).toContain(`${BRIEF_DIR}/1291.md`);
  });

  it('has no `starved` arm to render (RA-1490)', () => {
    // The status is gone from `classifyProject`, so `renderProject` must not carry a
    // branch for it either — a dead arm here is how a deleted concept comes back.
    const out = renderProject({ ...base, status: 'starved' } as never);
    expect(out, 'an unknown status falls through to the unknown marker').toMatch(/^\*\*Unknown status\*\*/);
    expect(out).not.toContain('lowest-numbered');
    expect(out, 'and no neighbour is named as the reason').not.toContain('#1015');
  });

  it('says never reconciled, with the proposal count, when nothing is filed', () => {
    const out = renderProject({ ...base, status: 'unfiled' });
    expect(out).toContain('never reconciled');
    expect(out).toContain('9 issues');
  });
});

// ---- RA-2414 ---------------------------------------------------------------
// Since RA-1783 a project closes when its GATING members are done, and the rest are
// CARRIED OUT: reported, never waited on. The digest counted every open member as
// outstanding, so a project the reconciler was about to close read `active`, with a
// `sev:low` follow-up in its remaining work. These pin both halves of the fix:
// a carried-out member is NOT outstanding, and it does NOT vanish from the post.
describe('carried-out members (RA-2414)', () => {
  const briefItems = [{ title: 'Item A', closes: [] }, { title: 'Item B', closes: [900] }];
  const m = (number: number, over: Record<string, unknown> = {}) => ({
    number, title: `issue ${number}`, url: `https://github.com/o/r/issues/${number}`,
    state: 'OPEN', labels: [] as string[], body: '', ageDays: 0, waitedDays: 0, disposition: null, ...over,
  });
  const itemA = m(901, { title: 'Item A', state: 'CLOSED' });
  const adopted = m(900, { state: 'CLOSED' }); // adopted via **Closes #900**
  const followUp = m(950, { labels: ['follow-up', 'sev:low'] });
  const render = (members: ReturnType<typeof m>[]) => {
    const c = classifyProject({ proposed: 2, members, held: false, briefItems });
    return { c, out: renderProject({ number: 1015, url: 'u', title: 't', proposed: 2, members, ...c }) };
  };

  it('does not count a carried-out follow-up as outstanding — the project reads COMPLETE', () => {
    const { c, out } = render([itemA, adopted, followUp]);
    expect(c).toMatchObject({ status: 'complete', open: 0, closed: 2, filed: 3 });
    expect(out, 'the fraction leaves it out of the denominator').toContain('2/2 done');
    expect(out).toContain('ready to verify and close');
  });

  it('still reports it, on its own line with a link', () => {
    const { c, out } = render([itemA, adopted, followUp]);
    expect(c.carriedOut).toEqual([{ number: 950, url: followUp.url }]);
    expect(out).toContain('carried out: 1');
    expect(out).toContain(`[#950](${followUp.url})`);
  });

  it('agrees with the reconciler on WHICH members are carried out', () => {
    // The digest must not re-derive the set: this is the reconciler's own function on
    // the same members, and the two lists must be identical.
    const members = [itemA, adopted, followUp,
      m(951, { labels: ['follow-up', 'sev:high'] }),
      m(952, { labels: ['signal:spec-violation'], body: 'env: staging (targeted-invariant mode)' }),
      m(953, { labels: ['signal:spec-violation'], body: 'general sweep' }),
      m(954, { labels: ['qa:verify'] }),
      m(955, { title: 'Item A' })];
    const { c } = render(members);
    const theirs = reconcilerCarriedOut({ open: members.filter((x) => x.state === 'OPEN'), proposed: briefItems });
    expect(c.carriedOut.map((x: { number: number }) => x.number)).toEqual(theirs.map((x: { number: number }) => x.number));
    expect(c.carriedOut.map((x: { number: number }) => x.number)).toEqual([950, 953]);
    expect(c.open).toBe(openGatingWork(members.filter((x) => x.state === 'OPEN'), briefItems).length);
  });

  it('a CLOSED carried-out member moves neither half of the fraction', () => {
    const { out } = render([itemA, adopted, m(951, { labels: ['follow-up', 'sev:high'] }),
      m(960, { labels: ['follow-up', 'sev:low'], state: 'CLOSED' })]);
    expect(out).toContain('2/3 done');
  });

  it('an UNFILED brief item is outstanding — one closed item of two is not complete', () => {
    const { c, out } = render([itemA, followUp]);
    expect(c).toMatchObject({ status: 'active', open: 0, total: 2 });
    expect(out).toContain('1/2 done');
    expect(out).toContain('carried out: 1');
  });

  it('the open QA issue does not hide "ready to verify" — the reconciler excludes it too', () => {
    const { c } = render([itemA, adopted, followUp, m(954, { labels: ['qa:verify'] })]);
    expect(c).toMatchObject({ status: 'complete', open: 0, total: 2 });
  });

  it('an UNPARSED brief counts every member, as before — never "complete" by an empty join', () => {
    const unparsed = parseProposed('# Brief\n\n## Plan\n\n### Issue A — x\n');
    expect(unparsed).toHaveLength(0);
    const members = [m(970), m(971, { state: 'CLOSED' })];
    const c = classifyProject({ proposed: 1, members, held: false, briefItems: unparsed });
    expect(c).toMatchObject({ status: 'active', open: 1, closed: 1, carriedOut: [] });
    // A PARTLY parsed brief: the one item it did read names neither member, so without
    // the `residue` guard RA-970 would read carried out.
    const residue = Object.defineProperty([{ title: 'Item Z', closes: [] }], 'residue', { value: ['### Issue ?'] });
    expect(classifyProject({ proposed: 1, members, held: false, briefItems: residue }))
      .toMatchObject({ status: 'active', open: 1, carriedOut: [] });
    // A decomposition with no items and no `reason` — the same empty join.
    expect(classifyProject({ proposed: 0, members, held: false, briefItems: [] }))
      .toMatchObject({ status: 'active', open: 1, carriedOut: [] });
  });

  it('an UNPARSED brief with nothing filed is unfiled, naming the reason — never a quiet `active`', () => {
    // One parse means an unparseable brief proposes 0. The old whole-file count still
    // found its headings and said "unfiled"; this keeps that loud, and says why.
    const md = '# Brief\n\n## Decomposition\n\n### Issue A: wrong separator\n';
    const { proposed, briefItems } = readBrief(md);
    expect(proposed).toBe(0);
    const c = classifyProject({ proposed, members: [], held: false, briefItems });
    expect(c.status).toBe('unfiled');
    const out = renderProject({ number: 1, url: 'u', title: 't', proposed, briefItems, ...c });
    expect(out).toContain('does not parse');
    expect(out).toContain('no `### Issue X — …` headings');
    expect(out).toMatch(/^\*\*Never reconciled\*\*/);
    // A brief with NO decomposition section at all is unparsed too — it used to read `active`
    // on a count of 0, and the reconciler stops on it (`brief-unparseable`), so it is red now.
    // Measured: every brief in docs/projects/ parses, so no live project changes colour.
    expect(classifyProject({ proposed: 0, members: [], held: false, briefItems: readBrief('# x\n').briefItems }).status)
      .toBe('unfiled');
    expect(classifyProject({ proposed: 0, members: [], held: false }).status).toBe('active');
  });

  it('a PARTLY parsed brief with nothing filed names the parse failure, not a count', () => {
    const md = '## Decomposition\n\n### Issue A — a\n\n### Issue B — b\n\n### Issue C: wrong separator\n';
    const { proposed, briefItems } = readBrief(md);
    expect(proposed).toBe(2);
    const c = classifyProject({ proposed, members: [], held: false, briefItems });
    expect(c.status).toBe('unfiled');
    const out = renderProject({ number: 1, url: 'u', title: 't', proposed, briefItems, ...c });
    expect(out).toContain('only partly parses (2 read, 1 not recognised)');
    expect(out).not.toContain('proposes 2 issues');
  });

  it('keeps a GATING open member outstanding — sev:high holds the project open', () => {
    const { c, out } = render([itemA, adopted, followUp, m(951, { labels: ['follow-up', 'sev:high'] })]);
    expect(c).toMatchObject({ status: 'active', open: 1 });
    expect(out).toContain('2/3 done');
    expect(out).toContain('carried out: 1');
  });

  it('prints no carried-out line when there are none', () => {
    const { out } = render([itemA, adopted]);
    expect(out).not.toContain('carried out');
    expect(out).toContain('every filed issue closed');
  });

  it('the I/O path hands classifyProject the parsed brief — without it every member gates', () => {
    // `classifyProject` falls back to "every member gates" when `briefItems` is absent,
    // so dropping the wiring would silently restore RA-2414 with every unit test green.
    const src = readFileSync(join(ROOT, 'scripts/project-digest.mjs'), 'utf8');
    const io = src.slice(src.indexOf('/* c8 ignore start */'));
    // `readBrief` sets `briefItems` (and `proposed` from the same parse) — see its tests.
    expect(io).toMatch(/\.\.\.readBrief\(b\.markdown\)/);
    expect(io).toMatch(/classifyProject\(\{[^}]*briefItems:\s*p\.briefItems/);
  });
});

describe('buildMessage: one Kanon notification (plan 0011 §3, step N7)', () => {
  const today = new Date('2026-09-02T07:35:00Z');
  const project = {
    number: 1015, url: 'https://github.com/o/r/issues/1015', title: 'Decommission Authorize.net', status: 'active',
    proposed: 5, filed: 5, open: 4, closed: 1, members: [member()],
  };
  const quiet = { ...project, number: 1016, members: [member({ disposition: 'building' })] };
  type Input = Partial<Parameters<typeof buildMessage>[0]>;
  const build = (over: Input = {}) => buildMessage({ today, narrative: '', projects: [project], repository: 'o/r', runUrl: 'https://github.com/o/r/actions/runs/7', ...over });
  /** Everything the message says, as plain text: what a hook's `text` input gets. */
  const text = (over: Input = {}) => renderText(build(over));

  it('posts the numbers when the narrative is absent — prose is the degraded path', () => {
    expect(text()).toContain('Decommission Authorize.net');
    expect(text()).toContain('1/5 done');
  });

  it('includes the narrative when present, as Kanon text', () => {
    expect(text({ narrative: 'One project is waiting on you.' })).toContain('One project is waiting on you.');
    // The narrative keeps the subset's markup (`prose`), and nothing else.
    expect(build({ narrative: 'One is **stopped** on a <decision>.' }).summary).toContain('One is **stopped** on a <decision>.');
  });

  it('does NOT screen the narrative for pending language, unlike the weekly digest', () => {
    // weekly-digest.mjs drops a narrative that mentions anything remaining (RA-166).
    // Here that language is the entire point, so it must survive.
    expect(text({ narrative: '#1305 is still awaiting your decision.' })).toContain('#1305 is still awaiting your decision.');
  });

  it('marks a missing narrative IN THE MESSAGE, linking the run (RA-1476)', () => {
    // Every cause of a missing narrative (denied tools, a bad model id, turn or quota
    // exhaustion, an outage) used to produce the same silent, green, prose-less post.
    for (const narrative of ['', '   ', null, undefined]) {
      expect(narrativeMissing({ narrative, projects: [project] })).toBe(true);
    }
    expect(build({ runUrl: 'https://gh/r/1' }).summary).toMatch(/No narrative today[^\n]*\[the run\]\(https:\/\/gh\/r\/1\)/);
    expect(text(), 'the numbers still post').toContain('1/5 done');
  });

  it('adds no marker when the narrative is present, or on a no-projects day', () => {
    expect(text({ narrative: 'One project is waiting on you.' })).not.toMatch(/No narrative today/);
    // Nothing to narrate: a marker every quiet day would train the reader to skip it.
    expect(narrativeMissing({ narrative: '', projects: [] })).toBe(false);
    expect(text({ projects: [] })).not.toMatch(/No narrative today/);
  });

  it('says so plainly when no project is open: every brief has a closed tracking issue', () => {
    const m = build({ projects: [], briefs: 2 });
    expect(m.summary).toContain('No open projects — every brief in `docs/projects/` has a closed tracking issue.');
    expect(m.summary).not.toContain('No projects yet');
    expect(m.sections).toBeUndefined();
  });

  it('kanon#1325: with no briefs, says no project exists yet, never that every brief is closed', () => {
    for (const m of [build({ projects: [], briefs: 0 }), build({ projects: [] })]) {
      expect(m.summary).toMatch(/^No projects yet\b/);
      expect(m.summary).not.toContain('closed tracking issue');
      expect(m.sections).toBeUndefined();
      expect(validate(m)).toEqual({ ok: true });
    }
  });

  it('is a valid project-digest message, from this run, with a section per project', () => {
    const m = build({ projects: [project, quiet] });
    expect(validate(m)).toEqual({ ok: true });
    expect(m).toMatchObject({
      schema_version: 1, kind: 'project-digest', title: 'Projects, Wed 2 Sept',
      source: { repository: 'o/r', lane: 'project-digest', run_url: 'https://github.com/o/r/actions/runs/7' },
    });
    expect(m.sections.map((x: { heading: string }) => x.heading)).toEqual(['#1015 — Decommission Authorize.net', '#1016 — Decommission Authorize.net']);
    expect(m.sections[0]).toEqual(projectSection(project));
    // Its summary leads with the counts, so a narrative `fit` cuts never takes them with it.
    expect(m.summary.split('\n')[0]).toBe('2 open projects, 1 stopped.');
  });

  it('is a warning when a project is stopped, and info otherwise (§3.2)', () => {
    expect(build().severity).toBe('warning');
    expect(build({ projects: [quiet] }).severity).toBe('info');
    expect(build({ projects: [] }).severity).toBe('info');
    for (const status of ['held', 'unfiled']) expect(build({ projects: [{ ...quiet, status }] }).severity, status).toBe('warning');
    for (const disposition of STOPPED) expect(isStopped({ ...quiet, members: [member({ disposition })] }), disposition).toBe(true);
    for (const disposition of ['building', 'authorised', 'verify', 'needs-split', 'dispatched', null]) {
      expect(isStopped({ ...quiet, members: [member({ disposition })] }), String(disposition)).toBe(false);
    }
  });

  it('falls back to the repository\'s runs when the run\'s URL is unknown or not https://', () => {
    for (const runUrl of [null, 'http://ghes.example/o/r/actions/runs/1']) {
      const m = build({ runUrl });
      expect(m.source.run_url).toBe('https://github.com/o/r/actions');
      expect(validate(m)).toEqual({ ok: true });
    }
  });

  it('validates on every shape it is handed: every status and disposition, hostile titles, and a hold reason', () => {
    const dispositions = [...STOPPED, 'building', 'authorised', 'verify', 'needs-split', 'dispatched', null];
    const hostile = 'Array<string> **x** _y_ `z` [a](https://e) \\ <!here> &amp;';
    const projects = ['active', 'complete', 'unfiled', 'held', 'starved'].map((status, i) => ({
      ...project, number: i + 1, status, title: hostile, heldReason: holdReason([byLeadApp(`- ${hostile}\n\n${HELD_MARKER}`)]),
      carriedOut: [{ number: 9, url: 'https://github.com/o/r/issues/9' }],
      members: dispositions.map((disposition, n) => member({ number: n + 100, title: hostile, disposition, reason: stopReason(`## ${hostile}`), unmarked: n % 2 })),
    }));
    for (const narrative of ['', hostile, '**unclosed and a lone * and [x](http://no)']) {
      const m = build({ narrative, projects });
      expect(validate(m), narrative).toEqual({ ok: true });
    }
  });

  it('cuts to the contract\'s limits with fit, so a long day still validates', () => {
    const many = Array.from({ length: 400 }, (_, i) => ({ ...project, number: i }));
    const m = build({ projects: many, narrative: 'word '.repeat(600) });
    expect(validate(m)).toEqual({ ok: true });
    expect(measure(m).chars).toBeLessThanOrEqual(LIMITS.messageChars);
    expect(m.sections).toHaveLength(LIMITS.sections);
    expect(m.sections.at(-1).body).toMatch(/sections?.*left out to fit/);
    expect(m.summary.split('\n')[0], 'the counts survive the cut').toBe('400 open projects, 400 stopped.');
  });

  it('a dry run prints the message, its plain text and the Slack hook\'s payload (§4)', () => {
    const m = build();
    const report = dryRunReport(m);
    expect(report).toContain(JSON.stringify(m, null, 2));
    expect(report).toContain(renderText(m));
    expect(report).toContain(JSON.stringify(slackPayload(m), null, 2));
  });
});

describe('a held project says WHY it is held (RA-1469)', () => {
  // `held` was the only loud status that named the state and stopped, and the one whose
  // cause is least guessable — a brief naming a nonexistent milestone, an unparseable
  // decomposition, a dependency matching nothing, or a terminal phase-5 stop. The
  // reader should be able to tell what has to be fixed without leaving the chat channel.
  const holdComment = (reason: string) => byLeadApp([
    '🛑 **The Lead is holding this project.** A tick took an action that failed…',
    '',
    `- ${reason}`,
    '',
    'Ticks take no actions while `needs:human` is on this issue.',
    '',
    HELD_MARKER,
  ].join('\n'));

  it('reads the reason off the hold comment, not off prose', () => {
    // Through `literal` (plan 0011 §3.1): the comment's backticks arrive as written.
    expect(holdReason([{ body: 'unrelated' }, holdComment('`file` for “Issue B” — HTTP 422: milestone not found')]))
      .toBe('\\`file\\` for “Issue B” — HTTP 422: milestone not found');
  });

  it('takes the LAST marked comment, because a project can be held twice', () => {
    expect(holdReason([holdComment('the old cause'), holdComment('the live cause')])).toBe('the live cause');
  });

  it('degrades to nothing rather than guessing', () => {
    expect(holdReason([])).toBeNull();
    expect(holdReason([{ body: 'a human wrote this' }])).toBeNull();
    // Marked, but no bullet — a hand-edited comment. Say nothing rather than scrape.
    expect(holdReason([byLeadApp(`no bullets here\n\n${HELD_MARKER}`)])).toBeNull();
  });

  it('the marker this file filters on is the one the RECONCILER writes (RA-1673)', () => {
    // Two hand-kept copies of a string a writer and a reader in a DIFFERENT PROCESS
    // must agree on, and nothing asserted it: the synthetic `holdComment` above builds
    // its comment from the digest's own copy, so it stays green whichever way the pair
    // drifts. The failure mode is RA-1469 disappearing with a clean test run — a null
    // reason and a degraded `*held*` line, no error anywhere.
    //
    // Asserted against what `renderHoldComment` ACTUALLY writes rather than against the
    // reconciler's constant, because the constant is not the contract: the comment is.
    expect(renderHoldComment(['because'])).toContain(HELD_MARKER);
    // Signed as the reconciler's `hold()` posts it.
    expect(holdReason([byLeadApp(renderHoldComment(['because']))])).toBe('because');
  });

  it('escapes what Kanon text would read as markup, and bounds the length', () => {
    // `<`, `>` and `&` are characters in Kanon text; each hook escapes them for its system.
    expect(holdReason([holdComment('a <b> & c')])).toBe('a <b> & c');
    expect(holdReason([holdComment('a *b* [c](https://e) _d_')])).toBe('a \\*b\\* \\[c](https://e) \\_d\\_');
    const long = holdReason([holdComment('x'.repeat(400))]);
    expect(long!.length).toBe(160);
    expect(long!.endsWith('…')).toBe(true);
  });

  it('renders the cause beside the state', () => {
    const p = {
      number: 961, url: 'u', title: 't', status: 'held', proposed: 5, filed: 5, closed: 1,
      heldReason: 'HTTP 403: Resource not accessible by integration',
    };
    expect(renderProject(p)).toContain('**held** — the tracking issue carries `needs:human`: HTTP 403');
  });

  it('still renders the bare line when the cause cannot be read', () => {
    const p = { number: 961, url: 'u', title: 't', status: 'held', proposed: 5, filed: 5, closed: 1 };
    expect(renderProject(p)).toContain('**held** — the tracking issue carries `needs:human`');
    expect(renderProject(p)).not.toContain('needs:human`:');
  });
});

describe('the digest reads the NEWEST hold comment, not the newest of the first page (RA-1673)', () => {
  const held = (reason: string) => byLeadApp(`x\n\n- ${reason}\n\n${HELD_MARKER}`);
  const plain = { body: 'a human wrote this' };

  /** Pages as the API serves them: ascending, `page=1` oldest. */
  const apiOver = (pages: Array<Array<{ body: string, user?: { login: string } }>>) => {
    const seen: number[] = [];
    const api = async (path: string) => {
      const page = Number(new URL(path, 'https://api.github.com').searchParams.get('page'));
      seen.push(page);
      return pages[page - 1] ?? [];
    };
    return { api, seen };
  };

  it('starts at the LAST page, so a superseded cause on page 1 cannot win', async () => {
    // The whole defect: `?per_page=100` with no `page` is the OLDEST hundred, so a
    // project held twice across 200+ comments reported the cause that was replaced.
    const { api, seen } = apiOver([[held('the old cause')], [plain], [held('the live cause')]]);
    expect(await holdReasonOf(api, 'o/r', 7, 250)).toBe('the live cause');
    // And it costs ONE request, not three — the reconciler's hold comment is newest.
    expect(seen).toEqual([3]);
  });

  it('walks back when the newest pages carry no hold comment at all', async () => {
    const { api, seen } = apiOver([[held('the only cause')], [plain], [plain]]);
    expect(await holdReasonOf(api, 'o/r', 7, 250)).toBe('the only cause');
    expect(seen).toEqual([3, 2, 1]);
  });

  it('stops at the newest HOLD comment, not at the newest readable one', async () => {
    // A hand-edited newest hold comment says nothing rather than resurrecting the
    // cause it replaced — `holdReason`'s own "degrade to nothing rather than guessing",
    // which a walk that stopped at the first non-null reason would have quietly undone.
    const { api } = apiOver([[held('the old cause')], [byLeadApp(`no bullets here\n\n${HELD_MARKER}`)]]);
    expect(await holdReasonOf(api, 'o/r', 7, 150)).toBeNull();
  });

  it('reads page 1 when the issue has no comments at all', async () => {
    const { api, seen } = apiOver([]);
    expect(await holdReasonOf(api, 'o/r', 7, 0)).toBeNull();
    expect(seen).toEqual([1]);
  });

  it('asks for the API maximum per page, so the page count it computes is the real one', async () => {
    const paths: string[] = [];
    const api = async (path: string) => { paths.push(path); return []; };
    await holdReasonOf(api, 'o/r', 7, 101);
    expect(paths[0]).toContain('per_page=100');
    expect(paths[0]).toContain('page=2');
  });
});

describe('the hold reason is the Lead\'s own, never a copy of its marker (kanon#1415)', () => {
  // RA-1469's reason lets a person tell a one-line brief edit from a decision they owe, so it is
  // read only off a comment the Lead's App wrote with the Lead's role marker (`asRole`, the
  // contract `scripts/lib/role-marker.mjs` states), as the reconciler's `leadComments` reads it.
  const lead = `${appLogin('Lead')}[bot]`;
  const marked = (reason: string) => `x\n\n- ${reason}\n\n${HELD_MARKER}`;

  it('a later marked comment from anyone else does not replace the Lead\'s reason', () => {
    const leads = byLeadApp(marked('the Lead\'s cause'));
    expect(holdReason([leads, { user: { login: 'stranger' }, body: signed(marked('a stranger\'s cause'), 'Lead') }]), 'a stranger').toBe('the Lead\'s cause');
    expect(holdReason([leads, { user: { login: lead }, body: `${headerLine('Implementer')}\n\n${marked('another role\'s cause')}` }]), 'another role of the App').toBe('the Lead\'s cause');
    expect(holdReason([leads, { user: { login: lead }, body: marked('an unsigned cause') }]), 'no role marker').toBe('the Lead\'s cause');
  });

  it('gives no reason when only someone else carries the marker, or no Lead is named', () => {
    expect(holdReason([{ user: { login: 'stranger' }, body: signed(marked('a stranger\'s cause'), 'Lead') }])).toBeNull();
    expect(holdReason([byLeadApp(marked('the Lead\'s cause'))], 160, null), 'a register with no Lead row').toBeNull();
    expect(holdReason([{ user: null, body: signed(marked('a deleted account\'s cause'), 'Lead') }], 160, null), 'no Lead row, and a comment with no author').toBeNull();
    expect(holdReason([{ user: { login: 'shop-lead[bot]' }, body: signed(marked('this Lead\'s cause'), 'Lead') }], 160, 'shop-lead')).toBe('this Lead\'s cause');
  });

  it('walks past a newer page whose only marked comment is someone else\'s', async () => {
    const seen: number[] = [];
    const pages = [[byLeadApp(marked('the Lead\'s cause'))], [{ user: { login: 'stranger' }, body: signed(marked('a stranger\'s cause'), 'Lead') }]];
    const api = async (path: string) => {
      const page = Number(new URL(path, 'https://api.github.com').searchParams.get('page'));
      seen.push(page);
      return pages[page - 1] ?? [];
    };
    expect(await holdReasonOf(api, 'o/r', 7, 150)).toBe('the Lead\'s cause');
    expect(seen).toEqual([2, 1]);
    // The Lead it is handed is the one it reads by, on every page.
    expect(await holdReasonOf(api, 'o/r', 7, 150, 160, 'stranger')).toBe('a stranger\'s cause');
  });
});

describe('classifyDispatch is fed the NEWEST comments, not the oldest hundred (RA-1705)', () => {
  /**
   * The sibling of the RA-1673 defect, one screen down and untouched by it. Every
   * derivation `classifyDispatch` performs is about the newest state — the LAST bail,
   * and whether anything follows it — so reading the oldest hundred reports `dispatched`
   * for a member that is bailed and waiting on a human, which is the one thing the
   * digest exists to make visible.
   */
  // The REST payload: `user.login` WITH the `[bot]` suffix, which `norm` strips.
  const bail = { user: { login: IMPL }, body: signed('SCOPE-FIRST BAIL — awaiting your decision', 'Implementer'), created_at: '2026-09-01T00:00:00Z' };
  const chat = (n: number) => ({ user: { login: 'maintainer' }, author_association: 'MEMBER', body: `comment ${n}`, created_at: '2026-09-02T00:00:00Z' });

  /** Pages as the API serves them: ascending, `page=1` oldest. */
  const apiOver = (pages: { user: { login: string }; body: string; created_at: string }[][]) => {
    const seen: number[] = [];
    const api = async (path: string) => {
      const page = Number(new URL(path, 'https://api.github.com').searchParams.get('page'));
      seen.push(page);
      return pages[page - 1] ?? [];
    };
    return { api, seen };
  };

  it('sees a bail past comment 100, which the oldest-hundred read reported as dispatched', async () => {
    const { api } = apiOver([[chat(1)], [chat(2)], [bail]]);
    const comments = await dispatchCommentsOf(api, 'o/r', 1305, 250);
    expect(classifyDispatch({ comments, now: new Date('2026-09-04T00:00:00Z') }).disposition).toBe('bail');
  });

  it('costs ONE request when the newest page carries the bail', async () => {
    const { api, seen } = apiOver([[chat(1)], [chat(2)], [bail]]);
    await dispatchCommentsOf(api, 'o/r', 1305, 250);
    expect(seen).toEqual([3]);
  });

  it('keeps the run CONTIGUOUS when the answer sits on a later page than the bail', async () => {
    // `answered` is "anything after the LAST bail", which a page-at-a-time walk splits.
    // Accumulating every page newer than the one carrying the bail is what makes the
    // predicate whole — a single-page read of page 3 would report `bail`, not `authorised`.
    const { api, seen } = apiOver([[chat(1)], [bail], [chat(2)]]);
    const comments = await dispatchCommentsOf(api, 'o/r', 1305, 250);
    expect(seen).toEqual([3, 2]);
    expect(classifyDispatch({ comments, now: new Date('2026-09-04T00:00:00Z') }).disposition).toBe('authorised');
  });

  it('stops at the Implementer\'s last word even when it is not a bail (kanon#179)', async () => {
    const stop = { ...bail, body: signed('Stopped: needs a runbook only a human can run', 'Implementer') };
    const { api, seen } = apiOver([[chat(1)], [chat(2)], [stop]]);
    const comments = await dispatchCommentsOf(api, 'o/r', 1305, 250);
    expect(seen).toEqual([3]);
    expect(classifyDispatch({ comments, now: new Date('2026-09-04T00:00:00Z') }).disposition).toBe('bail');
  });

  it('walks the whole issue when no page carries a bail, and reports the un-bailed state', async () => {
    const { api, seen } = apiOver([[chat(1)], [chat(2)]]);
    const comments = await dispatchCommentsOf(api, 'o/r', 1305, 150);
    expect(seen).toEqual([2, 1]);
    expect(classifyDispatch({ comments, ageDays: 0 }).disposition).toBe('dispatched');
  });

  it('reads page 1 when the member has no comments at all', async () => {
    const { api, seen } = apiOver([]);
    expect(await dispatchCommentsOf(api, 'o/r', 1305, 0)).toEqual([]);
    expect(seen).toEqual([1]);
  });
});

/**
 * kanon#1342 — a search's zero is not a fact. GitHub's search API can answer 0 for a query that
 * has matches (kanon#1322), and the digest read its two searches once: a spurious zero on the
 * member search reported an open project as having no members, and one on the PR search marked
 * a member with an open PR as not started.
 */
describe('the digest settles its member search and lists open PRs rather than searching them (kanon#1342)', () => {
  const sleep = async () => {};
  /** A search that answers each of `answers` in turn, recording every path it was sent. */
  const answering = (answers: unknown[]) => {
    const paths: string[] = [];
    const api = async (path: string) => { paths.push(path); return answers[Math.min(paths.length - 1, answers.length - 1)]; };
    return { api, paths };
  };
  const hit = (n: number) => ({ number: n, body: `x\n\n<!-- qa:project 7 -->` });

  it('reads a member search\'s spurious zero again and returns the members it settles on', async () => {
    const { api, paths } = answering([
      { total_count: 0, incomplete_results: false, items: [] },
      { total_count: 2, items: [hit(11), hit(12)] },
      { total_count: 2, items: [hit(11), hit(12)] },
    ]);
    expect((await memberHitsOf(api, 'o/r', 7, { sleep })).map((i: { number: number }) => i.number)).toEqual([11, 12]);
    expect(paths).toHaveLength(3);
    expect(decodeURIComponent(paths[0] ?? '')).toContain('repo:o/r is:issue "qa:project 7" in:body');
  });

  it('sends one request when the member search finds members at once', async () => {
    const { api, paths } = answering([{ total_count: 1, items: [hit(11)] }]);
    expect(await memberHitsOf(api, 'o/r', 7, { sleep })).toHaveLength(1);
    expect(paths).toHaveLength(1);
  });

  it('trusts a project\'s zero members only once every read found none', async () => {
    const { api, paths } = answering([{ total_count: 0, items: [] }]);
    expect(await memberHitsOf(api, 'o/r', 7, { sleep })).toEqual([]);
    expect(paths).toHaveLength(SEARCH_READS);
  });

  it('fails the run by name when the member search does not settle, rather than report no members', async () => {
    const { api } = answering([
      { total_count: 0, items: [] }, { total_count: 2, items: [hit(11), hit(12)] },
      { total_count: 0, items: [] }, { total_count: 0, items: [] },
    ]);
    await expect(memberHitsOf(api, 'o/r', 7, { sleep })).rejects.toThrow(/the search for `is:issue "qa:project 7" in:body` answered 0, 2, 0, 0/);
  });

  it('lists every open PR through REST, page by page, and sends no search', async () => {
    const pr = (n: number) => ({ number: n, body: `Closes #${n - 1000}` });
    const full = Array.from({ length: 100 }, (_, i) => pr(2000 + i));
    const paths: string[] = [];
    const api = async (path: string) => { paths.push(path); return path.endsWith('&page=1') ? full : [pr(3000)]; };
    const pulls = await openPullsOf(api, 'o/r');
    expect(pulls).toHaveLength(101);
    expect(paths).toEqual(['/repos/o/r/pulls?state=open&per_page=100&page=1', '/repos/o/r/pulls?state=open&per_page=100&page=2']);
    expect(paths.some((p) => p.includes('search'))).toBe(false);
  });

  it('stops after one page when the first is short, and an empty list is no open PR', async () => {
    const paths: string[] = [];
    expect(await openPullsOf(async (p: string) => { paths.push(p); return []; }, 'o/r')).toEqual([]);
    expect(paths).toHaveLength(1);
  });
});

/**
 * RA-1722 — "building" is the most misleading word available for a conflicting PR.
 *
 * GitHub dispatches no `pull_request` events for one, so CI, review, revise and every
 * label churn the reconciler owns are unreachable. The 2026-09-09 digest reported PR
 * RA-1708 as a normal in-progress member for 36 hours while nothing in the pipeline
 * could touch it — the same defect one level up that this script exists to prevent.
 */
describe('a member whose PR conflicts is stopped, not building (RA-1722)', () => {
  const d = (over = {}) => classifyDispatch({ now: NOW, ...over });

  it('outranks `building`, which is the same PR and the opposite report', () => {
    expect(d({ hasPr: true, prConflicting: true }).disposition).toBe('conflicting');
  });

  it('leaves an ordinary PR building — the control', () => {
    expect(d({ hasPr: true, prConflicting: false }).disposition).toBe('building');
    expect(d({ hasPr: true }).disposition).toBe('building');
  });

  it('says nothing about a conflict when there is no PR to conflict', () => {
    // `prConflicting` cannot be true without `hasPr` in the caller, but a classifier
    // that trusted it alone would report a conflict for an undispatched member.
    expect(d({ hasPr: false, prConflicting: true }).disposition).not.toBe('conflicting');
  });

  it('renders the stop loudly, because the rebase lane can still refuse it', () => {
    const line = renderMember(member({ disposition: 'conflicting' }));
    // The SHARED short form, not this file's own words — the digest was a seventh
    // reader of the same fact, which is what RA-2154 was filed about one layer down.
    expect(line).toContain(CONFLICT_SHORT);
    expect(line).toContain('no CI, no review, no churn can move it');
    // Not the word the reader would otherwise act on.
    expect(line).not.toContain('building');
  });
});

describe('kanon#380 — an unmarked Implementer comment is named on the member line', () => {
  const unmarked = (body = 'Stopping: this needs design.') => ({ login: `${AGENT_LOGIN}[bot]`, body, createdAt: '2026-08-30T00:00:00Z' });

  it('keeps the disposition the marker rule reads, and carries the count', () => {
    const v = classifyDispatch({ now: NOW, comments: [unmarked()], ageDays: QUIET_AFTER_DAYS });
    expect(v.disposition, 'read as silence, as since L4').toBe('stall');
    expect(v.unmarked).toBe(1);
    expect(classifyDispatch({ now: NOW, comments: [], ageDays: QUIET_AFTER_DAYS }).unmarked, 'none on a silent issue').toBeUndefined();
    expect(classifyDispatch({ now: NOW, comments: [unmarked('**Lead** <!-- kanon:role=lead -->\n\nnote')], ageDays: 0 }).unmarked, "the Lead's is the Lead's").toBeUndefined();
  });

  it('names them on the line, whatever the disposition, and says nothing more without one', () => {
    const stall = renderMember(member({ disposition: 'stall', unmarked: 1 }));
    expect(stall).toContain('stalled dispatch');
    expect(stall).toContain('1 Implementer comment(s) carry no role marker');
    const quiet = renderMember(member({ disposition: 'dispatched', unmarked: 2 }));
    expect(quiet, 'a member the digest is otherwise silent on').toContain('2 Implementer comment(s) carry no role marker');
    expect(quiet, 'a bullet of its own').toMatch(/^- \[#1305\]\([^)]+\) .* — 2 Implementer comment/);
    expect(renderMember(member({ disposition: 'stall' }))).not.toContain('role marker');
  });
});

describe('kanon#1316 — the digest runs on a register that lists only some roles', SPAWNS, () => {
  // The digest's lane declares no Apps, so a register may lack a role's row. The sweep's
  // module once read all six rows when it loaded, and the digest imports it. In a process of
  // its own, because the register is read from the working directory and cached per process.
  // By default only the Implementer's and the Lead's rows: no Reviewer, Explorer, Overseer or Releaser.
  const partial = (dropped = /^\| (Explorer|Reviewer|Overseer|Merger|Intake|Releaser) \|/) => {
    const dir = mkdtempSync(join(tmpdir(), 'kanon-1316-'));
    const full = readFileSync(join(ADOPTER, 'docs/qa/agent-identities.md'), 'utf8');
    const kept = full.split('\n').filter((l) => !dropped.test(l)).join('\n');
    mkdirSync(join(dir, 'docs/qa'), { recursive: true });
    writeFileSync(join(dir, 'docs/qa/agent-identities.md'), kept);
    return dir;
  };
  const run = (dir: string, code: string) => spawnSync('node', ['--input-type=module', '-e', code], { cwd: dir, encoding: 'utf8', timeout: 20_000 });
  // The Implementer stops, a human answers: the sweep's classifier asks whether the last
  // word is an App's, which is where the register's every row was needed.
  const comments = [
    { login: `${AGENT_LOGIN}[bot]`, body: signed('SCOPE-FIRST BAIL: which gateway?', 'Implementer'), createdAt: '2026-08-29T00:00:00Z' },
    { login: 'a-maintainer', association: 'MEMBER', body: 'The new one. Go ahead.', createdAt: '2026-08-30T00:00:00Z' },
  ];
  const at = '2026-09-04T00:00:00Z';
  // And an App's comment after the stop is still an App's, not a human's answer.
  const botAfter = [comments[0], { login: 'github-actions[bot]', body: 'Checks ran.', createdAt: '2026-08-30T00:00:00Z' }];

  it('classifies a member, reading the same disposition as with every row', () => {
    const dir = partial();
    try {
      const digest = pathToFileURL(join(ROOT, 'scripts/project-digest.mjs')).href;
      const r = run(dir, `const { classifyDispatch } = await import(${JSON.stringify(digest)});
const read = (comments) => classifyDispatch({ comments, ageDays: 5, now: new Date(${JSON.stringify(at)}) });
console.log(JSON.stringify([read(${JSON.stringify(comments)}), read(${JSON.stringify(botAfter)})]));`);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      const [answered, stopped] = JSON.parse(r.stdout);
      expect(answered.disposition).toBe('authorised');
      expect(answered).toEqual(classifyDispatch({ comments, ageDays: 5, now: new Date(at) }));
      expect(stopped.disposition).toBe('bail');
      expect(stopped).toEqual(classifyDispatch({ comments: botAfter, ageDays: 5, now: new Date(at) }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('leaves the sweep strict: its own comparison still fails, naming the missing role', () => {
    const dir = partial();
    try {
      const sweep = pathToFileURL(join(ROOT, 'scripts/dispatch-sweep.mjs')).href;
      const r = run(dir, `const { isBot } = await import(${JSON.stringify(sweep)}); isBot('a-maintainer');`);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain('lists no Reviewer App');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('stops the sweep and the reconciler on a missing row before anything else, as when the set was built at load', () => {
    const dir = partial(/^\| Reviewer \|/);
    try {
      const env = { ...process.env };
      delete env.GITHUB_REPOSITORY;
      for (const script of ['dispatch-sweep.mjs', 'lead-reconcile.mjs']) {
        const r = spawnSync('node', [join(ROOT, 'scripts', script)], { cwd: dir, env, encoding: 'utf8', timeout: 20_000 });
        expect(r.status, script).not.toBe(0);
        expect(r.stderr, script).toContain('lists no Reviewer App');
        expect(r.stderr, `${script}: before its own first check`).not.toContain('GITHUB_REPOSITORY must be set');
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('kanon#1321 — the digest runs with no register, or one without the Implementer and Lead rows', SPAWNS, () => {
  // The sweep's module read the Implementer's and the Lead's rows when it loaded, and the
  // digest imports it; the register's loader threw on a missing file. Each case runs in a
  // process of its own, in a temp dir, because the register is read from the working
  // directory and cached per process.
  const checkout = (register: string | null) => {
    const dir = mkdtempSync(join(tmpdir(), 'kanon-1321-'));
    if (register !== null) {
      mkdirSync(join(dir, 'docs/qa'), { recursive: true });
      writeFileSync(join(dir, 'docs/qa/agent-identities.md'), register);
    }
    return dir;
  };
  const full = readFileSync(join(ADOPTER, 'docs/qa/agent-identities.md'), 'utf8');
  const without = (dropped: RegExp) => full.split('\n').filter((l) => !dropped.test(l)).join('\n');
  const run = (dir: string, code: string) => spawnSync('node', ['--input-type=module', '-e', code], { cwd: dir, encoding: 'utf8', timeout: 20_000 });
  const href = (script: string) => JSON.stringify(pathToFileURL(join(ROOT, 'scripts', script)).href);
  // The Implementer stops and a human answers: with no Implementer row, no comment is the
  // Implementer's, and the member reads as the sweep reads a conversation with no agent in it.
  const comments = [
    { login: `${AGENT_LOGIN}[bot]`, body: signed('SCOPE-FIRST BAIL: which gateway?', 'Implementer'), createdAt: '2026-08-29T00:00:00Z' },
    { login: 'a-maintainer', association: 'MEMBER', body: 'The new one. Go ahead.', createdAt: '2026-08-30T00:00:00Z' },
  ];
  const classifyIn = (dir: string) => run(dir, `const { classifyDispatch, byImplementer } = await import(${href('project-digest.mjs')});
const comments = ${JSON.stringify(comments)};
console.log(JSON.stringify({ member: classifyDispatch({ comments, ageDays: 5, now: new Date('2026-09-04T00:00:00Z') }), byImplementer: comments.map(byImplementer) }));`);

  it.each([
    ['no register file', null],
    ['a register without the Implementer and Lead rows', without(/^\| (Implementer|Lead) \|/)],
  ])('classifies a member with %s, knowing no Implementer login', (_name, register) => {
    const dir = checkout(register);
    try {
      const r = classifyIn(dir);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      const out = JSON.parse(r.stdout);
      expect(out.byImplementer).toEqual([false, false]);
      expect(out.member.disposition, 'a quiet dispatch, five days old').toBe('stall');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('posts from a checkout with no register and no briefs, reading nothing from GitHub', () => {
    const dir = checkout(null);
    try {
      const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_TOKEN: 'unused', GITHUB_REPOSITORY: 'o/r', DRY_RUN: '1', TODAY: '2026-10-22' };
      delete env.GITHUB_STEP_SUMMARY;
      const r = spawnSync('node', [join(ROOT, 'scripts/project-digest.mjs')], { cwd: dir, env, encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).not.toContain('App register');
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('"kind": "project-digest"');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loads the sweep, implement-crash and the digest with no register: the logins are read on use', () => {
    const dir = checkout(null);
    try {
      const r = run(dir, `for (const s of [${['dispatch-sweep.mjs', 'implement-crash.mjs', 'project-digest.mjs'].map(href).join(', ')}]) await import(s);
const { LANES } = await import(${href('dispatch-sweep.mjs')});
console.log(LANES.map((l) => l.key).join(','));`);
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      expect(r.stdout.trim()).toBe('implement,triage');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a malformed register still stops the digest, by its path', () => {
    const dir = checkout('| Role | App slug |\n|---|---|\n| Implementer | Not A Slug |\n');
    try {
      const r = classifyIn(dir);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain('docs/qa/agent-identities.md');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('leaves the sweep strict: its logins, its lanes, its workflow\'s slug check and its run fail by name on a missing row', () => {
    const dir = checkout(without(/^\| Lead \|/));
    try {
      const sweep = href('dispatch-sweep.mjs');
      expect(run(dir, `const m = await import(${sweep}); m.sweepLogin();`).stderr).toContain('lists no Lead App');
      // The sweep workflow's App-slug check runs this exact import (agent-dispatch-sweep.yml).
      const check = spawnSync('node', ['-e', "import(process.env.KANON + '/scripts/dispatch-sweep.mjs').then(m => console.log(m.sweepLogin()))"],
        { cwd: dir, env: { ...process.env, KANON: ROOT }, encoding: 'utf8', timeout: 20_000 });
      expect(check.status).not.toBe(0);
      expect(check.stderr).toContain('lists no Lead App');
      const env = { ...process.env };
      delete env.GITHUB_REPOSITORY;
      const main = spawnSync('node', [join(ROOT, 'scripts/dispatch-sweep.mjs')], { cwd: dir, env, encoding: 'utf8', timeout: 20_000 });
      expect(main.status).not.toBe(0);
      expect(main.stderr).toContain('lists no Lead App');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const noImplementer = checkout(without(/^\| Implementer \|/));
    try {
      const r = run(noImplementer, `const { LANES } = await import(${href('dispatch-sweep.mjs')}); LANES[0].agent;`);
      expect(r.status).not.toBe(0);
      expect(r.stderr).toContain('lists no Implementer App');
    } finally {
      rmSync(noImplementer, { recursive: true, force: true });
    }
  });
});

describe('kanon#1317 — no `docs/projects/` folder is no briefs', SPAWNS, () => {
  it('reads an absent folder as none, and still reads a present one by number', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanon-1317-'));
    try {
      expect(readBriefs(join(dir, 'docs/projects'))).toEqual([]);
      mkdirSync(join(dir, 'docs/projects'), { recursive: true });
      writeFileSync(join(dir, 'docs/projects/12.md'), '# Twelve\n');
      writeFileSync(join(dir, 'docs/projects/3.md'), '# Three\n');
      writeFileSync(join(dir, 'docs/projects/_template.md'), '# Template\n');
      expect(readBriefs(join(dir, 'docs/projects')).map((b) => b.number)).toEqual([3, 12]);
      // Not every read error is "no briefs": a file where the folder should be still throws.
      writeFileSync(join(dir, 'docs/notafolder'), '');
      expect(() => readBriefs(join(dir, 'docs/notafolder'))).toThrow(/ENOTDIR/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('posts "No projects yet" from a checkout with no folder, reading nothing from GitHub (kanon#1325)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanon-1317-'));
    try {
      mkdirSync(join(dir, 'docs/qa'), { recursive: true });
      writeFileSync(join(dir, 'docs/qa/agent-identities.md'), readFileSync(join(ADOPTER, 'docs/qa/agent-identities.md'), 'utf8'));
      const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_TOKEN: 'unused', GITHUB_REPOSITORY: 'o/r', DRY_RUN: '1', TODAY: '2026-10-22' };
      delete env.GITHUB_STEP_SUMMARY;
      const r = spawnSync('node', [join(ROOT, 'scripts/project-digest.mjs')], { cwd: dir, env, encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).not.toContain('ENOENT');
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('No projects yet');
      expect(r.stdout).not.toContain('closed tracking issue');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('kanon#1325: posts that every brief has a closed tracking issue when the briefs it read are all closed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kanon-1325-'));
    try {
      mkdirSync(join(dir, 'docs/projects'), { recursive: true });
      writeFileSync(join(dir, 'docs/projects/7.md'), '# Seven\n');
      // GitHub, stubbed in the digest's own process: brief 7's tracking issue is closed.
      writeFileSync(join(dir, 'fetch-stub.mjs'), `globalThis.fetch = async (url) => {
  if (!String(url).endsWith('/repos/o/r/issues/7')) throw new Error('unexpected read ' + url);
  return { ok: true, json: async () => ({ number: 7, state: 'closed', labels: [] }) };
};\n`);
      const env: NodeJS.ProcessEnv = { ...process.env, GITHUB_TOKEN: 'unused', GITHUB_REPOSITORY: 'o/r', DRY_RUN: '1', TODAY: '2026-10-22' };
      delete env.GITHUB_STEP_SUMMARY;
      const r = spawnSync('node', ['--import', pathToFileURL(join(dir, 'fetch-stub.mjs')).href, join(ROOT, 'scripts/project-digest.mjs')], { cwd: dir, env, encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).toBe('');
      expect(r.status).toBe(0);
      expect(r.stdout).toContain('No open projects — every brief in `docs/projects/` has a closed tracking issue.');
      expect(r.stdout).not.toContain('No projects yet');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
