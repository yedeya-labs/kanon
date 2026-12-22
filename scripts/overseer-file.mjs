#!/usr/bin/env node
// The Overseer's filing step: what its agent found, filed by who can act on it (plan 0004,
// step 13, decision 12; `K-AGENT-35`, `K-SELF-11`, `K-SELF-17`).
//
// WHY A STEP AND NOT THE AGENT. The Overseer is the adopter's auditor, and its findings go by who
// can act on them. An adopter-actionable finding (a declaration, a playbook, an App or its
// permissions, cost or a schedule, labels or milestones, test or spec coverage, a hook) is filed
// in the adopter's repository, as it always was. A Kanon-actionable one (a lane's behaviour, a
// guard, a rule, Kanon's library) is NEVER filed there: it goes into the "Upstream" section of
// the rolling audit issue, as a draft the adopter may file on Kanon by hand. Kanon is public, so
// a direct filing would cross ADR 0007's data boundary. An instruction to the agent alone would
// make that routing a judgement the agent could skip, so the agent's token reads only, and this
// step, in a job of its own on a token that may write issues, does all the filing from what the
// agent wrote down.
//
// UNLESS THE REPOSITORY DECLARES OTHERWISE (kanon#423, plan 0004 decision 12 as amended on
// 2026-10-06). A repository whose adoption record says `- **Upstream findings:** \`filed here\``
// under `## Choices` (`K-LAYOUT-10`) can act on those findings itself, so each one whose subject
// is Kanon's is filed in THIS repository, like an adopter-actionable one; nothing is ever filed
// in another repository. A finding with an unknown subject is still only drafted: nothing is
// filed on a guess. The choice reaches this step as `UPSTREAM`, the lane's gate job's output,
// which that job read from the default branch before any agent ran: the agent can't set it, and
// this step never reads it from anything the agent wrote. Without the bullet, or with an empty
// or unknown `UPSTREAM`, the routing is `drafted`, exactly as before the choice existed.
//
// IN A JOB OF ITS OWN. This runs in the lane's `file` job, on a fresh runner that runs no agent
// and checks out nothing: the report is data downloaded from the agent's job, so a steered agent
// can change what the report says, never how it is routed (the lane's header says so, and names
// the one dependency, kanon#274). With no checkout there is no App register here either, so the
// Overseer's persona (`K-AGENT-1`) comes in as `PERSONA`, the gate job's reading of the register
// on the default branch (`lane-persona.mjs`, kanon#1401), never from the working directory.
//
// SENT TO KANON, AND STILL DRAFTED (plan 0006 §3.1 and §5, F3). With `sent` or `sent with
// evidence`, the findings only Kanon can act on are drafted as with `drafted`, and each one whose
// subject is one of Kanon's is also written as a finding row for Kanon's telemetry store
// (`scripts/lib/finding-rows.mjs`): its codes from the finding's `upstream` object, each kept only
// when it is in the schema's list, and at level 2 its evidence and suggested fix through the scrub.
// The rows go into one file that the lane's next step uploads as `kanon-finding-overseer-<run
// id>-<attempt>`, for the telemetry collector to send. Each draft shows exactly what was sent, or
// why it wasn't, or why its text was withheld. The scrub's names are the App register's, which
// the gate job read and hashed (`upstream-names.mjs`), this repository's, the run's actor, the
// logins of the issues' and pull requests' participants this step's token can list, which the
// agent read, and the collaborators, where the token may list them. Without the register's
// names or the participants, every text is withheld: fail closed.
//
// THE REPORT, `qa-overseer-audit.json`, written by the agent at the repository root:
//
//   { "audit": "<the audit issue's body, in Markdown>",
//     "findings": [ { "title": "...", "body": "...", "subject": "playbook", "capability": false,
//       "upstream": { "lane", "failed_stage", "kanon_error", "reason", "rules": [], "kanon_paths": [],
//         "fix_category", "evidence", "suggested_fix" } } ] }
//
// `upstream` is read only for a finding only Kanon can act on, and only when the repository sends.
//
// `subject` names what the finding asks to change, from a fixed list (`SUBJECTS`): the subject
// decides where it goes, not the agent. A subject outside the list goes upstream, never into
// the adopter's repository, and says why: an unclassified finding is still in the audit, where a
// human reads it, and nothing is filed on a guess. `capability: true` marks a capability
// investigation (`K-SELF-17`): at most one is filed per run, and only while the interlock is
// clear, counted by `capability-interlock.mjs` here and not by the agent.
//
// WHAT IT DOES, in order: files each adopter-actionable finding (labels `pipeline-improvement`
// and `agent:overseer`, `capability` too for a capability investigation, in the platform bucket,
// one call each, `K-WORK-2`); files the audit issue, numbered after the newest earlier one, with
// a "Filed this run" section and an "Upstream" section, present even when empty; then comments
// on and closes every earlier open audit issue, the only thing the Overseer ever closes
// (`K-AGENT-35`). An audit over GitHub's size limit is filed all the same (kanon#1544): its
// largest sections go into comments on the audit issue (`splitAudit`), because the report's
// artifact is deleted after this step, so an audit GitHub refuses is lost.
//
// THE OUTCOME. No report, or one that doesn't parse, files nothing and exits 1: the whole audit
// was lost, which the run must show. An agent that exited non-zero after writing a valid report
// is a warning, and its audit is filed. A finding that fails to file is named, the audit is
// still filed, and the step exits 1.
//
// THE WATERMARK ANCHOR. The capability review finds its last audit by a `Watermark:` line in an
// audit issue's body (`K-SELF-17`). The agent writes that line itself; anything this step adds
// to the body (titles, drafts) has the word neutralised, so a draft quoting one can never become
// the anchor.
//
//   node "$KANON/scripts/overseer-file.mjs"
//   env: GH_TOKEN (issues write), GITHUB_REPOSITORY, AGENT_OUTCOME (the agent step's outcome),
//        REPORT_PATH (the downloaded report; default `qa-overseer-audit.json`),
//        UPSTREAM (`drafted`, `filed here`, `sent` or `sent with evidence`, the gate job's reading
//        of the record; default `drafted`), PERSONA (the Overseer's persona, the gate job's
//        reading of the register; empty for the role's own name); and for the rows: KANON, APP_NAME_HASHES (the gate
//        job's), TAG, KANON_WORKFLOW_REF, KANON_WORKFLOW_SHA, FINDINGS_PATH, GITHUB_OUTPUT
//
// `node:` builtins only, like every script under scripts/ (`K-SELF-8`).

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

import { FINDING_SUBJECTS } from '../actions/agent-telemetry/schema.mjs';
import { nameContext } from '../actions/agent-telemetry/scrub.mjs';
import { THRESHOLD, countInterlock } from './capability-interlock.mjs';
import { isCliEntry } from './lib/cli-entry.mjs';
import { buildRows, levelOf, notWritten, readUpstream, renderSent, sendFromEnv, sentSentence } from './lib/finding-rows.mjs';
import { beforeApply } from './lib/labels.mjs';
import { bodyProblems, plan } from './issue-triage-defaults.mjs';
import { signed } from './lib/role-marker.mjs';

/** The report the agent writes, at the repository root. */
export const REPORT = 'qa-overseer-audit.json';

/** What a finding may ask to change, and who can act on it (plan 0004 decision 12). */
export const SUBJECTS = /** @type {const} */ ({
  declaration: 'adopter',
  playbook: 'adopter',
  hook: 'adopter',
  app: 'adopter',
  permissions: 'adopter',
  cost: 'adopter',
  schedule: 'adopter',
  labels: 'adopter',
  milestones: 'adopter',
  coverage: 'adopter',
  lane: 'kanon',
  guard: 'kanon',
  rule: 'kanon',
  library: 'kanon',
});

/** Every issue the Overseer files carries these. */
export const LABELS = ['pipeline-improvement', 'agent:overseer'];
/**
 * The `--label` and `--milestone` arguments of an issue the Overseer files, from the planning
 * module's `plan()`, the one home of the routing rule (`K-WORK-8`, kanon#1194): its work is the
 * pipeline's, so it names that subject and lets `plan()` pick the bucket. A `PlanRefusal` throws,
 * and each caller below reports it as that issue not filed.
 * @param {string[]} labels
 */
export const routing = (labels) => plan(labels, { subject: 'pipeline' }).args;
/** The audit issue's title, numbered. `workflow-health.mjs` finds it by `audit-summary` in the title. */
export const auditTitle = (/** @type {number} */ n) => `[pipeline] audit-summary — Overseer audit #${n}`;
/** An audit issue's title, as `auditTitle` writes it; `signal-outcomes.mjs` leaves these out of every signal. */
export const AUDIT_NUMBER = /audit-summary — Overseer audit #(\d+)\s*$/;
const MAX_TITLE = 256;
/** How many of the latest issues, and of the latest pull requests, the scrub reads participants from. */
export const PARTICIPANT_LIMIT = 100;

export class ReportError extends Error {}

/**
 * @typedef {{ title: string, body: string, subject: string, capability: boolean, upstream?: unknown }} Finding
 * @typedef {{ audit: string, findings: Finding[] }} Report
 * @typedef {'drafted' | 'filed here'} Upstream
 * @typedef {import('./lib/finding-rows.mjs').Level} Level
 * @typedef {import('./lib/finding-rows.mjs').Send} Send
 */

/**
 * The agent's report, checked. Throws `ReportError` naming what is wrong.
 * @param {string} text
 * @returns {Report}
 */
export function parseReport(text) {
  /** @type {unknown} */
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new ReportError(`${REPORT} is not JSON (${/** @type {Error} */ (e).message})`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ReportError(`${REPORT} is not a JSON object`);
  const r = /** @type {Record<string, unknown>} */ (raw);
  if (typeof r.audit !== 'string' || r.audit.trim() === '') throw new ReportError(`${REPORT} has no \`audit\` body`);
  const findings = r.findings ?? [];
  if (!Array.isArray(findings)) throw new ReportError(`${REPORT}'s \`findings\` is not an array`);
  return {
    audit: r.audit,
    findings: findings.map((f, i) => {
      if (!f || typeof f !== 'object') throw new ReportError(`${REPORT}'s finding ${i + 1} is not an object`);
      const o = /** @type {Record<string, unknown>} */ (f);
      if (typeof o.title !== 'string' || o.title.trim() === '') throw new ReportError(`${REPORT}'s finding ${i + 1} has no title`);
      if (o.title.length > MAX_TITLE) throw new ReportError(`${REPORT}'s finding ${i + 1} has a title over ${MAX_TITLE} characters`);
      if (typeof o.body !== 'string') throw new ReportError(`${REPORT}'s finding ${i + 1} ("${o.title}") has no body`);
      return {
        title: o.title.trim(), body: o.body, subject: typeof o.subject === 'string' ? o.subject.trim() : '', capability: o.capability === true,
        ...(Object.hasOwn(o, 'upstream') ? { upstream: o.upstream } : {}),
      };
    }),
  };
}

/**
 * Who can act on a finding: the subject decides, and an unknown one goes upstream.
 * @param {Finding} f
 * @returns {{ who: 'adopter' | 'kanon', why: string }}
 */
export function classify(f) {
  const who = Object.hasOwn(SUBJECTS, f.subject) ? SUBJECTS[/** @type {keyof typeof SUBJECTS} */ (f.subject)] : null;
  if (who) return { who, why: `subject \`${f.subject}\`` };
  return { who: 'kanon', why: f.subject ? `subject \`${f.subject}\` is not one of the known subjects, so it was not filed here` : 'no subject, so it was not filed here' };
}

/**
 * Where upstream findings go, from the gate job's `UPSTREAM`: `filed here` only when it says
 * exactly that, and Kanon's default, `drafted`, otherwise. `sent` and `sent with evidence` are
 * drafted too, since a sent finding is also drafted (plan 0006 §3.1), and `level` says what their
 * rows carry: `codes` or `evidence`. `unknown` is set when it said something else, which the step
 * warns about rather than filing on a guess.
 * @param {string | undefined} value
 * @returns {{ upstream: Upstream, unknown?: string, level?: Level }}
 */
export function upstreamChoice(value) {
  const v = String(value ?? '').trim();
  if (v === 'filed here' || v === 'drafted') return { upstream: v };
  const level = levelOf(v);
  if (level) return { upstream: 'drafted', level };
  return v === '' ? { upstream: 'drafted' } : { upstream: 'drafted', unknown: v };
}

/**
 * Is this finding filed in this repository? An adopter-actionable one always is; one only Kanon
 * can act on is when the repository declares `filed here`, and only when its subject is one of
 * the known ones: an unknown subject is never filed on a guess.
 * @param {Finding} f
 * @param {Upstream} upstream
 */
export const filedHere = (f, upstream) => {
  if (classify(f).who === 'adopter') return true;
  return upstream === 'filed here' && Object.hasOwn(SUBJECTS, f.subject);
};

/**
 * Where each finding goes. Pure: the interlock count is passed in, `null` when it couldn't be
 * read (a closed interlock). `upstream` is the repository's declared choice, `drafted` by default.
 * @param {Finding[]} findings
 * @param {number | null} interlock
 * @param {Upstream} [upstream]
 * @returns {{ file: Finding[], held: Array<{ finding: Finding, why: string }>, upstream: Array<{ finding: Finding, why: string }> }}
 */
export function route(findings, interlock, upstream = 'drafted') {
  /** @type {Finding[]} */
  const file = [];
  /** @type {Array<{ finding: Finding, why: string }>} */
  const held = [];
  /** @type {Array<{ finding: Finding, why: string }>} */
  const drafts = [];
  for (const finding of findings) {
    const { why } = classify(finding);
    if (!filedHere(finding, upstream)) { drafts.push({ finding, why }); continue; }
    // The capability anchor searches `audit-summary in:title`, so a filed issue titled so, with
    // a quoted `Watermark:` in its body, could become the anchor. It is never filed.
    if (/audit-summary/i.test(finding.title)) { held.push({ finding, why: 'its title holds `audit-summary`, which the capability anchor searches for' }); continue; }
    // The body's form, as the filing skill's plan command checks an agent's (`K-WORK-14`,
    // kanon#1247): the agent has finished by now, so a finding that breaks it is held, by name.
    const form = bodyProblems(finding.body);
    if (form.length) { held.push({ finding, why: `its body breaks K-WORK-14: ${form.join('; ')}` }); continue; }
    if (!finding.capability) { file.push(finding); continue; }
    if (interlock === null) held.push({ finding, why: 'the capability interlock could not be counted, so it is closed' });
    else if (interlock > THRESHOLD) held.push({ finding, why: `the capability interlock is closed (${interlock} open, more than ${THRESHOLD})` });
    else if (file.some((f) => f.capability)) held.push({ finding, why: 'one capability investigation is filed per run' });
    else file.push(finding);
  }
  return { file, held, upstream: drafts };
}

/** Text this step adds to the audit body never carries a `Watermark:` line the anchor would select. */
export const neutralise = (/** @type {string} */ s) => s.replace(/Watermark(?=[^A-Za-z0-9\n:]*:)/g, 'Watermark (quoted)');

/**
 * The audit issue's body: the agent's audit, what was filed or held, and the Upstream section.
 * `choice` is the repository's declared routing: under `filed here`, a filed finding only Kanon
 * can act on is marked so, and the Upstream section says where those went. `level` is set when
 * the repository sends its findings to Kanon, and `sent` holds, per draft, what was sent of it.
 * @param {{ audit: string, filed: Array<{ title: string, number?: number, error?: string, kanon?: boolean }>,
 *   held: Array<{ finding: Finding, why: string }>, upstream: Array<{ finding: Finding, why: string }>, choice?: Upstream,
 *   level?: Level, sent?: Map<Finding, string> }} o
 */
export function renderAudit({ audit, filed, held, upstream, choice = 'drafted', level, sent = new Map() }) {
  const out = [audit.trimEnd(), '', '## Filed this run', ''];
  if (filed.length === 0 && held.length === 0) out.push('Nothing.');
  for (const f of filed) {
    const title = `${neutralise(f.title)}${f.kanon ? ' (only Kanon can act on it)' : ''}`;
    out.push(f.number ? `- #${f.number} ${title}` : `- **Not filed, the create failed:** ${title} (${f.error ?? 'unknown error'})`);
  }
  for (const h of held) out.push(`- **Held:** ${neutralise(h.finding.title)}: ${h.why}.`);
  out.push('', '## Upstream', '');
  if (choice === 'filed here') {
    out.push('This repository\'s adoption record says `Upstream findings: filed here` (K-LAYOUT-10), so a finding only Kanon can act on (a lane\'s behaviour, a guard, a rule or Kanon\'s library) is filed in this repository, under "Filed this run", and in no other. A finding whose subject is not one of the known subjects is drafted here instead, and was not filed: nothing is filed on a guess.');
  } else if (level) {
    out.push(`Drafts of findings only Kanon can act on: a lane's behaviour, a guard, a rule or Kanon's library. ${sentSentence(level)}`);
  } else {
    out.push('Drafts of findings only Kanon can act on: a lane\'s behaviour, a guard, a rule or Kanon\'s library. Nothing here was filed. Before filing one on Kanon by hand, check that it names nothing of this project, its issues or its data (ADR 0007).');
  }
  out.push('');
  if (upstream.length === 0) out.push('None this run.');
  for (const { finding, why } of upstream) {
    out.push(`### ${neutralise(finding.title)}`, '', `_Routed here by ${why}._`, '', neutralise(finding.body.trim()), '');
    // What was sent, exactly: its text was neutralised before it was sent, so it is shown as is.
    const block = sent.get(finding);
    if (block) out.push(block, '');
  }
  return `${out.join('\n').trimEnd()}\n`;
}

/** GitHub refuses an issue or comment body over 65,536 characters. The rest is room for the role header `signed` adds. */
export const MAX_BODY = 65_536 - 1_000;
const WATERMARK_LINE = /^[^A-Za-z0-9\n]*Watermark[^A-Za-z0-9\n:]*:/m;
const MOVED = '_Too long for this issue\'s body: it is in a comment below._';

/**
 * Lines with whether each one is inside a code fence, and the fence's opening line.
 * @param {string} text
 * @returns {Array<{ line: string, open: string | null }>} `open` is the fence still open AFTER the line
 */
function fenced(text) {
  /** @type {string | null} */
  let open = null;
  return text.split('\n').map((line) => {
    const mark = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (mark) {
      const [, run = '', rest = ''] = mark;
      const was = open === null ? null : (/^\s{0,3}(`{3,}|~{3,})/.exec(open)?.[1] ?? '');
      if (was === null) { if (!(run[0] === '`' && rest.includes('`'))) open = line; }
      else if (run[0] === was[0] && run.length >= was.length && rest.trim() === '') open = null;
    }
    return { line, open };
  });
}

/**
 * Text in pieces of at most `first`, then `limit`, characters, cut between lines. A fence open
 * at a cut is closed there and opened again in the next piece. A line longer than a piece is cut.
 * @param {string} text @param {number} first @param {number} limit
 * @returns {string[]}
 */
function pieces(text, first, limit) {
  /** @type {string[]} */
  const out = [];
  let cur = '';
  let room = first;
  /** @type {string | null} */
  let before = null;
  const cut = () => {
    const close = before === null ? '' : `${/^\s{0,3}(`{3,}|~{3,})/.exec(before)?.[1]}\n`;
    out.push(cur + close);
    cur = before === null ? '' : `${before}\n`;
    room = limit;
  };
  // 200 characters are kept free for a closing fence.
  for (const { line, open } of fenced(text)) {
    let rest = `${line}\n`;
    if (cur && cur.length + rest.length > room - 200) cut();
    while (cur.length + rest.length > room - 200) {
      const take = room - 200 - cur.length;
      cur += `${rest.slice(0, take)}\n`;
      rest = rest.slice(take);
      cut();
    }
    cur += rest;
    before = open;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

/**
 * An audit body that fits in one issue, and the comments that hold the rest (kanon#1544). One
 * that fits is returned as it is. Otherwise the largest sections move to comments, whole, each
 * leaving its heading and a pointer, until the body fits. The section with the `Watermark:` line
 * moves last and never whole: the next run finds its last capability audit by that line in an
 * issue's BODY (`K-SELF-17`), so the line stays there and only the end of its list moves. The
 * `Capability watch:` status line, which the due test reads, stays with its heading too.
 * @param {string} body @param {number} [limit]
 * @returns {{ body: string, comments: string[] }}
 */
export function splitAudit(body, limit = MAX_BODY) {
  if (body.length <= limit) return { body, comments: [] };
  /** @type {string[][]} */
  const groups = [[]];
  /** @type {string | null} */
  let inside = null;
  for (const { line, open } of fenced(body)) {
    if (inside === null && /^(#{1,6}\s|[^A-Za-z0-9]*Ledger delta\b)/.test(line)) groups.push([]);
    groups.at(-1)?.push(line);
    inside = open;
  }
  const sections = groups.filter((g) => g.length).map((g) => {
    const text = g.join('\n');
    const status = g.find((l) => /^Capability watch:/.test(l));
    const heading = /^#{1,6}\s/.test(g[0] ?? '') ? `${g[0]}\n\n` : '';
    return { text, stub: `${heading}${status ? `${status}\n\n` : ''}${MOVED}\n`, anchor: WATERMARK_LINE.test(text), moved: false };
  });
  const shown = () => sections.map((s) => (s.moved ? s.stub : s.text)).join('\n');
  for (const s of sections.filter((x) => !x.anchor && x.text.length > x.stub.length).sort((a, b) => b.text.length - a.text.length)) {
    if (shown().length <= limit) break;
    s.moved = true;
  }
  /** @type {string[]} */
  const overflow = sections.filter((s) => s.moved).map((s) => s.text);
  const anchor = sections.find((s) => s.anchor);
  if (anchor && shown().length > limit) {
    const over = shown().length - limit;
    const [head = '', ...tail] = pieces(anchor.text, Math.max(1_000, anchor.text.length - over - MOVED.length), limit);
    anchor.text = `${head}\n_The list goes on in a comment below._\n`;
    overflow.push(...tail);
  }
  /** @type {string[]} */
  const comments = [];
  for (const piece of overflow.flatMap((t) => (t.length <= limit ? [t] : pieces(t, limit, limit)))) {
    const last = comments.at(-1);
    if (last !== undefined && last.length + piece.length + 2 <= limit) comments[comments.length - 1] = `${last}\n\n${piece}`;
    else comments.push(piece);
  }
  return { body: shown(), comments };
}

/**
 * The next audit's number: one past the highest earlier one, or 1.
 * @param {string[]} titles
 */
export function nextAuditNumber(titles) {
  const ns = titles.map((t) => AUDIT_NUMBER.exec(t)?.[1]).filter(Boolean).map(Number);
  return ns.length ? Math.max(...ns) + 1 : 1;
}

/** @param {string} url an issue's URL, as `gh issue create` prints it */
const issueNumber = (url) => {
  const m = /\/issues\/(\d+)\s*$/.exec(url.trim());
  if (!m) throw new Error(`gh printed no issue URL: ${url.trim().slice(0, 120)}`);
  return Number(m[1]);
};

/**
 * @typedef {(args: string[], input?: string) => string} Gh
 */

/**
 * The logins of the latest issues' and pull requests' participants (plan 0006 §4.2): authors,
 * assignees, commenters, reviewers and requested reviewers, which the agent read. Throws when
 * either list can't be read: the caller then withholds every text.
 * @param {string} repo @param {Gh} gh
 * @returns {string[]}
 */
export function readParticipants(repo, gh) {
  /** @type {Set<string>} */
  const logins = new Set();
  /** @param {unknown} u */
  const add = (u) => {
    const login = /** @type {{ login?: unknown } | null} */ (u)?.login;
    if (typeof login === 'string' && login) logins.add(login);
  };
  /** @param {unknown} v @returns {any[]} */
  const list = (v) => (Array.isArray(v) ? v : []);
  const read = (/** @type {string} */ kind, /** @type {string} */ fields) =>
    list(JSON.parse(gh([kind, 'list', '--repo', repo, '--state', 'all', '--limit', String(PARTICIPANT_LIMIT), '--json', fields])));
  for (const x of [...read('issue', 'author,assignees,comments'), ...read('pr', 'author,assignees,comments,latestReviews,reviewRequests')]) {
    add(x.author);
    for (const a of list(x.assignees)) add(a);
    for (const c of list(x.comments)) add(c?.author);
    for (const r of list(x.latestReviews)) add(r?.author);
    for (const r of list(x.reviewRequests)) add(r);
  }
  return [...logins];
}

/**
 * The scrub's context for this run (plan 0006 §4.2), or why it can't be had. The collaborators
 * are read where the token may list them; their absence is a notice, not a withheld text. The
 * telemetry Explorer's filing step builds its context here too (the Owner's decision on
 * kanon#606), so both lanes fail closed the same way; `lane` only names the notice.
 * @param {string} repo @param {Gh} gh @param {Send} send @param {(line: string) => void} log
 * @param {string} [lane]
 * @returns {{ context?: import('../actions/agent-telemetry/scrub.mjs').Context, contextProblem?: string }}
 */
export function scrubContext(repo, gh, send, log, lane = 'overseer') {
  if (send.nameHashes === null) return { contextProblem: 'the App register\'s names were not read in the gate job' };
  /** @type {string[]} */
  let participants;
  try {
    participants = readParticipants(repo, gh);
  } catch (e) {
    return { contextProblem: `the run's issue and pull request participants could not be read (${String(/** @type {Error} */ (e).message).split('\n')[0]})` };
  }
  /** @type {string[]} */
  let collaborators = [];
  try {
    collaborators = gh(['api', `repos/${repo}/collaborators`, '--paginate', '--jq', '.[].login']).split('\n').map((l) => l.trim()).filter(Boolean);
  } catch (e) {
    log(`::notice title=${lane} finding rows::the repository's collaborators could not be listed (${String(/** @type {Error} */ (e).message).split('\n')[0]}), so the scrub removes the other names it reads (plan 0006 §4.2)`);
  }
  const names = nameContext({ repository: repo, actor: send.actor ?? '', participants, collaborators });
  return { context: { nameHashes: new Set([...send.nameHashes, ...names]), kanonFiles: send.isKanonFile } };
}

/**
 * The finding rows of this run's drafts (plan 0006 §5, step 1): one per draft whose subject is
 * Kanon's, written in one go, and what each draft shows of it, set into `sent`. Returns 1 when
 * the rows couldn't be written, which reds the step, and 0 otherwise.
 * @param {{ repo: string, gh: Gh, log: (line: string) => void, level: Level, send: Send | undefined,
 *   drafts: Array<{ finding: Finding }>, sent: Map<Finding, string> }} o
 */
function sendFindings({ repo, gh, log, level, send, drafts, sent }) {
  if (!send) {
    log('::warning title=overseer finding rows::the repository sends its upstream findings to Kanon, but this step was given nowhere to write their rows, so none was sent');
    return 0;
  }
  const kanon = drafts.filter(({ finding }) => FINDING_SUBJECTS.includes(finding.subject));
  for (const { finding } of drafts) {
    if (!kanon.some((k) => k.finding === finding)) sent.set(finding, `**Not sent to Kanon:** its subject is not one of Kanon's (${FINDING_SUBJECTS.map((x) => `\`${x}\``).join(', ')}), so it was drafted only.`);
  }
  if (kanon.length === 0) return 0;
  const items = kanon.map(({ finding }) => {
    const u = readUpstream(finding.upstream, send.isKanonFile);
    // Neutralised before the scrub, so the text sent is the text the audit shows.
    return { subject: finding.subject, ...u, evidence: neutralise(u.evidence), suggested_fix: neutralise(u.suggested_fix) };
  });
  const needsContext = level === 'evidence' && items.some((i) => i.evidence || i.suggested_fix);
  const { context, contextProblem } = needsContext ? scrubContext(repo, gh, send, log) : {};
  const { rows, outcomes } = buildRows({ reporter: 'overseer', level, items, send, context, contextProblem });
  if (rows.length) {
    try {
      send.write(rows);
    } catch (e) {
      const why = String(/** @type {Error} */ (e).message).split('\n')[0] ?? '';
      log(`::error title=overseer finding rows::${why}: the ${rows.length} finding row(s) of this run were not written, so none was sent to Kanon`);
      for (const { finding } of kanon) sent.set(finding, notWritten(why));
      return 1;
    }
  }
  kanon.forEach(({ finding }, i) => sent.set(finding, renderSent(/** @type {import('./lib/finding-rows.mjs').Outcome} */ (outcomes[i]))));
  log(`${rows.length} finding row(s) written for Kanon's telemetry store, at \`${level}\`, of ${kanon.length} upstream finding(s) whose subject is Kanon's`);
  return 0;
}

/**
 * The whole step. Returns the exit code; prints its annotations through `log`. `upstream` is the
 * repository's declared routing for findings only Kanon can act on, as the gate job read it
 * (`UPSTREAM`): `filed here`, or anything else for `drafted`, warning on a value it doesn't know.
 * With `sent` or `sent with evidence`, `send` is where its rows go, and the run they belong to.
 * `persona` is the Overseer's, as the gate job read it (`PERSONA`), or null for the role's name.
 * @param {{ repo: string, text: string | null, agentOutcome: string, gh: Gh, interlock?: (repo: string, gh: Gh) => { count: number },
 *   log?: (line: string) => void, upstream?: string, send?: Send, persona?: string | null }} o
 * @returns {number}
 */
export function fileAudit({ repo, text, agentOutcome, gh, interlock = countInterlock, log = console.log, upstream: declared, send, persona = null }) {
  if (text === null) {
    log(`::error title=overseer produced nothing::The agent wrote no ${REPORT}, so nothing was filed and the whole audit was lost (the agent step's outcome: ${agentOutcome || 'unknown'}). Why it stopped is on this run's \`overseer\` telemetry row: its \`outcome\` and \`terminal_reason\`.`);
    return 1;
  }
  /** @type {Report} */
  let report;
  try {
    report = parseReport(text);
  } catch (e) {
    log(`::error title=overseer produced nothing::${/** @type {Error} */ (e).message}, so nothing was filed and the whole audit was lost (the agent step's outcome: ${agentOutcome || 'unknown'}).`);
    return 1;
  }
  let failed = 0;
  const { upstream: choice, unknown, level } = upstreamChoice(declared);
  if (unknown !== undefined) {
    log(`::warning title=overseer upstream choice::the lane passed \`${unknown}\`, which is neither \`drafted\` nor \`filed here\`, so findings only Kanon can act on are drafted, not filed (K-LAYOUT-10)`);
  }

  /** @type {number | null} */
  let count = null;
  if (report.findings.some((f) => f.capability && filedHere(f, choice))) {
    try {
      count = interlock(repo, gh).count;
    } catch (e) {
      log(`::warning title=capability interlock::could not count it (${String(/** @type {Error} */ (e).message).split('\n')[0]}); it is closed, so no capability investigation is filed`);
    }
  }
  const { file, held, upstream } = route(report.findings, count, choice);
  /** @type {Map<Finding, string>} */
  const sent = new Map();
  if (level) failed += sendFindings({ repo, gh, log, level, send, drafts: upstream, sent });

  /** @type {Array<{ title: string, number?: number, error?: string, kanon?: boolean }>} */
  const filed = [];
  for (const f of file) {
    const kanon = classify(f).who === 'kanon' ? { kanon: true } : {};
    try {
      const routed = routing([...LABELS, ...(f.capability ? ['capability'] : [])]);
      const number = issueNumber(gh(['issue', 'create', '--repo', repo, '--title', f.title, '--body-file', '-', ...routed], signed(f.body, 'Overseer', persona)));
      filed.push({ title: f.title, number, ...kanon });
      log(`filed #${number}: ${f.title}`);
    } catch (e) {
      failed += 1;
      const error = String(/** @type {Error} */ (e).message).split('\n')[0] ?? '';
      filed.push({ title: f.title, error, ...kanon });
      log(`::error title=overseer finding not filed::"${f.title}": ${error}`);
    }
  }

  /** @type {Array<{ number: number, title: string, state: string }>} */
  let prior;
  let audit;
  /** @type {string[]} */
  let comments = [];
  try {
    // A listing by label, not a search (kanon#1322): search can answer nothing for a query that
    // has matches, which would number this audit #1 and supersede no open one. The titles are
    // matched by `AUDIT_NUMBER` below, so the label alone narrows the listing.
    prior = JSON.parse(gh(['issue', 'list', '--repo', repo, '--label', 'agent:overseer', '--state', 'all', '--limit', '200',
      '--json', 'number,title,state']));
    const n = nextAuditNumber(prior.map((p) => p.title));
    const split = splitAudit(renderAudit({ audit: report.audit, filed, held, upstream, choice, ...(level ? { level, sent } : {}) }));
    const { body } = split;
    comments = split.comments;
    audit = issueNumber(gh(['issue', 'create', '--repo', repo, '--title', auditTitle(n), '--body-file', '-', ...routing(LABELS)], signed(body, 'Overseer', persona)));
  } catch (e) {
    log(`::error title=overseer audit not filed::${String(/** @type {Error} */ (e).message).split('\n')[0]}`);
    return 1;
  }
  log(`filed the audit #${audit}: ${upstream.length} upstream draft(s), ${filed.length - failed} finding(s) filed, ${held.length} held`);
  if (comments.length) log(`::warning title=overseer audit split::the audit is over GitHub's size limit for one issue, so ${comments.length} comment(s) on #${audit} hold the rest`);
  comments.forEach((c, i) => {
    try {
      gh(['issue', 'comment', String(audit), '--repo', repo, '--body-file', '-'], signed(c, 'Overseer', persona));
    } catch (e) {
      failed += 1;
      log(`::error title=overseer audit incomplete::comment ${i + 1} of ${comments.length} on #${audit} was not posted, so that part of the audit is lost: ${String(/** @type {Error} */ (e).message).split('\n')[0]}`);
    }
  });

  for (const p of prior.filter((x) => x.state === 'OPEN' && AUDIT_NUMBER.test(x.title) && x.number !== audit)) {
    try {
      gh(['issue', 'comment', String(p.number), '--repo', repo, '--body', signed(`Superseded by #${audit}.`, 'Overseer', persona)]);
      gh(['issue', 'close', String(p.number), '--repo', repo]);
    } catch (e) {
      failed += 1;
      log(`::error title=prior audit not closed::#${p.number}: ${String(/** @type {Error} */ (e).message).split('\n')[0]}`);
    }
  }

  if (agentOutcome === 'failure') {
    log(`::warning title=overseer exited non-zero after writing its audit::The agent exited non-zero, but its ${REPORT} was complete and valid, so the audit #${audit} was filed. Why it exited is on this run's \`overseer\` telemetry row.`);
  }
  return failed > 0 ? 1 : 0;
}

/* c8 ignore start */
const IS_CLI = isCliEntry(import.meta.url);
if (IS_CLI) {
  if (!process.env.GITHUB_REPOSITORY) {
    console.error('overseer-file: GITHUB_REPOSITORY must be set');
    process.exit(2);
  }
  /** @type {Gh} */
  const gh = (args, input) => {
    beforeApply(args, (a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
    return execFileSync('gh', args, { encoding: 'utf8', input, maxBuffer: 64 * 1024 * 1024 });
  };
  process.exitCode = fileAudit({
    repo: process.env.GITHUB_REPOSITORY,
    upstream: process.env.UPSTREAM,
    persona: process.env.PERSONA || null,
    text: (() => { const at = process.env.REPORT_PATH || REPORT; return existsSync(at) ? readFileSync(at, 'utf8') : null; })(),
    agentOutcome: String(process.env.AGENT_OUTCOME ?? ''),
    gh,
    send: sendFromEnv(process.env),
  });
}
/* c8 ignore stop */
