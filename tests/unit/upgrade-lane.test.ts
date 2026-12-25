import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { MARKER_PREFIX, NOTED_PREFIX, TITLE, marker, markedTarget, notedMarker, upgradeLane } from '../../scripts/upgrade-lane.mjs';
import { KANON_REPO } from '../../scripts/lib/upgrade-target.mjs';
import { PIPELINE_MILESTONE } from '../../scripts/issue-triage-defaults.mjs';

/**
 * The upgrade lane (project #1718's brief, Issue B; `[LANE-25]`, `[LANE-26]`). It runs no model:
 * it reads the `Kanon upgrades` choice from the default branch, resolves the target, and files,
 * retargets or notes one `Upgrade Kanon to <target>` issue for the Implementer.
 *
 * The Owner's answer to the plan (2026-12-25) adds three things this holds too: a marker counts
 * only when the lane wrote it (on an issue the Author App opened, or a comment it wrote), a
 * release whose issue a person closed as not planned stays skipped until a newer one, and the
 * token may hold Pull requests read for the closing pull request lookup.
 *
 * GitHub is a double: each case says what the repository and Kanon's repository hold, and every
 * write the lane makes is recorded.
 */

const REPO = 'example-org/example-app';
const LEAD = 'example-author';
const BOT = `${LEAD}[bot]`;

type Comment = { body: string, author: string };
type Issue = {
  number: number, title: string, body: string, author: string, state?: 'open' | 'closed',
  state_reason?: string | null, labels?: string[], comments?: Comment[], closingPrs?: Array<{ number: number, state: string }>,
  pr?: boolean,
};
type World = {
  record?: string | null,
  latest?: string | null,
  issues?: Issue[],
  milestones?: string[],
};

const RECORD = (value: string) => `# Adoption\n\n## Choices\n\n- **Kanon upgrades:** \`${value}\`\n`;

/** The repository and Kanon's, as the lane reads and writes them. */
function github(w: World) {
  const writes: string[][] = [];
  const reads: string[][] = [];
  const issues = w.issues ?? [];
  const milestones = w.milestones ?? [PIPELINE_MILESTONE];
  let next = 900;

  // The choice's reader: the record on the default branch, with the workflow token.
  const readRun = (args: string[]) => {
    reads.push(args);
    if (args[0] === 'api' && args[1] === `repos/${REPO}` && args.includes('.default_branch')) return 'main\n';
    if (args[0] === 'api' && String(args[1]).startsWith(`repos/${REPO}/contents/docs/qa/adoption.md`)) {
      if (w.record === null || w.record === undefined) throw Object.assign(new Error('gh: Not Found (HTTP 404)'), { stderr: 'gh: Not Found (HTTP 404)' });
      return w.record;
    }
    throw new Error(`unexpected read: ${args.join(' ')}`);
  };

  // Kanon's public repository, as the target's resolver reads it.
  const api = (path: string) => {
    reads.push(['api', path]);
    if (path === `repos/${KANON_REPO}/releases/latest`) {
      if (!w.latest) throw Object.assign(new Error(`${path}: Not Found (HTTP 404)`), { status: 404 });
      return { tag_name: w.latest };
    }
    throw new Error(`unexpected Kanon read: ${path}`);
  };

  const row = (i: Issue) => JSON.stringify({ number: i.number, title: i.title, body: i.body, author: { login: i.author }, labels: i.labels ?? [], state_reason: i.state_reason ?? null });

  // The Author App's token: the issues it lists, reads and writes.
  const gh = (args: string[]) => {
    const [a, b, c] = args;
    if (a === 'api' && b === '--paginate' && c === `repos/${REPO}/issues?state=open&per_page=100`) {
      reads.push(args);
      return issues.filter((i) => (i.state ?? 'open') === 'open' && !i.pr).map(row).join('\n');
    }
    if (a === 'api' && b === '--paginate' && c === `repos/${REPO}/issues?state=closed&creator=${encodeURIComponent(BOT)}&per_page=100`) {
      reads.push(args);
      return issues.filter((i) => i.state === 'closed' && i.author === BOT && !i.pr).map(row).join('\n');
    }
    const comments = a === 'api' && b === '--paginate' ? new RegExp(`^repos/${REPO}/issues/(\\d+)/comments\\?per_page=100$`).exec(String(c)) : null;
    if (comments) {
      reads.push(args);
      const issue = issues.find((i) => i.number === Number(comments[1]));
      return (issue?.comments ?? []).map((x) => JSON.stringify({ body: x.body, author: { login: x.author } })).join('\n');
    }
    if (a === 'api' && b === 'graphql') {
      reads.push(args);
      const n = Number(/^number=(\d+)$/.exec(args.find((x) => x.startsWith('number=')) ?? '')?.[1]);
      const issue = issues.find((i) => i.number === n);
      return JSON.stringify({ data: { repository: { issue: { closedByPullRequestsReferences: { nodes: issue?.closingPrs ?? [], pageInfo: { hasNextPage: false } } } } } });
    }
    if (a === 'api' && String(b).startsWith(`repos/${REPO}/milestones?state=open`)) {
      reads.push(args);
      return JSON.stringify(milestones.map((title, k) => ({ number: k + 1, title })));
    }
    if (a === 'issue') {
      writes.push(args);
      if (b === 'create') { next += 1; return `https://github.com/${REPO}/issues/${next}\n`; }
      return '';
    }
    throw new Error(`unexpected gh call: ${args.join(' ')}`);
  };
  return { readRun, api, gh, writes, reads };
}

const own = (number: number, target: string, extra: Partial<Issue> = {}): Issue => ({
  number, title: `${TITLE} ${target}`, body: `**Lead** <!-- kanon:role=lead -->\n\n${marker(target)}\nUpgrade.`, author: BOT, ...extra,
});

function run(w: World, { apply = true, pins = new Map([['v1.2.0', ['.github/workflows/agent-review.yml']]]) } = {}) {
  const g = github(w);
  const lines: string[] = [];
  let error: Error | null = null;
  try {
    upgradeLane({ repo: REPO, lead: LEAD, apply, readRun: g.readRun, api: g.api, gh: g.gh, pins: () => pins, say: (l: string) => lines.push(l) });
  } catch (e) {
    error = e as Error;
  }
  return { ...g, lines, summary: lines.join('\n'), error };
}

/** Every argument of every write, flattened, for "it never wrote X". */
const flat = (writes: string[][]) => writes.flat();
const after = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

describe('the markers', () => {
  it('names the target in the issue marker and in the noted marker, and reads them back', () => {
    expect(marker('v1.3.0')).toBe(`${MARKER_PREFIX}v1.3.0 -->`);
    expect(notedMarker('v1.3.0')).toBe(`${NOTED_PREFIX}v1.3.0 -->`);
    const header = '**Lead** <!-- kanon:role=lead -->';
    expect(markedTarget(`${header}\n\n${marker('candidate-v1.3.0')}\ny`)).toBe('candidate-v1.3.0');
    // GitHub's editor saves CRLF, and a register may name a persona.
    expect(markedTarget(`**Ada (Lead)** <!-- kanon:role=lead -->\r\n\r\n${marker('v1.3.0')}\r\ny`)).toBe('v1.3.0');
    expect(markedTarget(`${header}\n\n${notedMarker('v1.3.0')}`)).toBeNull();
    // Anywhere but right after the Lead's header, it is a quotation.
    expect(markedTarget(marker('v1.3.0'))).toBeNull();
    expect(markedTarget(`${header}\n\nQuoted: ${marker('v1.3.0')}`)).toBeNull();
    expect(markedTarget(`${header}\n\nA finding.\n${marker('v1.3.0')}`)).toBeNull();
    expect(markedTarget(`**Explorer** <!-- kanon:role=explorer -->\n\n${marker('v1.3.0')}`)).toBeNull();
    expect(markedTarget('no marker')).toBeNull();
  });
});

describe('[LANE-25] the upgrade lane runs no model, on a schedule and a dispatch, behind the membership gate, and files one issue', () => {
  it('[LANE-25] with the choice off, files, labels, edits, comments on and closes nothing, and its summary says so', () => {
    for (const record of [RECORD('off'), '# Adoption\n\n## Choices\n\n- **Overseer:** `installed`\n', null]) {
      const r = run({ record, latest: 'v1.3.0', issues: [own(5, 'v1.1.0')] });
      expect(r.error).toBeNull();
      expect(r.writes).toEqual([]);
      expect(r.summary).toMatch(/`Kanon upgrades` is `off`/);
      expect(r.summary).toMatch(/files, labels, edits, comments on and closes nothing/);
      // Off reads nothing past the record: not Kanon's releases, not the issues.
      expect(r.reads.some((x) => x.join(' ').includes(KANON_REPO))).toBe(false);
      expect(r.reads.some((x) => x.join(' ').includes('/issues'))).toBe(false);
    }
    expect(run({ record: null, latest: 'v1.3.0' }).summary).toMatch(/doesn't exist/);
  });

  it('[LANE-25] with a target and no open upgrade issue, files exactly one titled for it, with its marker, on Development Automation, labelled agent:implement', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0' });
    expect(r.error).toBeNull();
    expect(r.writes).toHaveLength(1);
    const create = r.writes[0]!;
    expect(create.slice(0, 2)).toEqual(['issue', 'create']);
    expect(after(create, '--repo')).toBe(REPO);
    expect(after(create, '--title')).toBe('Upgrade Kanon to v1.3.0');
    const body = after(create, '--body')!;
    expect(body.split('\n')[0]).toBe('**Lead** <!-- kanon:role=lead -->');
    expect(body).toContain(marker('v1.3.0'));
    expect(body).toContain('`v1.2.0`');
    expect(after(create, '--milestone')).toBe('Development Automation');
    expect(create.filter((x, i) => create[i - 1] === '--label')).toEqual(['agent:implement']);
    expect(r.summary).toMatch(/`stable`/);
    expect(r.summary).toMatch(/v1\.2\.0/);
    expect(r.summary).toMatch(/filed/i);
  });

  it('[LANE-25] with no target, files nothing and says why', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.2.0' });
    expect(r.error).toBeNull();
    expect(r.writes).toEqual([]);
    expect(r.summary).toMatch(/no target/i);
    expect(r.summary).toMatch(/no later release than the pin/);
  });

  it('[LANE-25] a dispatch without apply is a dry run: it says what it would file, and writes nothing', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0' }, { apply: false });
    expect(r.error).toBeNull();
    expect(r.writes).toEqual([]);
    expect(r.summary).toMatch(/would file/i);
  });

  it('[LANE-25] a repository with no Development Automation milestone fails the run, naming it, and files nothing', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', milestones: ['Product Backlog'] });
    expect(r.error?.message).toMatch(/Development Automation/);
    expect(r.writes).toEqual([]);
  });

  it('[LANE-25] a malformed choice fails the run and files nothing', () => {
    const r = run({ record: RECORD('weekly'), latest: 'v1.3.0' });
    expect(r.error?.message).toMatch(/Kanon upgrades/);
    expect(r.writes).toEqual([]);
  });

  // The Owner's change 2: a release a person declined stays declined.
  it("[LANE-25] when the lane's own issue for the current target was closed as not planned, files nothing until a newer target, and says so", () => {
    const declined = own(7, 'v1.3.0', { state: 'closed', state_reason: 'not_planned' });
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [declined] });
    expect(r.error).toBeNull();
    expect(r.writes).toEqual([]);
    expect(r.summary).toMatch(/#7/);
    expect(r.summary).toMatch(/not planned/);
    expect(r.summary).toMatch(/newer/);

    // A newer release than the one declined is filed.
    const newer = run({ record: RECORD('stable'), latest: 'v1.4.0', issues: [declined] });
    expect(newer.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
    expect(after(newer.writes[0]!, '--title')).toBe('Upgrade Kanon to v1.4.0');

    // An issue closed as completed is no skip, and neither is one a person opened and closed.
    const completed = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...declined, state_reason: 'completed' }] });
    expect(completed.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
    const theirs = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...declined, author: 'a-person' }] });
    expect(theirs.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
  });

  it('[LANE-25] the workflow holds no model step, has only the schedule and dispatch triggers, and runs the membership gate before any token is minted', () => {
    const text = readFileSync('.github/workflows/agent-upgrade.yml', 'utf8');
    const wf = parse(text) as { on: Record<string, unknown>, jobs: Record<string, { steps?: Array<{ uses?: string, run?: string, name?: string, id?: string, with?: Record<string, string> }>, needs?: string | string[], if?: string, permissions?: Record<string, string> }> };
    expect(Object.keys(wf.on)).toEqual(['workflow_call']);
    expect(text).toMatch(/^# THE CALLER'S TRIGGERS[\s\S]*^#\s+schedule:/m);
    expect(text).toMatch(/^#\s+workflow_dispatch\s+— input `apply`/m);
    expect(text).not.toMatch(/^#\s+(workflow_run|pull_request|issues):/m);
    expect(text).toMatch(/^# KANON ROLE: Lead$/m);

    const steps = Object.values(wf.jobs).flatMap((j) => j.steps ?? []);
    expect(steps.some((s) => /claude|agent-run|anthropic/i.test(String(s.uses ?? '') + String(s.run ?? '')))).toBe(false);
    expect(text).not.toMatch(/CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_API_KEY/);

    // The gate job runs the membership gate as its first `run`, and mints nothing.
    const gate = wf.jobs.gate!;
    expect(gate.if).toMatch(/schedule/);
    expect(gate.if).toMatch(/workflow_dispatch/);
    const firstRun = (gate.steps ?? []).find((s) => s.run);
    expect(firstRun?.run).toContain('scripts/lane-gate.mjs');
    expect((gate.steps ?? []).some((s) => String(s.uses).startsWith('actions/create-github-app-token'))).toBe(false);

    // The one job that mints needs the gate's verdict, and its token is narrowed.
    const minting = Object.entries(wf.jobs).filter(([, j]) => (j.steps ?? []).some((s) => String(s.uses).startsWith('actions/create-github-app-token')));
    expect(minting.map(([k]) => k)).toEqual(['upgrade']);
    const job = wf.jobs.upgrade!;
    expect(job.needs).toBe('gate');
    expect(job.if).toContain("needs.gate.outputs.member == 'true'");
    expect(job.permissions).toEqual({ contents: 'read' });
    const mint = (job.steps ?? []).find((s) => String(s.uses).startsWith('actions/create-github-app-token'))!;
    const grants = Object.fromEntries(Object.entries(mint.with ?? {}).filter(([k]) => k.startsWith('permission-')));
    expect(grants).toEqual({ 'permission-issues': 'write', 'permission-pull-requests': 'read' });
    expect((job.steps ?? []).some((s) => s.run?.includes('scripts/upgrade-lane.mjs'))).toBe(true);
  });
});

describe('[LANE-26] at most one open upgrade issue, retargeted on a newer target, and never a label on a decision:needed issue', () => {
  it('[LANE-26] retargets an open upgrade issue that no open pull request closes: its title, its marker and one comment', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [own(5, 'v1.2.1')] });
    expect(r.error).toBeNull();
    expect(r.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'edit', '5'], ['issue', 'comment', '5']]);
    const [edit, comment] = r.writes as [string[], string[]];
    expect(after(edit, '--title')).toBe('Upgrade Kanon to v1.3.0');
    expect(after(edit, '--body')).toContain(marker('v1.3.0'));
    expect(after(edit, '--body')).not.toContain(marker('v1.2.1'));
    expect(after(comment, '--body')).toMatch(/v1\.2\.1/);
    expect(after(comment, '--body')).toMatch(/v1\.3\.0/);
    expect(flat(r.writes)).not.toContain('create');
    expect(r.summary).toMatch(/retarget/i);
  });

  it('[LANE-26] on one a pull request closes, comments once naming the newer release, and only once across runs', () => {
    const issue = own(5, 'v1.2.1', { closingPrs: [{ number: 12, state: 'OPEN' }] });
    const first = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [issue] });
    expect(first.error).toBeNull();
    expect(first.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'comment', '5']]);
    const body = after(first.writes[0]!, '--body')!;
    expect(body).toContain(notedMarker('v1.3.0'));
    expect(body).toMatch(/v1\.3\.0/);
    expect(body).toMatch(/#12/);

    // The next run finds its own comment, and posts nothing.
    const again = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...issue, comments: [{ body, author: BOT }] }] });
    expect(again.error).toBeNull();
    expect(again.writes).toEqual([]);

    // A closed pull request is no closer: the issue is retargeted.
    const closed = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...issue, closingPrs: [{ number: 12, state: 'CLOSED' }] }] });
    expect(closed.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'edit'], ['issue', 'comment']]);
  });

  it('[LANE-26] an open upgrade issue whose marker is the target, or a later one, is left alone', () => {
    for (const target of ['v1.3.0', 'v1.4.0']) {
      const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [own(5, target)] });
      expect(r.error).toBeNull();
      expect(r.writes).toEqual([]);
      expect(r.summary).toMatch(/#5/);
    }
  });

  it('[LANE-26] never labels an issue that carries decision:needed', () => {
    for (const closingPrs of [[], [{ number: 12, state: 'OPEN' }]]) {
      const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [own(5, 'v1.2.1', { labels: ['agent:implement', 'decision:needed'], closingPrs })] });
      expect(r.error).toBeNull();
      expect(r.writes.length).toBeGreaterThan(0);
      for (const w of r.writes) {
        expect(w.slice(0, 2)).not.toEqual(['issue', 'create']);
        expect(w.filter((x) => /^--(add-)?label$/.test(x))).toEqual([]);
      }
    }
  });

  it('[LANE-26] two open upgrade issues fail the run, naming both, and touch neither', () => {
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [own(5, 'v1.2.1'), own(8, 'v1.2.2')] });
    expect(r.error?.message).toMatch(/#5/);
    expect(r.error?.message).toMatch(/#8/);
    expect(r.writes).toEqual([]);
  });

  // The Owner's change 1, for the App's own posts: it is the App of four roles, and three of them
  // write what a model read (`docs/qa/agent-identities.md`).
  it.each([
    ['an Explorer issue that opens with it', `**Explorer** <!-- kanon:role=explorer -->\n\n${marker('v1.3.0')}\nquoted`],
    ['a Lead issue that quotes it further down', `**Lead** <!-- kanon:role=lead -->\n\nA brief item.\n\n${marker('v1.3.0')}`],
  ])('[LANE-26] a marker quoted in the Author App\'s own issue counts toward nothing: %s', (_, body) => {
    const quoting: Issue = { number: 4, title: 'A finding', body, author: BOT };
    // Open: neither the upgrade issue, nor a second one beside it.
    const alone = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [quoting] });
    expect(alone.error).toBeNull();
    expect(alone.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
    const beside = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [quoting, own(5, 'v1.2.1')] });
    expect(beside.error).toBeNull();
    expect(beside.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'edit', '5'], ['issue', 'comment', '5']]);
    // Closed as not planned: it skips no release.
    const closed = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...quoting, state: 'closed', state_reason: 'not_planned' }] });
    expect(closed.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
  });

  it('[LANE-26] a noted marker quoted in another comment of the Author App\'s silences nothing', () => {
    const issue = own(5, 'v1.2.1', { closingPrs: [{ number: 12, state: 'OPEN' }] });
    for (const body of [`**Implementer** <!-- kanon:role=implementer -->\n\n${notedMarker('v1.3.0')}`, `**Lead** <!-- kanon:role=lead -->\n\nIt said ${notedMarker('v1.3.0')}`]) {
      const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [{ ...issue, comments: [{ body, author: BOT }] }] });
      expect(r.error).toBeNull();
      expect(r.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'comment', '5']]);
    }
  });

  // The Owner's change 1: anyone can copy a marker on a public repository.
  it('[LANE-26] a copied upgrade marker on an issue the Author App did not open blocks, redirects and counts toward nothing', () => {
    const copied: Issue = { number: 3, title: 'Upgrade Kanon to v9.9.9', body: `${marker('v9.9.9')}\nquoted`, author: 'a-person' };
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [copied] });
    expect(r.error).toBeNull();
    expect(r.writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
    expect(flat(r.writes)).not.toContain('3');

    // Beside the lane's own, it is not a second upgrade issue.
    const beside = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [copied, own(5, 'v1.2.1')] });
    expect(beside.error).toBeNull();
    expect(beside.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'edit', '5'], ['issue', 'comment', '5']]);

    // A closed one a person wrote, as not planned, skips nothing.
    const declined: Issue = { ...copied, title: 'Upgrade Kanon to v1.3.0', body: marker('v1.3.0'), state: 'closed', state_reason: 'not_planned' };
    expect(run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [declined] }).writes.map((w) => w.slice(0, 2))).toEqual([['issue', 'create']]);
  });

  it('[LANE-26] a copied noted marker in a comment the Author App did not write silences nothing', () => {
    const issue = own(5, 'v1.2.1', { closingPrs: [{ number: 12, state: 'OPEN' }], comments: [{ body: notedMarker('v1.3.0'), author: 'a-person' }] });
    const r = run({ record: RECORD('stable'), latest: 'v1.3.0', issues: [issue] });
    expect(r.error).toBeNull();
    expect(r.writes.map((w) => w.slice(0, 3))).toEqual([['issue', 'comment', '5']]);
  });
});
