#!/usr/bin/env node
// The upgrade lane: it files one `Upgrade Kanon to <target>` issue for the Implementer when the
// repository opts in and a later Kanon release is out (`[LANE-25]`, `[LANE-26]`; project #1718's
// brief, Issue B, and the Owner's answer to its plan of 2026-12-25). `agent-upgrade.yml` runs it,
// on a daily schedule and on dispatch, as the Lead on the Author App's token.
//
// ── WHAT IT DOES, EACH RUN ──────────────────────────────────────────────────
//  1. THE CHOICE: `Kanon upgrades` in the adoption record on the default branch
//     (`scripts/lib/kanon-upgrades.mjs`). A malformed or unreadable record fails the run. `off`
//     ends it here: it files, labels, edits, comments on and closes nothing, and reads no further.
//  2. THE PIN: the one Kanon release the callers under `.github/` pin, read from the checkout of
//     the default branch as `kanon doctor` reads it (`callerPins`).
//  3. THE TARGET: `resolveUpgradeTarget` (`scripts/lib/upgrade-target.mjs`). No target ends it,
//     and the summary gives the resolver's `why`.
//  4. THE ISSUE. The lane's own upgrade issue is one the Author App opened that carries the
//     marker `<!-- kanon:upgrade target=<tag> -->` right after the Lead's header, where the lane
//     writes it; nothing else is, whatever its title. A marker copied into an issue anyone else
//     opened, or quoted in one the App opened for another role, counts toward nothing (the Owner's
//     change 1).
//     - none open: it files one, on the pipeline's milestone (`plan()`), labelled
//       `agent:implement` — unless its own issue for this same target was closed as not planned,
//       which is a person skipping that release: then it files nothing until a newer target (the
//       Owner's change 2);
//     - one open at the target or a later one: it changes nothing;
//     - one open at an older target that no open pull request closes: it retargets it (its title,
//       its body with its marker, written again for the new target, and one comment);
//     - one open at an older target that an open pull request closes: it comments once naming the
//       newer release, with `<!-- kanon:upgrade-noted target=<tag> -->`, and changes nothing else.
//       Only a comment the Author App wrote counts as that note;
//     - more than one open: "at most one" is broken, so it touches none and fails, naming them.
// The only label it ever writes is `agent:implement`, on an issue it files itself, so it never
// labels an issue that carries `decision:needed` (`[LANE-26]`).
//
// NOTHING HERE READS THE REPOSITORY'S NAME OR OWNER TO DECIDE (`[LANE-24]`): `GITHUB_REPOSITORY`
// is only where it reads and writes.
//
// SAFE BY DEFAULT: without APPLY=1 (or --apply) it says what it would do and writes nothing.
// FAILS LOUD: unlike the sweep's steps, a read that fails fails the run, which `workflow-health`
// reports for a caller that keeps failing. The lane must never file an upgrade on a guess.
//
// DEPENDENCY-FREE: `node:` and `gh` only (`K-SELF-8`).
//
// Env: GH_TOKEN (the Author App's token, minted for the Lead: the issue reads and writes),
// READ_TOKEN (the workflow token: the record on the default branch and Kanon's public
// repository), GITHUB_REPOSITORY (required), APPLY.

import { execFileSync } from 'node:child_process';
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { callerPins } from '../cli/doctor.mjs';
import { appLogin, appPersona } from './app-register.mjs';
import { PIPELINE_MILESTONE, plan } from './issue-triage-defaults.mjs';
import { isCliEntry } from './lib/cli-entry.mjs';
import { LABEL as CHOICE_LABEL, readKanonUpgradesFrom } from './lib/kanon-upgrades.mjs';
import { beforeApply } from './lib/labels.mjs';
import { openMilestoneNumber } from './lib/milestones.mjs';
import { roleMarker, signed, slugOf } from './lib/role-marker.mjs';
import { KANON_REPO, releaseRank, resolveUpgradeTarget } from './lib/upgrade-target.mjs';

/** The upgrade issue's title, before its target. */
export const TITLE = 'Upgrade Kanon to';

/** The issue's marker, before its target: the only way the lane knows its own issue. */
export const MARKER_PREFIX = '<!-- kanon:upgrade target=';

/** The note's marker, before the newer target it names: one note per newer target. */
export const NOTED_PREFIX = '<!-- kanon:upgrade-noted target=';

/** The label an upgrade issue is filed with, and the only label the lane writes. */
export const LABEL = 'agent:implement';

/** @param {string} target */
export const marker = (target) => `${MARKER_PREFIX}${target} -->`;
/** @param {string} target */
export const notedMarker = (target) => `${NOTED_PREFIX}${target} -->`;

const MARKED = /^<!-- kanon:upgrade target=([^\s>]+) -->$/;

/**
 * The first line of a post the lane wrote, after its signature: `signed()` opens each with the
 * Lead's header line and a blank line, and the lane puts its marker next. Null when the body has
 * another shape. The Author App posts for other roles too, and some of them quote what they read,
 * so a marker anywhere else in a body is a quotation, never the lane's (the Owner's change 1).
 * @param {string | null | undefined} body
 */
function firstLine(body) {
  const [header = '', blank, first = ''] = String(body ?? '').split(/\r?\n/, 3);
  return header.endsWith(roleMarker('Lead')) && blank === '' ? first : null;
}

/**
 * The target the marker of an issue the lane wrote names, or null.
 * @param {string | null | undefined} body
 */
export function markedTarget(body) {
  return MARKED.exec(firstLine(body) ?? '')?.[1] ?? null;
}

/** A login as `gh` gives it, for a comparison. @param {unknown} login */
const bare = (login) => slugOf(login).toLowerCase();

/**
 * Whether `a` is the same release as `b` or later. An unparseable `a` is never.
 * @param {string} a @param {string} b
 */
function atLeast(a, b) {
  const x = releaseRank(a);
  const y = releaseRank(b);
  if (!x || !y) return false;
  return ([0, 1, 2, 3].map((i) => Number(x[i]) - Number(y[i])).find((d) => d !== 0) ?? 0) >= 0;
}

/** @typedef {{ number: number, title: string, body: string | null, author: { login: string }, labels?: string[], state_reason?: string | null }} IssueRow */
/** @typedef {(args: string[], opts?: object) => string} Gh */

const ISSUE_JQ = '.[] | select(.pull_request == null) | select((.body // "") | contains("kanon:upgrade target=")) | {number, title, body, author: {login: .user.login}, labels: [.labels[].name], state_reason}';

/** @param {string} out */
const jsonLines = (out) => String(out ?? '').split('\n').filter(Boolean).map((l) => JSON.parse(l));

/**
 * The lane's own issues among `rows`: opened by the Author App, in the shape the lane writes.
 * @param {IssueRow[]} rows @param {string} lead
 */
export function ownIssues(rows, lead) {
  return rows.filter((i) => markedTarget(i.body) !== null && bare(i.author?.login) === bare(lead));
}

/**
 * The pull requests open now that GitHub says close the issue.
 * @param {Gh} gh @param {string} repo @param {number} number
 * @returns {number[]}
 */
function closingPrs(gh, repo, number) {
  const [owner, name] = repo.split('/');
  const query = 'query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { issue(number: $number) { closedByPullRequestsReferences(first: 50, includeClosedPrs: false) { nodes { number state } pageInfo { hasNextPage } } } } }';
  const data = JSON.parse(gh(['api', 'graphql', '-f', `query=${query}`, '-F', `owner=${owner}`, '-F', `name=${name}`, '-F', `number=${number}`]));
  const conn = data?.data?.repository?.issue?.closedByPullRequestsReferences;
  if (!conn) throw new Error(`#${number}'s closing pull requests couldn't be read`);
  return (conn.nodes ?? []).filter((/** @type {any} */ p) => p?.state === 'OPEN').map((/** @type {any} */ p) => Number(p.number));
}

/**
 * The issue's body: the marker, the pin it upgrades from, the target and why.
 * @param {{ target: string, pin: string, why: string, choice: string }} r
 */
export function issueBody({ target, pin, why, choice }) {
  return [
    marker(target),
    '',
    `Upgrade Kanon from \`${pin}\`, the release this repository's callers pin, to [\`${target}\`](https://github.com/${KANON_REPO}/releases/tag/${target}): ${why}.`,
    '',
    '## What must be true',
    '',
    `Every Kanon pin, the plugin's declared \`ref\` and each caller change \`${target}\` asks for are at \`${target}\`, as \`kanon doctor --to ${target}\` and \`${target}\`'s \`lane-check\` say, and what only a person can do is listed rather than done.`,
    '',
    `_Filed by the upgrade lane (\`scripts/upgrade-lane.mjs\`) because the adoption record's \`${CHOICE_LABEL}\` is \`${choice}\`. While no pull request closes this issue, the lane retargets it to a newer release. Close it as not planned to skip \`${target}\`: the lane then files nothing until a release later than it._`,
  ].join('\n');
}

/**
 * One run of the lane.
 * @param {{ repo: string, lead: string, apply: boolean, readRun: Gh,
 *   api: (path: string) => any, gh: Gh, pins: () => Map<string, string[]>, say: (line: string) => void }} io
 *   `readRun`: `gh` with the workflow token, for the record; `api`: a REST GET of Kanon's public
 *   repository, for the target; `gh`: the Author App's token, for the issues.
 */
export function upgradeLane({ repo, lead, apply, readRun, api, gh, pins, say }) {
  /** @type {string[]} */
  const notes = [];
  const choice = readKanonUpgradesFrom(repo, readRun, (l) => notes.push(l));
  if (choice === 'off') {
    say(`Upgrade lane: \`${CHOICE_LABEL}\` is \`off\` (${notes.length ? notes.join('; ') : 'the adoption record says so'}), so it files, labels, edits, comments on and closes nothing.`);
    return;
  }
  say(`Upgrade lane: \`${CHOICE_LABEL}\` is \`${choice}\`.`);
  const r = resolveUpgradeTarget({ choice, pins: pins(), api });
  say(`Pin: ${r.pin ? `\`${r.pin}\`` : 'none'}.`);
  if (!r.target || !r.pin) {
    say(`No target: ${r.why}. It files nothing.`);
    return;
  }
  const target = r.target;
  say(`Target: \`${target}\` — ${r.why}.`);
  const title = `${TITLE} ${target}`;

  const open = ownIssues(jsonLines(gh(['api', '--paginate', `repos/${repo}/issues?state=open&per_page=100`, '--jq', ISSUE_JQ])), lead);
  if (open.length > 1) {
    throw new Error(`${open.length} open upgrade issues carry the lane's marker, ${open.map((i) => `#${i.number} (\`${markedTarget(i.body)}\`)`).join(', ')}, and the lane keeps at most one ([LANE-26]): close all but one, and the next run carries on from it. It touched none of them.`);
  }

  const [issue] = open;
  if (issue) {
    const at = /** @type {string} */ (markedTarget(issue.body));
    if (atLeast(at, target)) {
      say(`Left alone: #${issue.number} is the upgrade to \`${at}\`, which is \`${target}\` or later.`);
      return;
    }
    const prs = closingPrs(gh, repo, issue.number);
    if (prs.length) {
      const comments = jsonLines(gh(['api', '--paginate', `repos/${repo}/issues/${issue.number}/comments?per_page=100`, '--jq', '.[] | {body, author: {login: .user.login}}']));
      const noted = comments.some((c) => bare(c.author?.login) === bare(lead) && firstLine(c.body) === notedMarker(target));
      const by = prs.map((n) => `#${n}`).join(', ');
      if (noted) {
        say(`Left alone: #${issue.number}, the upgrade to \`${at}\`, is closed by ${by}, and already names \`${target}\`.`);
        return;
      }
      const body = [notedMarker(target), `\`${target}\` is out, later than this issue's \`${at}\`: ${r.why}. ${prs.length > 1 ? 'Pull requests' : 'Pull request'} ${by} already ${prs.length > 1 ? 'close' : 'closes'} this issue at \`${at}\`, so the lane changes nothing here. Once it merges, the next run files the upgrade to \`${target}\`.`].join('\n');
      if (!apply) { say(`Would note \`${target}\` on #${issue.number}, which ${by} closes (dry run).`); return; }
      gh(['issue', 'comment', String(issue.number), '--repo', repo, '--body', signed(body, 'Lead', appPersona('Lead'))]);
      say(`Noted \`${target}\` on #${issue.number}, the upgrade to \`${at}\`, which ${by} closes.`);
      return;
    }
    if (!apply) { say(`Would retarget #${issue.number} from \`${at}\` to \`${target}\` (dry run).`); return; }
    // The body is the lane's own, so it is written again for the new target, marker and all: a
    // body that kept the old target's words beside the new marker would say two things.
    gh(['issue', 'edit', String(issue.number), '--repo', repo, '--title', title, '--body', signed(issueBody({ target, pin: r.pin, why: r.why, choice }), 'Lead', appPersona('Lead'))]);
    gh(['issue', 'comment', String(issue.number), '--repo', repo, '--body', signed(`Retargeted from \`${at}\` to [\`${target}\`](https://github.com/${KANON_REPO}/releases/tag/${target}): ${r.why}. No open pull request closes this issue, so it now asks for \`${target}\`, from the pin \`${r.pin}\`.`, 'Lead', appPersona('Lead'))]);
    say(`Retargeted #${issue.number} from \`${at}\` to \`${target}\`.`);
    return;
  }

  // None open. A person who closed the lane's own issue for this target as not planned skipped it.
  const closed = ownIssues(jsonLines(gh(['api', '--paginate', `repos/${repo}/issues?state=closed&creator=${encodeURIComponent(`${slugOf(lead)}[bot]`)}&per_page=100`, '--jq', ISSUE_JQ])), lead);
  const skipped = closed.find((i) => markedTarget(i.body) === target && i.state_reason === 'not_planned');
  if (skipped) {
    say(`Skipped: #${skipped.number}, the upgrade to \`${target}\`, was closed as not planned, so the lane files nothing until a newer target.`);
    return;
  }

  const routed = plan([LABEL], { subject: 'pipeline' });
  const milestone = openMilestoneNumber((path) => JSON.parse(gh(['api', path])), repo, routed.milestone);
  if (milestone === null) {
    throw new Error(`no open milestone titled "${PIPELINE_MILESTONE}" could be read in ${repo}, where the upgrade issue goes (K-WORK-4): create it, and the next run files the upgrade to \`${target}\`. It filed nothing.`);
  }
  if (!apply) { say(`Would file "${title}" on ${routed.milestone}, labelled \`${LABEL}\` (dry run).`); return; }
  const url = gh(['issue', 'create', '--repo', repo, '--title', title, '--body', signed(issueBody({ target, pin: r.pin, why: r.why, choice }), 'Lead', appPersona('Lead')), ...routed.args]).trim();
  say(`Filed ${url}, "${title}", on ${routed.milestone}, labelled \`${LABEL}\`.`);
}

/**
 * The files under `.github/` that can pin Kanon, by path, from a checkout.
 * @param {string} root
 * @returns {Map<string, string>}
 */
export function githubTexts(root) {
  /** @type {Map<string, string>} */
  const texts = new Map();
  let entries;
  try {
    entries = readdirSync(join(root, '.github'), { recursive: true, withFileTypes: true });
  } catch {
    return texts;
  }
  for (const e of entries) {
    if (!e.isFile() || !/\.ya?ml$/.test(e.name)) continue;
    const abs = join(e.parentPath, e.name);
    texts.set(abs.slice(root.length + 1).split('\\').join('/'), readFileSync(abs, 'utf8'));
  }
  return texts;
}

/* c8 ignore start — the CLI: `gh` and the environment around `upgradeLane`. */
if (isCliEntry(import.meta.url)) {
  const REPO = process.env.GITHUB_REPOSITORY;
  if (!REPO) {
    console.error('upgrade-lane: GITHUB_REPOSITORY must be set');
    process.exit(2);
  }
  const APPLY = process.env.APPLY === '1' || process.argv.includes('--apply');
  const say = (/** @type {string} */ line) => {
    console.log(line);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n\n`);
  };
  const readEnv = { ...process.env, GH_TOKEN: process.env.READ_TOKEN || process.env.GH_TOKEN };
  /** @type {Gh} */
  const readRun = (args, opts = {}) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: readEnv, ...opts });
  const api = (/** @type {string} */ path) => {
    try {
      const out = execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: readEnv, stdio: ['ignore', 'pipe', 'pipe'] });
      return out.trim() ? JSON.parse(out) : null;
    } catch (e) {
      const text = String(/** @type {{ stderr?: unknown }} */ (e)?.stderr || /** @type {Error} */ (e)?.message || e).trim();
      const status = /HTTP (\d{3})/.exec(text)?.[1] ?? (/Not Found/.test(text) ? '404' : null);
      throw Object.assign(new Error(`${path}: ${text}`), { status: status ? Number(status) : null });
    }
  };
  // Create-before-apply (`K-WORK-12`): `gh issue create` fails on a label the repository lacks.
  /** @type {Gh} */
  const gh = (args) => {
    beforeApply(args, (a) => execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
    return execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  };
  try {
    upgradeLane({
      repo: REPO, lead: appLogin('Lead'), apply: APPLY,
      readRun, api, gh, pins: () => callerPins(githubTexts(process.cwd())), say,
    });
    if (!APPLY) say('_A dry run: tick `apply` on a dispatch to write._');
  } catch (e) {
    const message = String(/** @type {Error} */ (e)?.message ?? e);
    console.log(`::error title=upgrade-lane::${message.split('\n')[0]}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `Upgrade lane **failed**: ${message}\n`);
    process.exit(1);
  }
}
/* c8 ignore stop */
