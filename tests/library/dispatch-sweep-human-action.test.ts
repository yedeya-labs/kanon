import { asAgent } from './helpers/sign.js';
import { describe, expect, it } from 'vitest';
const { agentLogin, LANES, classify, renderReport } = await import('../../scripts/dispatch-sweep.mjs');
const { HUMAN_ACTION, NEEDS_INFO, isParkedOnHuman } = await import('../../scripts/lead-reconcile.mjs');
const { classifyDispatch, QUIET_AFTER_DAYS } = await import('../../scripts/project-digest.mjs');

const AGENT_LOGIN = agentLogin();

/**
 * kanon#1903 — the dispatch sweep must never re-dispatch an issue a person reserved with
 * `qa:human-action`.
 *
 * The label means "a person does this item: never dispatched" (`rulebook/labels.json`,
 * `K-PROJ-9`), and the Lead's reconciler reads it so (`isParkedOnHuman`). The sweep read
 * nothing but `qa:needs-info` as a person's park, so an issue that kept `agent:implement`
 * read `answered` once a person said "I'll take this one", or `never-ran` with no agent
 * comment, and was dispatched again: an Implementer building the item the person was,
 * in a slot the reconciler had given to another issue.
 */

const [implement, triage] = LANES;
const NOW = Date.parse('2026-12-20T12:00:00Z');
const agent = { login: AGENT_LOGIN, createdAt: '2026-12-18T00:00:00Z', body: asAgent(AGENT_LOGIN, 'Plan: … SCOPE-FIRST BAIL') };
const human = { login: 'maintainer', association: 'MEMBER', createdAt: '2026-12-19T00:00:00Z', body: "I'll take this one." };
const issue = (labels: string[]) => ({ number: 7, title: 't', labels: labels.map((name) => ({ name })) });

describe('the dispatch sweep holds an issue a person reserved with `qa:human-action`', () => {
  it('the control: without the label, a person speaking last reads `answered` and dispatches', () => {
    const v = classify(issue(['agent:implement']), [agent, human], false, { now: NOW, lane: implement });
    expect(v.state).toBe('answered');
    expect(v.act).toBe('dispatch');
  });

  it('`agent:implement` + `qa:human-action`, a person speaking last: reserved, no dispatch and no stop', () => {
    const v = classify(issue(['agent:implement', HUMAN_ACTION]), [agent, human], false, { now: NOW, lane: implement });
    expect(v.state).toBe('reserved');
    expect(v.act).toBeNull();
  });

  it('with no agent comment at all, it is reserved, not `never-ran`', () => {
    const v = classify(issue(['agent:implement', HUMAN_ACTION]), [human], false, { now: NOW, lane: implement });
    expect(v.state).toBe('reserved');
    expect(v.act).toBeNull();
  });

  it('it is never stopped, even with its attempts spent and a capped run on record', () => {
    const sweep = (at: string) => ({ login: 'example-lead', createdAt: at, body: asAgent('example-lead', '<!-- qa:dispatch-sweep -->') });
    const comments = [sweep('2026-12-01T00:00:00Z'), sweep('2026-12-05T00:00:00Z')];
    const spent = classify(issue(['agent:implement', HUMAN_ACTION]), comments, false, { now: NOW, lane: implement });
    expect(spent.state).toBe('reserved');
    expect(spent.act).toBeNull();
    const capped = classify(issue(['agent:implement', HUMAN_ACTION]), comments, false,
      { now: NOW, lane: implement, exhaustedAt: Date.parse('2026-12-06T00:00:00Z') });
    expect(capped.state).toBe('reserved');
    expect(capped.act).toBeNull();
  });

  it('the triage lane honours it too: the label says never dispatched, whatever the lane', () => {
    const v = classify(issue(['qa:needs-triage', HUMAN_ACTION]), [human], false, { now: NOW, lane: triage });
    expect(v.state).toBe('reserved');
    expect(v.act).toBeNull();
  });

  it('the sweep and `isParkedOnHuman` agree on every label that means a person owns the item', () => {
    for (const label of [NEEDS_INFO, HUMAN_ACTION]) {
      expect(isParkedOnHuman({ labels: ['agent:implement', label] }), label).toBe(true);
      for (const comments of [[], [human], [agent, human]]) {
        const v = classify(issue(['agent:implement', label]), comments, false, { now: NOW, lane: implement });
        expect(v.act, `${label} after ${comments.length} comment(s) reads ${v.state}`).toBeNull();
      }
    }
  });

  it('the step summary counts a reserved issue', () => {
    const v = classify(issue(['agent:implement', HUMAN_ACTION]), [human], false, { now: NOW, lane: implement });
    const { text } = renderReport([v], { apply: true });
    expect(text).toContain('**1 reserved**');
  });

  it('the project digest does not call a reserved member a stalled dispatch', () => {
    const r = classifyDispatch({ comments: [], labels: ['agent:implement', HUMAN_ACTION], ageDays: QUIET_AFTER_DAYS + 5, now: new Date(NOW) });
    expect(r.disposition).toBeNull();
  });
});
