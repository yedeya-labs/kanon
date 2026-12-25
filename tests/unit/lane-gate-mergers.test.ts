import { describe, expect, it, vi } from 'vitest';
import { MAX_PUSH_COMMITS, mergersOf } from '../../scripts/lane-gate.mjs';
import { activityOf, BEFORE_SHA, CI_SHA, gatesOf, LANES, MEMBER, read, runGate } from './helpers/lane-gate.js';
import { LEAD_LOGIN } from './helpers/register.js';
import { SPAWNS } from './helpers/spawns.js';

// Each executed case runs a lane's gate step in `bash` against a stub `gh` (#436).
vi.setConfig({ testTimeout: SPAWNS.timeout });

/**
 * kanon#1913: after a push to the default branch, the rebase lane and the Overseer are judged by
 * who merged each pull request the push carried. GitHub blocks `pull_request_target`, which named
 * the merger, by default on public repositories; a finished run names only the pusher, which on a
 * merge queue is the queue. The shapes below are GitHub's, measured on 2026-12-25.
 */
const MERGE_JUDGED = ['agent-overseer.yml', 'agent-rebase.yml'];
const OTHER = 'd'.repeat(40);
const THIRD = 'a'.repeat(40);
type Merge = { sha: string; number?: number; by?: string | null; base?: string; merged_at?: string | null; merge_commit_sha?: string };
const merges = (...m: Merge[]) => ({ STUB_MERGES: JSON.stringify(m) });

describe('which lanes are judged by who merged', () => {
  it('is the rebase lane and the Overseer, and no other', () => {
    const declaring = LANES.filter((f) => {
      const wf = read(f);
      return gatesOf(wf).some((g) => wf.jobs[g.jobId]!.steps![g.index]!.env?.LANE_GATE_WORKFLOW_RUN === 'merge');
    });
    expect(declaring).toEqual(MERGE_JUDGED);
  });

  it('gives every gate job that looks up a merger the Pull requests read it needs on a private repository', () => {
    for (const file of MERGE_JUDGED) {
      const wf = read(file);
      for (const g of gatesOf(wf)) expect((wf.jobs[g.jobId] as { permissions?: object }).permissions, file).toMatchObject({ contents: 'read', 'pull-requests': 'read' });
    }
  });
});

describe.each(MERGE_JUDGED)('%s after a push to the default branch', (file) => {
  const gate = (extra: Record<string, string> = {}, payload: object = {}) => runGate(file, 'merge-pushed', MEMBER, extra, payload);

  it('admits the merge a member queued, though the pusher is the merge queue', () => {
    const r = gate();
    expect(r.outputs, r.output).toMatchObject({ member: 'true', actor: 'a-member' });
    expect(r.summary).toContain('the user who merged #7');
  });

  it('admits a push of several merges only when a member made each', () => {
    const r = gate(merges({ sha: CI_SHA, number: 7, by: 'a-member' }, { sha: OTHER, number: 6, by: `${LEAD_LOGIN}[bot]` }, { sha: THIRD, number: 5, by: 'a-triager' }));
    expect(r.outputs.member, r.output).toBe('true');
    for (const n of [7, 6, 5]) expect(r.summary).toContain(`#${n}`);
  });

  it.each([['first', 0], ['middle', 1], ['last', 2]])('refuses the whole push when the %s of its merges was not a member\'s, saying so', (_where, at) => {
    const by = ['a-member', 'a-member', 'a-member'];
    by[at] = 'a-stranger';
    const r = gate(merges({ sha: CI_SHA, number: 7, by: by[0]! }, { sha: OTHER, number: 6, by: by[1]! }, { sha: THIRD, number: 5, by: by[2]! }));
    expect(r.status, r.output).toBe(0);
    expect(r.outputs).toMatchObject({ member: 'false', actor: 'a-stranger' });
    expect(r.summary).toContain(`the user who merged #${[7, 6, 5][at]}`);
    expect(r.summary).toContain('The push carried 3 merges, and the lane runs only when a member made each.');
  });

  it.each(['push', 'force_push'])('refuses a direct push (%s), even a member\'s own, and even of a pull request\'s commits', (type) => {
    const r = gate({ STUB_ACTIVITY: activityOf(type) });
    expect(r.outputs.member, r.output).toBe('false');
    expect(r.summary).toContain(`by a direct push (\`${type}\`), not a merge`);
  });

  it('fails the run, admitting no one, when a lookup is refused', () => {
    for (const flakes of ['STUB_ACTIVITY_FLAKES', 'STUB_PULLS_FLAKES', 'STUB_MERGER_FLAKES']) {
      const r = gate({ [flakes]: '403' });
      expect(r.status, flakes).toBe(1);
      expect(r.output).toContain('::error title=Membership gate::could not read who merged');
      expect(r.output).toContain('nothing was admitted');
      expect(r.outputs.member, flakes).toBeUndefined();
    }
  });

  it('refuses a push to another branch', () => {
    const r = gate({}, { workflow_run: { event: 'push', head_branch: 'feature-a', head_sha: CI_SHA } });
    expect(r.outputs.member, r.output).toBe('false');
    expect(r.summary).toContain('not to the default branch `main`');
  });
});

// The gate's code is one for both lanes, and these cases wait out its retries, so they run on one.
describe('a push or a pull request GitHub does not list', () => {
  const gate = (extra: Record<string, string>) => runGate('agent-rebase.yml', 'merge-pushed', MEMBER, extra);

  it('refuses, by name, when no activity or no pull request is ever found', () => {
    const none = gate({ STUB_ACTIVITY: '[]' });
    expect(none.outputs.member, none.output).toBe('false');
    expect(none.summary).toContain('whether it was a merge is unknown');
    const unresolved = gate(merges({ sha: CI_SHA }));
    expect(unresolved.outputs.member, unresolved.output).toBe('false');
    expect(unresolved.summary).toContain('resolves to no pull request merged into `main`');
  });

  it('refuses when one commit of the push resolves to nothing', () => {
    const r = gate(merges({ sha: CI_SHA, number: 7, by: 'a-member' }, { sha: OTHER }));
    expect(r.outputs.member, r.output).toBe('false');
    expect(r.summary).toContain(`${OTHER.slice(0, 7)} resolves to no pull request`);
  });

  it('waits for a push and a pull request GitHub lists late', () => {
    expect(gate({ STUB_ACTIVITY_LATE: '1' }).outputs.member).toBe('true');
    expect(gate({ STUB_PULLS_LATE: '2' }).outputs.member).toBe('true');
  });
});

it('judges a run another event started by who started it, on the rebase lane (kanon#1427)', () => {
  const run = (login: string) => ({ workflow_run: { event: 'issues', head_branch: 'main', head_sha: CI_SHA, triggering_actor: { login } } });
  const noMerge = { STUB_ACTIVITY: '[]' };
  expect(runGate('agent-rebase.yml', 'merge-pushed', MEMBER, noMerge, run('a-member')).outputs.member).toBe('true');
  expect(runGate('agent-rebase.yml', 'merge-pushed', MEMBER, noMerge, run('a-stranger')).outputs.member).toBe('false');
});

describe('mergersOf', () => {
  const RUN = { head_sha: CI_SHA, head_branch: 'main' };
  const pr = (number: number, sha: string, over: object = {}) => ({ number, merged_at: '2026-12-25T10:00:00Z', merge_commit_sha: sha, base: { ref: 'main' }, ...over });
  const world = (commits: Record<string, { prs: object[]; parent?: string }>, activity: object[] = JSON.parse(activityOf('pr_merge'))) => ({
    activities: () => activity as never,
    pullsFor: (sha: string) => (commits[sha]?.prs ?? []) as never,
    parentOf: (sha: string) => commits[sha]?.parent,
    mergedBy: (n: number) => `merger-of-${n}`,
  });

  it('counts a rebase merge once, its earlier commits belonging to the pull request the last one names', () => {
    const both = [pr(7, CI_SHA)];
    expect(mergersOf(RUN, 'main', world({ [CI_SHA]: { prs: both, parent: OTHER }, [OTHER]: { prs: both, parent: BEFORE_SHA } })))
      .toEqual({ actors: [{ login: 'merger-of-7', source: 'user who merged #7' }] });
  });

  it.each([
    ['still open', { merged_at: null }],
    ['merged into another branch', { base: { ref: 'feature-a' } }],
    ['merged as another commit', { merge_commit_sha: THIRD }],
  ])('takes no pull request that only contains the commit: one %s', (_what, over) => {
    expect(mergersOf(RUN, 'main', world({ [CI_SHA]: { prs: [pr(7, CI_SHA, over)], parent: BEFORE_SHA } }))).toHaveProperty('refuse');
  });

  it('refuses a merge that names no merger', () => {
    const w = { ...world({ [CI_SHA]: { prs: [pr(7, CI_SHA)], parent: BEFORE_SHA } }), mergedBy: () => undefined };
    expect(mergersOf(RUN, 'main', w)).toEqual({ refuse: 'pull request #7 names no one who merged it' });
  });

  it('refuses a push whose start is never reached, rather than following history forever', () => {
    let read = 0;
    const endless = { ...world({}), pullsFor: (sha: string) => { read += 1; return [pr(7, sha)] as never; }, parentOf: (sha: string) => (BigInt(`0x${sha}`) + 1n).toString(16) };
    expect(mergersOf(RUN, 'main', endless)).toEqual({ refuse: expect.stringContaining(`more than ${MAX_PUSH_COMMITS} commits`) });
    expect(read).toBe(MAX_PUSH_COMMITS);
    expect(mergersOf(RUN, 'main', world({ [CI_SHA]: { prs: [pr(7, CI_SHA)] } }))).toEqual({ refuse: expect.stringContaining('has no parent') });
  });

  it('refuses an event that names no commit or no default branch', () => {
    expect(mergersOf({ head_branch: 'main' }, 'main', world({}))).toHaveProperty('refuse');
    expect(mergersOf(RUN, undefined, world({}))).toHaveProperty('refuse');
  });
});
