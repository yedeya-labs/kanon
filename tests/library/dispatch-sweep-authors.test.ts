import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ROOT } from './helpers/adopter.js';
import { fakeReader } from './helpers/fake-reader.js';
import { asAgent } from './helpers/sign.js';
import { SPAWNS } from '../unit/helpers/spawns.js';
import { writeStub } from '../unit/helpers/stub-bin.js';

process.env.GITHUB_REPOSITORY = 'example-org/example-repo';
const { LANES, MARKER, agentLogin, authorKind, classify, commentRows, laneTag, makeCommentsReader, ownDispatchTimes, renderReport, resolveMembers, sweepLogin } = await import('../../scripts/dispatch-sweep.mjs');
const { laneStateOf } = await import('../../scripts/lead-reconcile.mjs');
const { classifyDispatch, dispatchCommentsOf, renderMember } = await import('../../scripts/project-digest.mjs');

/**
 * kanon#1902, `K-AGENT-45`: on a public repository anyone can comment, and a comment moves the
 * sweep. Only a member's answers the agent or holds the issue, only the Lead's own counts as a
 * re-dispatch, and an author that can't be read holds the issue (`K-PRIN-10`).
 */
const [implement] = LANES;
const AGENT = agentLogin();
const LEAD = sweepLogin();
const NOW = Date.parse('2026-12-20T00:00:00Z');
const ago = (h: number) => new Date(NOW - h * 3600_000).toISOString();
const issue = { number: 1, title: 't', createdAt: ago(1000), labels: [{ name: 'agent:implement' }] };
type Row = { login: string; association?: string | null; member?: boolean | null; createdAt: string; body: string };
const by = (login: string, association: string | null) => (h: number, body = 'text'): Row => ({ login, association, createdAt: ago(h), body: asAgent(login, body) });
const implementer = by(AGENT, 'NONE');
const member = by('a-member', 'MEMBER');
const stranger = by('a-stranger', 'NONE');
const unknown = by('someone', null);
const REDISPATCH = `${MARKER}\n${laneTag(implement)}\nRe-dispatching`;
const sweep = (h: number) => by(LEAD, 'NONE')(h, REDISPATCH);
const read = (comments: Row[], opts = {}) => classify(issue, comments, false, { now: NOW, lane: implement, ...opts });

describe('a re-dispatch is counted only from the Lead\'s own comment', () => {
  it('a stranger\'s copies of the marker change no count, no cooldown and no verdict', () => {
    const copy = (h: number) => stranger(h, REDISPATCH);
    expect(read([copy(100), copy(99)])).toMatchObject({ state: 'never-ran', act: 'dispatch', redispatches: 0 });
    expect(read([copy(1)]), 'the cooldown').toMatchObject({ state: 'never-ran', act: 'dispatch' });
    expect(read([sweep(100), copy(1)]), 'beside a real one').toMatchObject({ act: 'dispatch', redispatches: 1 });
  });

  it('nor does a member\'s, another role of the Lead\'s App, or a copy of the role marker too', () => {
    expect(read([member(100, REDISPATCH), member(99, REDISPATCH)]).redispatches).toBe(0);
    expect(read([implementer(100, REDISPATCH)]).redispatches).toBe(0);
    expect(read([stranger(100, asAgent(LEAD, REDISPATCH))]).redispatches).toBe(0);
  });

  it('nor does a copy give the unreached discount a marker to pair a row with', () => {
    expect(ownDispatchTimes([stranger(100, REDISPATCH), sweep(50), member(10, REDISPATCH)], implement)).toEqual([Date.parse(ago(50))]);
  });

  it('the Lead\'s own still count, to the cap', () => {
    expect(read([sweep(100)])).toMatchObject({ act: 'dispatch', redispatches: 1 });
    expect(read([sweep(1)])).toMatchObject({ act: null });
    expect(read([sweep(200), sweep(100)])).toMatchObject({ state: 'exhausted', act: 'stop' });
  });
});

describe('only a member answers the agent or holds the issue', () => {
  it.each(['OWNER', 'MEMBER', 'COLLABORATOR'])('%s does both', (association) => {
    const person = by('a-person', association);
    expect(read([implementer(300), person(200)])).toMatchObject({ state: 'answered', act: 'dispatch' });
    expect(read([sweep(100), person(50, 'stop, this needs design')])).toMatchObject({ state: 'human-held', act: null });
  });

  it.each(['NONE', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR'])('%s does neither', (association) => {
    const person = by('a-person', association);
    expect(read([implementer(300), person(200)])).toMatchObject({ state: 'awaiting-human', act: null });
    expect(read([sweep(100), person(50, 'stop, this needs design')])).toMatchObject({ state: 'never-ran', act: 'dispatch' });
  });

  it('a stranger\'s comment after a member\'s answer doesn\'t bury it', () => {
    expect(read([implementer(300), member(200), stranger(100)])).toMatchObject({ state: 'answered', act: 'dispatch' });
    expect(read([implementer(300), member(200), by('github-actions', 'NONE')(100)]), 'nor a bot outside the register').toMatchObject({ state: 'answered', act: 'dispatch' });
  });

  it('nor does it restart the wait, or clear a member\'s hold', () => {
    const v = read([implementer(300), stranger(1)]);
    expect(v.state).toBe('awaiting-human');
    expect(v.last.createdAt).toBe(ago(300));
    expect(read([sweep(100), member(50), stranger(1)]).state).toBe('human-held');
  });

  it('nor does it lift a run that hit its cap', () => {
    const exhaustedAt = NOW - 10 * 3600_000;
    expect(read([stranger(5)], { exhaustedAt })).toMatchObject({ state: 'too-big', act: 'stop' });
    expect(read([member(5)], { exhaustedAt }).state).not.toBe('too-big');
  });

  it('a bot outside the register is nobody, whatever its association', () => {
    for (const login of ['github-actions', 'dependabot', 'some-app[bot]']) expect(authorKind({ login, association: null }), login).toBe('ignored');
    expect(authorKind({ login: `${AGENT}[bot]`, association: null })).toBe('app');
  });
});

describe('what can\'t be read holds the issue, and is never "not a member" (K-PRIN-10)', () => {
  it('a comment with no association holds, neither dispatched nor stopped', () => {
    expect(read([implementer(300), unknown(200)])).toMatchObject({ state: 'answered', act: null, held: 'authors', authorsUnread: 1 });
    expect(read([sweep(200), sweep(100), unknown(300)])).toMatchObject({ state: 'exhausted', act: null, held: 'authors' });
    expect(renderReport([read([implementer(300), unknown(200)])]).text).toContain('| `answered` | held (comment authors unread) |');
  });

  it('a register with no Lead row holds every act, and says why', () => {
    const v = read([sweep(200), sweep(100)], { sweep: null });
    expect(v).toMatchObject({ act: null, held: 'lead', redispatches: 0 });
    expect(renderReport([v]).text).toContain('held (no Lead row in the App register)');
    expect(read([implementer(300), member(200)], { sweep: null })).toMatchObject({ state: 'answered', act: null, held: 'lead' });
  });
});

describe('a private member is found by the gate\'s permission lookup', () => {
  // GitHub gives a private member's comment as CONTRIBUTOR to a token that can't read the membership.
  const perms = (triage: boolean) => ({ role_name: triage ? 'triage' : 'read', user: { permissions: { pull: true, triage, push: false } } });
  const failure = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
  const kindOf = async (answer: () => unknown) => {
    const [row] = await resolveMembers([by('private-member', 'CONTRIBUTOR')(1)], { repo: 'o/r', get: answer });
    return authorKind(row!);
  };

  it('triage or more is a member, read is not, and a login that is no user is not', async () => {
    expect(await kindOf(() => perms(true))).toBe('member');
    expect(await kindOf(() => perms(false))).toBe('ignored');
    expect(await kindOf(() => { throw failure(404); })).toBe('ignored');
  });

  it('a refused, failed or empty lookup is unread', async () => {
    for (const status of [403, 500]) expect(await kindOf(() => { throw failure(status); }), String(status)).toBe('unread');
    expect(await kindOf(() => ({}))).toBe('unread');
  });

  it('asks once per author, and never about an App, a bot or a member', async () => {
    const asked: string[] = [];
    await resolveMembers([stranger(3), stranger(2), member(1), implementer(1), by('github-actions', 'NONE')(1), by('other[bot]', 'NONE')(1), unknown(1)],
      { repo: 'o/r', get: (path) => { asked.push(path); return perms(false); } });
    expect(asked).toEqual(['repos/o/r/collaborators/a-stranger/permission']);
  });

  it('the sweep\'s own reader does the same, once a run', () => {
    const asked: string[] = [];
    const reader = makeCommentsReader({
      json: (args: string[]) => {
        if (args[0] === 'api') { asked.push(args[1]!); return perms(true); }
        return { comments: [{ author: { login: 'private-member' }, authorAssociation: 'CONTRIBUTOR', createdAt: ago(1), body: 'yes' }] };
      },
    });
    expect([...reader(1), ...reader(2)].map((c: Row) => authorKind(c))).toEqual(['member', 'member']);
    expect(asked).toEqual(['repos/example-org/example-repo/collaborators/private-member/permission']);
  });
});

describe('the other readers of the same conversation', () => {
  const node = (c: Row) => ({ author: { login: c.login }, ...(c.association === null ? {} : { authorAssociation: c.association }), createdAt: c.createdAt, body: c.body });
  const old = (c: Row) => ({ ...c, createdAt: '2026-01-01T00:00:00Z' });
  const none = () => ({ role_name: 'read', user: { permissions: { pull: true } } });

  it('the reconciler: a stranger doesn\'t answer, and an unread author is an unknown lane state', async () => {
    const lane = async (comments: Row[], get: (path: string) => unknown = none) => {
      const said: string[] = [];
      const { reader } = fakeReader({ comments: { 1: comments.map(node) }, get });
      return { ...await laneStateOf(1, { labels: ['agent:implement'], reader, repo: 'o/r', warn: (m: string) => said.push(m) }), said };
    };
    expect(await lane([old(implementer(1)), stranger(1)])).toMatchObject({ state: 'awaiting-human', lastAt: '2026-01-01T00:00:00Z', said: [] });
    expect((await lane([old(implementer(1)), member(1)])).state).toBe('answered');
    for (const v of [await lane([old(implementer(1)), unknown(1)]), await lane([old(implementer(1)), stranger(1)], () => { throw new Error('HTTP 403'); })]) {
      expect(v.state).toBeNull();
      expect(v.said.join()).toContain('whether a member wrote 1 of them is unknown');
    }
  });

  it('the reconciler asks GitHub for the association', () => {
    expect(readFileSync(join(ROOT, 'scripts/lead-reconcile.mjs'), 'utf8')).toMatch(/query Comments\([^`]*authorAssociation/);
    expect(commentRows([{ author: { login: 'x' }, authorAssociation: 'OWNER' }])[0].association).toBe('OWNER');
    expect(commentRows([{ author: { login: 'x' } }])[0].association).toBeNull();
  });

  it('the digest: a stranger\'s reply authorises nothing, and an unread author is named', async () => {
    const rest = (c: Row) => ({ user: { login: c.login === AGENT ? `${AGENT}[bot]` : c.login }, ...(c.association === null ? {} : { author_association: c.association }), body: c.body, created_at: c.createdAt });
    const member1 = async (comments: Row[]) => {
      const api = async (path: string) => (path.includes('/collaborators/') ? none() : comments.map(rest));
      return classifyDispatch({ comments: await dispatchCommentsOf(api, 'o/r', 1, comments.length), now: new Date(NOW) });
    };
    expect((await member1([implementer(300), stranger(200)])).disposition).toBe('bail');
    expect((await member1([implementer(300), member(200), stranger(100)])).disposition).toBe('authorised');
    expect((await member1([implementer(300), stranger(200), implementer(1)])).disposition, 'nor in flight').toBe('bail');
    const unread = await member1([implementer(300), unknown(200)]);
    expect(unread.authorsUnread).toBe(1);
    expect(renderMember({ number: 1, title: 't', url: 'https://x/1', ageDays: 1, ...unread })).toContain('whether a member wrote 1 comment(s) could not be read');
  });
});

describe('the sweep, run end to end', SPAWNS, () => {
  let bin: string;
  beforeEach(() => { bin = mkdtempSync(join(tmpdir(), 'sweep-authors-')); });
  afterEach(() => rmSync(bin, { recursive: true, force: true }));

  /** The sweep applying, over one issue with `comments`; every `gh` write is logged. */
  const run = (comments: Row[], lookup: string) => {
    const log = join(bin, 'writes');
    const summary = join(bin, 'summary.md');
    writeFileSync(log, '');
    writeFileSync(summary, '');
    const open = JSON.stringify([{ number: 7, title: 'A view', createdAt: '2026-01-01T00:00:00Z', labels: [{ name: 'agent:implement' }], body: '' }]);
    const payload = JSON.stringify({ comments: comments.map((c) => ({ author: { login: c.login }, ...(c.association === null ? {} : { authorAssociation: c.association }), createdAt: '2026-02-01T00:00:00Z', body: c.body })) });
    writeStub(join(bin, 'gh'), `#!/usr/bin/env bash\n${[
      'case "$1 $2" in',
      `  "issue list") case "$*" in *agent:implement*) echo '${open}';; *) echo '[]';; esac;;`,
      '  "pr list") echo \'[]\';;',
      `  "issue view") echo '${payload}';;`,
      '  "api --paginate") echo \'[{"total_count":0,"workflow_runs":[]}]\';;',
      `  "api repos/example-org/example-repo/collaborators/a-stranger/permission") ${lookup};;`,
      `  "issue edit"|"issue comment") echo "$1 $2 $3" >> '${log}';;`,
      '  *) echo "unexpected: gh $*" >&2; exit 1;;',
      'esac',
    ].join('\n')}\n`);
    const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(QA_|APPLY$|GITHUB_STEP_SUMMARY$)/.test(k)));
    const out = execFileSync('node', [join(ROOT, 'scripts/dispatch-sweep.mjs'), '--apply'], {
      encoding: 'utf8',
      env: { ...clean, PATH: `${bin}:${process.env.PATH}`, GITHUB_REPOSITORY: 'example-org/example-repo', GITHUB_STEP_SUMMARY: summary, QA_STORE_RESULT: 'failure' },
    });
    return { out, writes: readFileSync(log, 'utf8'), summary: readFileSync(summary, 'utf8') };
  };
  const READ = 'echo \'{"role_name":"read","user":{"permissions":{"pull":true}}}\'';

  it('a register with no Lead row stops it by name, before it reads or changes an issue', () => {
    mkdirSync(join(bin, 'docs/qa'), { recursive: true });
    const register = readFileSync(join(ROOT, 'tests/fixtures/adopter/docs/qa/agent-identities.md'), 'utf8');
    writeFileSync(join(bin, 'docs/qa/agent-identities.md'), register.replace(/^\| Lead \|.*\n/m, ''));
    writeStub(join(bin, 'gh'), `#!/usr/bin/env bash\necho "$*" >> '${join(bin, 'asked')}'\n`);
    writeFileSync(join(bin, 'asked'), '');
    const r = spawnSync('node', [join(ROOT, 'scripts/dispatch-sweep.mjs'), '--apply'], { cwd: bin, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('lists no Lead App');
    expect(readFileSync(join(bin, 'asked'), 'utf8')).toBe('');
  });

  it('a stranger\'s reply starts nothing', () => {
    const r = run([implementer(2), stranger(1)], READ);
    expect(r.summary).toContain('| `awaiting-human` | — |');
    expect(r.writes).toBe('');
  });

  it('the same reply by a private member does, and a refused lookup holds and warns', () => {
    const r = run([implementer(2), stranger(1)], READ.replace('"pull":true', '"triage":true'));
    expect(r.summary).toContain('| `answered` | dispatch |');
    expect(r.writes).toContain('issue edit 7');
    const held = run([implementer(2), stranger(1)], 'echo "HTTP 403" >&2; exit 1');
    expect(held.summary).toContain('| `answered` | held (comment authors unread) |');
    expect(held.out).toMatch(/::warning.*#7 \[implement\].*could not be read as a member or not/);
    expect(held.writes).toBe('');
  });
});
