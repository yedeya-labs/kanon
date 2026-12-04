import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import {
  DEPLOY_OUTCOMES,
  DEPLOY_PARTITION,
  SMOKE_CHECK_PARTITION,
  DEPLOY_REFUSALS,
  DEPLOY_ROLES,
  DEPLOY_STAGES,
  ESCALATION_CATEGORIES,
  ESCALATION_REASONS,
  FINDING_PARTITION,
  GUARDS,
  KANON_ERRORS,
  LANES,
  PROMPT_CACHE_TTLS,
  AUTHS,
  LANE_ROLES,
  NOTIFY_FAILURES,
  NOTIFY_HOOKS,
  NOTIFY_KINDS,
  NOTIFY_OUTCOMES,
  NOTIFY_SKIP_REASONS,
  REASON_OUTCOME,
  RESERVED_PARTITION,
  ROLES,
  SCHEMAS,
  SMOKE_OUTCOMES,
  SMOKE_REFUSALS,
  SMOKE_STAGES,
  SMOKE_TRIGGERS,
  STAGES,
  STORE_FIELDS,
  describeErrors,
  validate,
} from '../../actions/agent-telemetry/schema.mjs';
import {
  failedStage,
  kanonVersion,
  parseStages,
  TIMEOUT_SLACK_MS,
  runBoth,
  timedOut,
  transcriptCounts,
} from '../../actions/agent-telemetry/agent-telemetry.mjs';
import { pinOf } from '../../scripts/telemetry-work-items.mjs';
import { classifyResult, parseObjects } from '../../actions/agent-classify/classify-agent-result.mjs';
import { ESCALATION_CATEGORIES as FILE_CATEGORIES } from '../../scripts/lib/escalation-paths.mjs';
import { KINDS as MESSAGE_KINDS } from '../../scripts/lib/notify-contract.mjs';

/**
 * Plan 0002 step S1 and plan 0003 step M1: the schema module, the reason codes, the
 * attribution fields and the version-2 row. Every check in the S1 and M1 rows of those plans'
 * order of moves is here, by name.
 */

type Row = Record<string, unknown>;
const RUN = SCHEMAS.run![2]!;
const WORK = SCHEMAS.work_item![1]!;

const BASE_ENV = {
  TELEMETRY_NOW: '2026-10-02T10:00:00.000Z',
  GITHUB_RUN_ID: '33679229731',
  GITHUB_RUN_ATTEMPT: '1',
  GITHUB_EVENT_NAME: 'pull_request',
  GITHUB_WORKFLOW: 'Review (Reviewer)',
  GITHUB_JOB: 'review',
  TELEMETRY_CLAUDE_ARGS: '--model claude-opus-5\n--effort high\n--max-turns 70',
  TELEMETRY_LANE: 'review',
  TELEMETRY_KANON_REF: 'v0.12.0',
  TELEMETRY_JOB_STATUS: 'success',
};

const dir = mkdtempSync(join(tmpdir(), 'telemetry-v2-'));
const file = (name: string, objects: unknown[]) => {
  const f = join(dir, name);
  writeFileSync(f, objects.map((o) => JSON.stringify(o, null, 2)).join('\n'));
  return f;
};
const INIT = { type: 'system', subtype: 'init', model: 'claude-opus-5' };
const RESULT = {
  type: 'result', is_error: false, terminal_reason: 'completed', num_turns: 12, duration_ms: 90_000,
  total_cost_usd: 0.8, usage: { input_tokens: 5, output_tokens: 50 },
  modelUsage: { 'claude-opus-5': { canonicalModel: 'claude-opus-5', costUSD: 0.8 } },
};

/** Execution files for every classifier branch, beside the fixtures already in the tree. */
const CASES: Record<string, { file: string | null; env?: Record<string, string>; outcome: string; reason: string }> = {
  none: { file: file('ok.json', [INIT, RESULT]), outcome: 'ok', reason: 'none' },
  model_never_ran: {
    file: file('capped.json', [INIT, { type: 'result', is_error: true, num_turns: 1, modelUsage: { 'claude-haiku-4-5': {} } }]),
    outcome: 'unavailable', reason: 'model_never_ran',
  },
  no_model_ran: {
    file: file('nomodel.json', [{ type: 'result', is_error: true, num_turns: 1, modelUsage: {} }]),
    env: { TELEMETRY_CLAUDE_ARGS: '--max-turns 5' },
    outcome: 'unavailable', reason: 'no_model_ran',
  },
  turn_cap: {
    file: file('turns.json', [INIT, { ...RESULT, is_error: true, terminal_reason: 'max_turns' }]),
    outcome: 'exhausted', reason: 'turn_cap',
  },
  budget_cap: {
    file: file('budget.json', [INIT, { ...RESULT, is_error: true, terminal_reason: 'budget_exhausted' }]),
    outcome: 'exhausted', reason: 'budget_cap',
  },
  did_not_finish: {
    file: file('failed.json', [INIT, { ...RESULT, is_error: true, terminal_reason: 'api_error', api_error_status: 529 }]),
    env: { TELEMETRY_STAGES: 'token=success checkout=success hook=success setup=success agent=failure' },
    outcome: 'failed', reason: 'did_not_finish',
  },
  // kanon#1639: a clean run whose agent stopped on a precondition it found mid-run (kanon#1564).
  precondition_stop: {
    file: file('stopped.json', [INIT, { ...RESULT, result: 'KANON-STOP: the context names no project tracking issue' }]),
    env: { TELEMETRY_STAGES: 'token=success checkout=success hook=success setup=success agent=success' },
    outcome: 'failed', reason: 'precondition_stop',
  },
  no_result_file: {
    file: null,
    env: { TELEMETRY_STAGES: 'token=success checkout=failure hook=skipped setup=skipped agent=skipped', TELEMETRY_JOB_STATUS: 'failure' },
    outcome: 'not-reached', reason: 'no_result_file',
  },
};

const both = (execution: string | null, env: Record<string, string> = {}) =>
  runBoth({ agent: 'reviewer', ...(execution ? { execution_file: execution } : {}) }, { ...BASE_ENV, ...env });

/** A valid run row to mutate: the fixture that finished. */
const finished = () => both('tests/fixtures/agent-blocks/finished.json').v2 as Row;

describe('the field lists (plan 0002 §2.1, plan 0003 §3.3)', () => {
  it('a run row has sixty fields and a work-item row eighty-four', () => {
    expect(Object.keys(RUN)).toHaveLength(60);
    expect(Object.keys(WORK)).toHaveLength(84);
  });

  it('marks exactly the plans\' required fields', () => {
    const required = (fields: Record<string, { required?: boolean }>) =>
      Object.entries(fields).filter(([, f]) => f.required).map(([k]) => k).sort();
    expect(required(RUN)).toEqual([
      'kanon_version', 'lane', 'outcome', 'reason', 'recorded_at', 'role', 'row_kind', 'run_attempt',
      'run_id', 'schema_version', 'tag',
    ]);
    expect(required(WORK)).toEqual(['closed_at', 'fate', 'pr_number', 'recorded_at', 'row_kind', 'schema_version', 'tag']);
  });

  it('carries none of the fields version 2 drops, and none the store sets', () => {
    for (const dropped of ['reason_text', 'workflow', 'job', 'commit', 'agent', 'outcome_label', 'severities', 'model_arg', 'additions', 'deletions', 'models', ...STORE_FIELDS]) {
      expect(Object.keys(RUN)).not.toContain(dropped);
      expect(Object.keys(WORK)).not.toContain(dropped);
    }
  });

  it('reserves `work`, `finding` and `deploy`: no lane may take the work-item, finding or deploy partition\'s name (plan 0002 §4, plan 0006 §2.3, plan 0010 §10)', () => {
    expect(RESERVED_PARTITION).toBe('work');
    expect(FINDING_PARTITION).toBe('finding');
    expect(DEPLOY_PARTITION).toBe('deploy');
    expect(LANES).not.toContain(RESERVED_PARTITION);
    expect(LANES).not.toContain(FINDING_PARTITION);
    expect(LANES).not.toContain(DEPLOY_PARTITION);
    expect(Object.keys(LANE_ROLES)).not.toContain(DEPLOY_PARTITION);
    // Plan 0013 S3: the smoke-check partition, which no lane may take either.
    expect(SMOKE_CHECK_PARTITION).toBe('smoke_check');
    expect(LANES).not.toContain(SMOKE_CHECK_PARTITION);
    expect(LANES.length).toBeGreaterThan(0);
  });

  it('runs every lane as one of the six roles', () => {
    for (const lane of LANES) expect(ROLES).toContain(LANE_ROLES[lane]);
  });

  it('holds the Merger\'s escalation list to the rules merge-gate.mjs escalates by', () => {
    const src = readFileSync('scripts/merge-gate.mjs', 'utf8');
    const rules = [...new Set([...src.matchAll(/\bstop\('([a-z-]+)'/g)].map((m) => m[1]))].sort();
    expect(rules.length).toBeGreaterThan(0);
    expect([...ESCALATION_REASONS].sort()).toEqual(rules);
  });

  it("holds the escalation categories to the escalation file's closed list, and builds one boolean per category (kanon#54)", () => {
    expect(FILE_CATEGORIES.length).toBeGreaterThan(0);
    expect([...ESCALATION_CATEGORIES]).toEqual([...FILE_CATEGORIES]);
    expect(Object.keys(WORK).filter((k) => k.startsWith('esc_'))).toEqual(FILE_CATEGORIES.map((c) => `esc_${c}`));
    for (const c of FILE_CATEGORIES) expect(WORK[`esc_${c}`]).toEqual({ type: 'bool' });
    const item = { schema_version: 1, row_kind: 'work_item', tag: 'run', recorded_at: '2026-10-02T10:00:00Z', pr_number: 7, closed_at: '2026-10-01T09:00:00Z', fate: 'merged' };
    expect(validate({ ...item, esc_pipeline: true, esc_payments: false, esc_other: true })).toEqual({ ok: true });
    expect(validate({ ...item, esc_billing: true })).toEqual({ ok: false, errors: [{ field: 'esc_billing', problem: 'unknown' }] });
  });

  it('names a guard Kanon ships for every entry of the guard list', () => {
    for (const guard of GUARDS) {
      const found = [`scripts/${guard}.mjs`, `actions/${guard}/action.yml`].some((p) => {
        try { readFileSync(p); return true; } catch { return false; }
      });
      expect(found, guard).toBe(true);
    }
  });
});

describe('the reason codes (plan 0002 §2.3)', () => {
  it('classifies every branch to its code, and each code belongs to its kind', () => {
    for (const [code, c] of Object.entries(CASES)) {
      const { row, v2 } = both(c.file, c.env);
      expect(row.outcome, code).toBe(c.outcome);
      expect(v2?.reason, code).toBe(c.reason);
      expect(REASON_OUTCOME[c.reason]).toBe(c.outcome);
    }
    expect(Object.keys(CASES).sort()).toEqual(Object.keys(REASON_OUTCOME).sort());
  });

  it('returns a code beside the sentence, and the sentence never reaches the version-2 row', () => {
    const c = classifyResult({ is_error: true, num_turns: 1, modelUsage: {} }, 'claude-opus-5');
    expect(c.code).toBe('model_never_ran');
    expect(c.why).toMatch(/never ran/);
    const { row, v2 } = both(CASES.model_never_ran!.file);
    expect(String(row.reason)).toMatch(/never ran/); // the version-1 row is unchanged
    expect(JSON.stringify(v2)).not.toContain(String(row.reason));
  });

  it('names the dollar cap by its subtype too, as the classifier does', () => {
    expect(classifyResult({ is_error: true, subtype: 'error_max_budget_usd', modelUsage: { 'claude-opus-5': {} } }, 'claude-opus-5').code).toBe('budget_cap');
  });
});

/**
 * Kanon#1008. Run 38628914592, the Lead's revise of PR #915, ran 100 turns against `--max-turns
 * 90`. `claude-code-action` failed its step for that ("Claude reported a successful result after
 * 100 turns, exceeding the configured maximum of 90"), but the result it wrote says `success`
 * and `completed`, and the row recorded `completed` and `ok`. The fixture is that run's result,
 * as its log printed it and its row recorded `terminal_reason`.
 */
describe('a run the action failed past its turn cap is a cap hit (kanon#1008)', () => {
  const OVERSHOT = 'tests/fixtures/telemetry/turn-cap-overshoot.json';
  const LEAD = {
    TELEMETRY_LANE: 'lead-revise',
    TELEMETRY_CLAUDE_ARGS: '--model claude-opus-5-5\n--effort high\n--max-turns 90',
  };
  const AGENT_FAILED = 'token=success checkout=success hook=success setup=success agent=failure finish=skipped';
  const AGENT_PASSED = 'token=success checkout=success hook=success setup=success agent=success finish=success';

  it('records terminal_reason max_turns and outcome exhausted, on both rows', () => {
    const { row, v2, errors } = both(OVERSHOT, { ...LEAD, TELEMETRY_STAGES: AGENT_FAILED, TELEMETRY_JOB_STATUS: 'failure' });
    expect(row).toMatchObject({ outcome: 'exhausted', terminal_reason: 'max_turns', num_turns: 100, max_turns: 90 });
    expect(v2).toMatchObject({ outcome: 'exhausted', reason: 'turn_cap', terminal_reason: 'max_turns', num_turns: 100, max_turns: 90 });
    expect(errors).toEqual([]);
  });

  it('reads the failed agent stage on its own, when the lane passes no job status', () => {
    const { v2 } = both(OVERSHOT, { ...LEAD, TELEMETRY_STAGES: AGENT_FAILED, TELEMETRY_JOB_STATUS: '' });
    expect(v2).toMatchObject({ outcome: 'exhausted', reason: 'turn_cap', terminal_reason: 'max_turns' });
  });

  it('reads a red job as the failed step, when a lane passes no agent outcome', () => {
    // An adopter's own lane that predates `agent_outcome` (kanon#1014) still has the job's
    // status: a lane that runs the agent `continue-on-error` and reds the job before telemetry.
    const { v2 } = both(OVERSHOT, { ...LEAD, TELEMETRY_STAGES: AGENT_PASSED, TELEMETRY_JOB_STATUS: 'failure' });
    expect(v2).toMatchObject({ outcome: 'exhausted', reason: 'turn_cap', terminal_reason: 'max_turns' });
  });

  it('reads the agent step\'s outcome on a lane that runs it continue-on-error and is still green (kanon#1014)', () => {
    // Code audit, the Overseer, the digests, the telemetry explorer, and a reviewer that posted
    // its verdict: the agent stage concludes `success` and nothing has redded the job when
    // `agent-finish` runs, so the step's `outcome` is the only place the failure shows.
    const { row, v2, errors } = both(OVERSHOT, {
      ...LEAD, TELEMETRY_STAGES: AGENT_PASSED, TELEMETRY_JOB_STATUS: 'success', TELEMETRY_AGENT_OUTCOME: 'failure',
    });
    expect(row).toMatchObject({ outcome: 'exhausted', terminal_reason: 'max_turns' });
    expect(v2).toMatchObject({ outcome: 'exhausted', reason: 'turn_cap', terminal_reason: 'max_turns' });
    expect(errors).toEqual([]);
  });

  it('leaves it ok and completed when the agent step\'s outcome is success', () => {
    const { v2 } = both(OVERSHOT, {
      ...LEAD, TELEMETRY_STAGES: AGENT_PASSED, TELEMETRY_JOB_STATUS: 'success', TELEMETRY_AGENT_OUTCOME: 'success',
    });
    expect(v2).toMatchObject({ outcome: 'ok', reason: 'none', terminal_reason: 'completed' });
  });

  it('a failed agent outcome on a run that finished within its cap is still ok', () => {
    // The outcome only says the step failed; the action's own predicate, past the cap, still decides.
    const { v2 } = both(OVERSHOT, {
      ...LEAD, TELEMETRY_CLAUDE_ARGS: '--model claude-opus-5-5\n--max-turns 100',
      TELEMETRY_STAGES: AGENT_PASSED, TELEMETRY_JOB_STATUS: 'success', TELEMETRY_AGENT_OUTCOME: 'failure',
    });
    expect(v2).toMatchObject({ outcome: 'ok', terminal_reason: 'completed' });
  });

  it('leaves the same result ok and completed when nothing failed', () => {
    // The shape of the two first-week runs that finished past their cap on an action that
    // didn't enforce it: green, so not a cap hit.
    const { row, v2 } = both(OVERSHOT, { ...LEAD, TELEMETRY_STAGES: AGENT_PASSED, TELEMETRY_JOB_STATUS: 'success' });
    expect(row).toMatchObject({ outcome: 'ok', terminal_reason: 'completed' });
    expect(v2).toMatchObject({ outcome: 'ok', reason: 'none', terminal_reason: 'completed' });
  });

  it('leaves it completed when the cap is not known', () => {
    const { v2 } = both(OVERSHOT, { ...LEAD, TELEMETRY_CLAUDE_ARGS: '--model claude-opus-5-5', TELEMETRY_STAGES: AGENT_FAILED, TELEMETRY_JOB_STATUS: 'failure' });
    expect(v2).toMatchObject({ outcome: 'ok', terminal_reason: 'completed' });
  });
});

describe('every fixture\'s version-2 row validates (S1, M1)', () => {
  const fixtures = [
    ...readdirSync('tests/fixtures/agent-blocks').map((f) => join('tests/fixtures/agent-blocks', f)),
    'tests/fixtures/telemetry/transcript.json',
    'tests/fixtures/telemetry/transcript-real.json',
  ];

  it.each(fixtures)('%s', (path) => {
    const { v2, errors } = both(path, { TELEMETRY_STAGES: 'token=success checkout=success hook=success setup=success agent=success' });
    expect(errors).toEqual([]);
    expect(validate(v2)).toEqual({ ok: true });
  });

  it.each(Object.keys(CASES))('the %s case', (code) => {
    const c = CASES[code]!;
    const { v2, errors } = both(c.file, c.env);
    expect(errors).toEqual([]);
    expect(validate(v2)).toEqual({ ok: true });
  });

  it('derives the role from the lane', () => {
    expect(both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_LANE: 'implement' }).v2).toMatchObject({ lane: 'implement', role: 'implementer' });
    expect(both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_LANE: 'lead-split' }).v2).toMatchObject({ lane: 'lead-split', role: 'lead' });
  });

  it('a smoke row validates with its tag, and the tag defaults to run', () => {
    expect(both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_TAG: 'smoke' }).v2?.tag).toBe('smoke');
    expect(finished().tag).toBe('run');
  });

  it('writes no version-2 row without a lane, so an adopter\'s own older lane is unchanged', () => {
    const { row, v2 } = both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_LANE: '' });
    expect(v2).toBeNull();
    expect(row.schema).toBe(1);
  });

  it('carries a run id above 2³¹, which GitHub already issues', () => {
    expect(finished().run_id).toBe(33679229731);
  });
});

describe('an imported run row carries no kanon_version (plan 0002 decision 17)', () => {
  const without = () => { const r = { ...finished() }; delete r.kanon_version; return r; };

  it('is required on every row but the importer\'s', () => {
    expect(validate(without())).toEqual({ ok: false, errors: [{ field: 'kanon_version', problem: 'required' }] });
    expect(validate(without(), { imported: true })).toEqual({ ok: true });
  });

  it('is refused on an imported row, whatever its value', () => {
    for (const kanon_version of ['0.27.0', 'dev']) {
      expect(validate({ ...without(), kanon_version }, { imported: true })).toEqual({ ok: false, errors: [{ field: 'kanon_version', problem: 'not-allowed' }] });
    }
  });

  it('lets an imported not-reached row omit failed_stage, and nothing else (decision 19)', () => {
    const row = (outcome: string, reason: string) => { const r: Row = { ...without(), outcome, reason }; delete r.failed_stage; return r; };
    expect(validate(row('not-reached', 'no_result_file'), { imported: true })).toEqual({ ok: true });
    expect(validate(row('failed', 'did_not_finish'), { imported: true })).toEqual({ ok: false, errors: [{ field: 'failed_stage', problem: 'required' }] });
    expect(validate({ ...row('not-reached', 'no_result_file'), kanon_version: '0.27.0' })).toEqual({ ok: false, errors: [{ field: 'failed_stage', problem: 'required' }] });
  });

  it('changes nothing else an imported row is checked for', () => {
    expect(validate({ ...without(), surplus: 1 }, { imported: true })).toEqual({ ok: false, errors: [{ field: 'surplus', problem: 'unknown' }] });
    const noReason = without();
    delete noReason.reason;
    expect(validate(noReason, { imported: true })).toEqual({ ok: false, errors: [{ field: 'reason', problem: 'required' }] });
  });
});

describe('the mutations plan 0002 §8 lists each fail validate', () => {
  const fails = (row: Row, field: string) => {
    const v = validate(row);
    expect(v.ok, field).toBe(false);
    if (!v.ok) expect(v.errors.map((e) => e.field)).toContain(field);
  };

  it('an extra field', () => fails({ ...finished(), workflow: 'Review' }, 'workflow'));
  it('a reason sentence', () => fails({ ...finished(), reason: 'the agent ran and did not finish (num_turns 3)' }, 'reason'));
  it('turn_cap with outcome ok', () => fails({ ...finished(), reason: 'turn_cap' }, 'reason'));
  it('not-reached without failed_stage', () => {
    const { v2 } = both(null, CASES.no_result_file!.env);
    expect(validate(v2)).toEqual({ ok: true });
    const row = { ...(v2 as Row) };
    delete row.failed_stage;
    fails(row, 'failed_stage');
  });
  it('a failed_stage on a run that finished', () => fails({ ...finished(), failed_stage: 'agent' }, 'failed_stage'));
  it('a kanon_error outside the list', () => fails({ ...finished(), kanon_error: 'disk_full' }, 'kanon_error'));
  it('a lane named work', () => fails({ ...finished(), lane: 'work' }, 'lane'));
  it('a role its lane does not run as', () => fails({ ...finished(), role: 'lead' }, 'role'));
  it('a run row with row_kind work_item', () => fails({ ...finished(), row_kind: 'work_item', schema_version: 1 }, 'run_id'));
  it('a work-item row carrying a run field', () => {
    const item = { schema_version: 1, row_kind: 'work_item', tag: 'run', recorded_at: '2026-10-02T10:00:00Z', pr_number: 7, closed_at: '2026-10-01T09:00:00Z', fate: 'merged' };
    expect(validate(item)).toEqual({ ok: true });
    fails({ ...item, total_cost_usd: 1.2 }, 'total_cost_usd');
  });
  it('a version the kind does not have', () => {
    fails({ ...finished(), schema_version: 1 }, 'schema_version');
    fails({ ...finished(), schema_version: 5 }, 'schema_version');
    const item = { schema_version: 2, row_kind: 'work_item', tag: 'run', recorded_at: '2026-10-02T10:00:00Z', pr_number: 7, closed_at: '2026-10-01T09:00:00Z', fate: 'merged' };
    fails(item, 'schema_version');
  });
  it('a time that is not ISO-8601 UTC', () => {
    fails({ ...finished(), recorded_at: '2026-10-02 10:00:00' }, 'recorded_at');
    fails({ ...finished(), recorded_at: '2026-10-02T10:00:00+02:00' }, 'recorded_at');
    fails({ ...finished(), recorded_at: '2026-13-45T10:00:00Z' }, 'recorded_at');
  });
  it('a field the store sets', () => fails({ ...finished(), received_at: '2026-10-02T10:00:00Z' }, 'received_at'));
  it('a value of the wrong type', () => fails({ ...finished(), num_turns: '20' }, 'num_turns'));
  it('an integer at 2³¹', () => fails({ ...finished(), num_turns: 2 ** 31 }, 'num_turns'));
  it('a model id that is not one', () => fails({ ...finished(), model: 'Opus, the big one' }, 'model'));
  it('a missing required field', () => {
    const row = finished();
    delete row.kanon_version;
    fails(row, 'kanon_version');
  });

  it('checks a work item\'s lists element by element', () => {
    const item = { schema_version: 1, row_kind: 'work_item', tag: 'run', recorded_at: '2026-10-02T10:00:00Z', pr_number: 7, closed_at: '2026-10-01T09:00:00Z', fate: 'merged' };
    expect(validate({ ...item, closing_issues: '12,40', escalation_reasons: 'checks-failed,escalating-path', guard_failures: 'dco:2,spec-guard:1' })).toEqual({ ok: true });
    fails({ ...item, closing_issues: '12,src/x.ts' }, 'closing_issues');
    fails({ ...item, escalation_reasons: 'checks-failed,looked odd' }, 'escalation_reasons');
    fails({ ...item, escalation_reasons: 'made-up-rule' }, 'escalation_reasons');
    fails({ ...item, guard_failures: 'dco:2,not-a-guard:1' }, 'guard_failures');
    fails({ ...item, closing_issues: Array.from({ length: 21 }, (_, i) => i + 1).join(',') }, 'closing_issues');
  });

  it('names fields, never values', () => {
    const secret = 'src/payments/charge.ts leaked a stack trace';
    const v = validate({ ...finished(), reason: secret, workflow: secret, [secret]: 1 });
    expect(v.ok).toBe(false);
    if (!v.ok) {
      expect(JSON.stringify(v.errors)).not.toContain(secret);
      expect(describeErrors(v.errors)).not.toContain(secret);
      expect(v.errors.map((e) => e.field)).toEqual(expect.arrayContaining(['reason', 'workflow', '(unnamed)']));
    }
  });
});

describe('fault attribution (plan 0002 §2.6)', () => {
  it('reads kanon_version from the action ref, and an untagged ref is dev', () => {
    expect(kanonVersion('v0.12.0')).toBe('0.12.0');
    expect(kanonVersion('0.12.0')).toBe('0.12.0');
    expect(kanonVersion('main')).toBe('dev');
    expect(kanonVersion('ef04d1a95c3d1b9f0e1c5f6a7b8c9d0e1f2a3b4c')).toBe('dev');
    expect(kanonVersion('')).toBe('dev');
  });

  // kanon#454: a lane reaches the action through `$/`, whose `action_ref` is the commit it
  // resolved to. The runner's real values, from a Kanon review run at v0.30.0.
  const SHA = '3a8bbd91d480849fa610dccf5593461673a7b133';
  const LANE_JOB = 'yedeya-labs/kanon/.github/workflows/review-agent-job.yml@refs/tags/v0.30.0';
  it('reads a $/ call\'s release from the job\'s workflow, when the action came from that commit', () => {
    expect(kanonVersion(SHA, LANE_JOB, SHA)).toBe('0.30.0');
    expect(kanonVersion(SHA, 'yedeya-labs/kanon/.github/workflows/review-agent-job.yml@refs/tags/0.30.0', SHA)).toBe('0.30.0');
    // A release in `action_ref` wins over the workflow's.
    expect(kanonVersion('v0.31.0', LANE_JOB, SHA)).toBe('0.31.0');
  });
  it('says dev for a $/ call from a dev checkout, or a workflow at another commit or ref', () => {
    expect(kanonVersion(SHA, 'yedeya-labs/kanon/.github/workflows/agent-blocks-smoke.yml@refs/heads/main', SHA)).toBe('dev');
    expect(kanonVersion(SHA, 'yedeya-labs/kanon/.github/workflows/ci.yml@refs/pull/12/merge', SHA)).toBe('dev');
    expect(kanonVersion(SHA, `yedeya-labs/kanon/.github/workflows/review-agent-job.yml@${SHA}`, SHA)).toBe('dev');
    expect(kanonVersion(SHA, 'yedeya-labs/kanon/.github/workflows/review-agent-job.yml@refs/tags/v0.30.0-rc.1', SHA)).toBe('dev');
    // An adopter's own workflow at its own tag, calling the action at a SHA: not Kanon's release.
    expect(kanonVersion(SHA, 'o/r/.github/workflows/release.yml@refs/tags/v1.2.3', 'ef04d1a95c3d1b9f0e1c5f6a7b8c9d0e1f2a3b4c')).toBe('dev');
    expect(kanonVersion('main', LANE_JOB, SHA)).toBe('dev');
    expect(kanonVersion('', LANE_JOB, '')).toBe('dev');
    expect(kanonVersion(SHA, LANE_JOB, '')).toBe('dev');
  });
  // kanon#1830: a candidate, `candidate-vX.Y.Z` (plan 0009), is the same code as its stable
  // release, so its rows carry `X.Y.Z`, as the work-item collector's `pinOf` gives for it.
  it('reads a candidate tag as its release, from the action ref or the job\'s workflow', () => {
    const CANDIDATE_JOB = 'yedeya-labs/kanon/.github/workflows/review-agent-job.yml@refs/tags/candidate-v0.45.0';
    expect(kanonVersion(SHA, CANDIDATE_JOB, SHA)).toBe('0.45.0');
    expect(kanonVersion('candidate-v0.45.0')).toBe('0.45.0');
    expect(kanonVersion(SHA, CANDIDATE_JOB, SHA)).toBe(pinOf('uses: yedeya-labs/kanon/.github/workflows/telemetry-collect.yml@candidate-v0.45.0'));
    // Still dev: a branch, a SHA pin, a workflow at another commit, an empty ref, and a near miss.
    expect(kanonVersion(SHA, 'yedeya-labs/kanon/.github/workflows/review-agent-job.yml@refs/heads/candidate-v0.45.0', SHA)).toBe('dev');
    expect(kanonVersion(SHA, `yedeya-labs/kanon/.github/workflows/review-agent-job.yml@${SHA}`, SHA)).toBe('dev');
    expect(kanonVersion(SHA, CANDIDATE_JOB, 'ef04d1a95c3d1b9f0e1c5f6a7b8c9d0e1f2a3b4c')).toBe('dev');
    expect(kanonVersion('', CANDIDATE_JOB, '')).toBe('dev');
    expect(kanonVersion('candidate-0.45.0')).toBe('dev');
    expect(kanonVersion('xcandidate-v0.45.0')).toBe('dev');
    expect(kanonVersion('candidate-v0.45.0-rc.1')).toBe('dev');
  });
  it('writes the release a $/ lane pins into the row, and dev from a dev checkout', () => {
    const row = (ref: string) => both('tests/fixtures/agent-blocks/finished.json', {
      TELEMETRY_KANON_REF: SHA, TELEMETRY_KANON_WORKFLOW_REF: ref, TELEMETRY_KANON_WORKFLOW_SHA: SHA,
    }).v2 as Row;
    expect(row(LANE_JOB).kanon_version).toBe('0.30.0');
    expect(validate(row(LANE_JOB)).ok).toBe(true);
    expect(row('yedeya-labs/kanon/.github/workflows/agent-blocks-smoke.yml@refs/heads/main').kanon_version).toBe('dev');
  });
  it('hands the normaliser the job\'s workflow ref and commit', () => {
    const action = parse(readFileSync('actions/agent-telemetry/action.yml', 'utf8')) as { runs: { steps: { id?: string, env?: Record<string, string> }[] } };
    const env = action.runs.steps.find((s) => s.id === 'row')?.env;
    expect(env).toMatchObject({
      TELEMETRY_KANON_REF: '${{ github.action_ref }}',
      TELEMETRY_KANON_WORKFLOW_REF: '${{ job.workflow_ref }}',
      TELEMETRY_KANON_WORKFLOW_SHA: '${{ job.workflow_sha }}',
    });
  });

  it('takes the first stage that ended the run, in the order the lane gave', () => {
    const o = parseStages('token=success checkout=success hook=failure setup=skipped agent=skipped finish=success');
    expect(failedStage(o, 'not-reached')).toBe('hook');
    expect(failedStage(o, 'ok')).toBeUndefined();
    expect(failedStage(parseStages('token=success checkout=success hook=success setup=success agent=cancelled'), 'not-reached')).toBe('agent');
    expect(failedStage(parseStages('token=skipped checkout=skipped hook=skipped setup=skipped agent=skipped finish=skipped'), 'not-reached')).toBe('token');
    expect(failedStage(parseStages('token=success checkout=success hook=success setup=success agent=success finish=skipped'), 'failed')).toBe('agent');
    expect(failedStage(parseStages('token=success checkout=success hook=success setup=success agent=success finish=failure'), 'failed')).toBe('finish');
    expect(failedStage(parseStages('token=failure checkout=skipped hook=skipped setup=skipped agent=failure'), 'failed')).toBe('token');
    expect(failedStage([], 'failed')).toBeUndefined();
    expect([...STAGES].sort()).toEqual(['agent', 'checkout', 'finish', 'hook', 'setup', 'token']);
  });

  it('keeps the lane\'s own order: the review lane mints its token last', () => {
    // A Kanon step between the checkout and agent-setup failed: the first stage the review
    // lane never reached is `setup`, not `token`, which it runs after the hook.
    const review = parseStages('checkout=success setup=skipped hook=skipped token=skipped agent=skipped finish=success');
    expect(review.map(([s]) => s)).toEqual(['checkout', 'setup', 'hook', 'token', 'agent', 'finish']);
    expect(failedStage(review, 'not-reached')).toBe('setup');
    expect(failedStage(parseStages('checkout=success token=failure setup=skipped agent=skipped'), 'not-reached')).toBe('token');
    expect(parseStages('hook=failure hook=success')).toEqual([['hook', 'failure']]);
  });

  it('never blames a stage the lane ran on past: a tolerated hook, then a failed agent, is the agent', () => {
    // The review lane's hook steps are `continue-on-error`: their CONCLUSION is success, which
    // is what the lane passes. The agent's is too (its reconcile step reds the job instead).
    const { v2, errors } = both(CASES.did_not_finish!.file, {
      TELEMETRY_STAGES: 'checkout=success setup=success hook=success token=success agent=success',
      TELEMETRY_LANE: 'review',
    });
    expect(errors).toEqual([]);
    expect(v2).toMatchObject({ outcome: 'failed', failed_stage: 'agent' });
  });

  it('a lane whose hook fails records failed_stage hook, and nothing else from the hook', () => {
    const { v2, errors } = both(null, {
      TELEMETRY_STAGES: 'token=success checkout=success hook=failure setup=skipped agent=skipped finish=skipped',
      TELEMETRY_JOB_STATUS: 'failure',
    });
    expect(errors).toEqual([]);
    expect(v2).toMatchObject({ outcome: 'not-reached', reason: 'no_result_file', failed_stage: 'hook' });
    expect(v2).not.toHaveProperty('kanon_error');
    // Only the stage outcomes come in: nothing names the hook's own steps.
    expect(parseStages('hook=failure install=failure Run_npm_ci=failure')).toEqual([['hook', 'failure']]);
  });

  it('a missing hook records Kanon\'s code for it', () => {
    const { v2, errors } = both(null, {
      TELEMETRY_STAGES: 'token=success checkout=success hook=failure setup=skipped agent=skipped',
      TELEMETRY_KANON_ERROR: 'hook_missing',
    });
    expect(errors).toEqual([]);
    expect(v2).toMatchObject({ failed_stage: 'hook', kanon_error: 'hook_missing' });
  });

  it('a kanon_error outside the list leaves the row unwritten, naming the field', () => {
    const { errors } = both(null, {
      TELEMETRY_STAGES: 'token=failure',
      TELEMETRY_KANON_ERROR: 'something else',
    });
    expect(errors.map((e) => e.field)).toEqual(['kanon_error']);
  });

  it('keeps the error list and its emitters in step', () => {
    const emitted = new Set<string>();
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    for (const path of [...walk('actions'), ...walk('.github'), ...walk('scripts')]) {
      if (!/\.(mjs|js|sh|ya?ml)$/.test(path)) continue;
      for (const line of readFileSync(path, 'utf8').split('\n')) {
        if (/^\s*(#|\/\/|\*)/.test(line)) continue;
        for (const m of line.matchAll(/kanon-error=([a-z0-9_]+)/g)) emitted.add(m[1]!);
      }
    }
    expect([...emitted].sort()).toEqual([...KANON_ERRORS].sort());
  });
});

describe('plan 0003 M1: the job and transcript fields', () => {
  it('a cancelled job records job_status cancelled', () => {
    const { v2, errors } = both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_JOB_STATUS: 'cancelled' });
    expect(errors).toEqual([]);
    expect(v2?.job_status).toBe('cancelled');
  });

  it('a cancelled job that ran its timeout timed out; one that did not, or wasn\'t cancelled, did not', () => {
    const now = '2026-10-02T10:00:00.000Z';
    expect(timedOut('cancelled', '2026-10-02T09:15:00Z', '45', now)).toBe(true);
    // Cancelled AT its limit, stamped 16 s after the job started (a measured setup), recorded
    // 5 s after the cancel: the stamp sees 44m49s, and it is still the timeout.
    expect(timedOut('cancelled', '2026-10-02T09:15:16Z', '45', '2026-10-02T10:00:05Z')).toBe(true);
    // …and with a slow image pull, a minute and a half late.
    expect(timedOut('cancelled', '2026-10-02T09:16:30Z', '45', '2026-10-02T10:00:05Z')).toBe(true);
    // Cancelled clearly before the limit: by hand, ten minutes short, or just past the slack.
    expect(timedOut('cancelled', '2026-10-02T09:25:00Z', '45', now)).toBe(false);
    expect(timedOut('cancelled', '2026-10-02T09:18:01Z', '45', now)).toBe(false);
    expect(TIMEOUT_SLACK_MS).toBe(180_000);
    expect(timedOut('failure', '2026-10-02T09:00:00Z', '45', now)).toBe(false);
    expect(timedOut('cancelled', '', '45', now)).toBeUndefined();
    expect(timedOut('', '2026-10-02T09:00:00Z', '45', now)).toBeUndefined();
    const { v2 } = both('tests/fixtures/agent-blocks/finished.json', {
      TELEMETRY_JOB_STATUS: 'cancelled', TELEMETRY_JOB_STARTED_AT: '2026-10-02T09:00:00Z', TELEMETRY_TIMEOUT_MINUTES: '45',
    });
    expect(v2?.timed_out).toBe(true);
  });

  it('an execution file with no tool events leaves tool_errors absent, not 0', () => {
    const v2 = finished();
    expect(v2).not.toHaveProperty('tool_errors');
    expect(v2).not.toHaveProperty('tool_calls');
    expect(v2).not.toHaveProperty('compactions');
  });

  it('counts tool calls, tool errors and compactions when the transcript is there', () => {
    const path = 'tests/fixtures/telemetry/transcript.json';
    expect(transcriptCounts(parseObjects(readFileSync(path, 'utf8')))).toEqual({ tool_calls: 3, tool_errors: 1, compactions: 1 });
    expect(both(path).v2).toMatchObject({ tool_calls: 3, tool_errors: 1, compactions: 1, subagents_spawned: 1, cache_write_5m_tokens: 2000 });
  });

  // #97: a real Reviewer run's execution file (claude-code-action@v1.0.239), with every text,
  // thinking block, tool input and tool output stripped. Its run made 33 tool calls, and 6 of
  // them failed (5 permission denials and one command that exited non-zero); it didn't compact.
  const REAL = 'tests/fixtures/telemetry/transcript-real.json';
  type Block = { type?: string; id?: string; tool_use_id?: string };
  type Message = { type?: string; message?: { content?: unknown } };
  const realObjects = () => parseObjects(readFileSync(REAL, 'utf8')) as Message[];

  it('counts a real execution file: every tool call, every failed one, and no compaction', () => {
    expect(transcriptCounts(realObjects())).toEqual({ tool_calls: 33, tool_errors: 6, compactions: 0 });
    expect(both(REAL).v2).toMatchObject({ tool_calls: 33, tool_errors: 6, compactions: 0, permission_denials: 5 });
  });

  it('the real file carries a result for every tool call, so its tool_errors is a count, not a guess', () => {
    const ids = (type: string, key: string) => realObjects()
      .flatMap((o) => (Array.isArray(o.message?.content) ? (o.message.content as Block[]) : []))
      .filter((b) => b.type === type)
      .map((b) => b[key as 'id' | 'tool_use_id'])
      .sort();
    expect(ids('tool_use', 'id')).toHaveLength(33);
    expect(ids('tool_result', 'tool_use_id')).toEqual(ids('tool_use', 'id'));
  });

  it('a file without the CLI\'s system events leaves compactions absent, not 0', () => {
    const counts = transcriptCounts(realObjects().filter((o) => o.type !== 'system'));
    expect(counts).toEqual({ tool_calls: 33, tool_errors: 6 });
    expect(counts).not.toHaveProperty('compactions');
  });

  it('a compaction is evidence of itself, with or without the init event', () => {
    const tool = { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1' }] } };
    const result = { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1' }] } };
    expect(transcriptCounts([tool, { type: 'system', subtype: 'compact_boundary' }, result]))
      .toEqual({ tool_calls: 1, tool_errors: 0, compactions: 1 });
  });

  it('tool calls with no tool results leave tool_errors absent, not 0', () => {
    const counts = transcriptCounts(realObjects().filter((o) => o.type !== 'user'));
    expect(counts).toEqual({ tool_calls: 33, compactions: 0 });
    expect(counts).not.toHaveProperty('tool_errors');
  });

  it('a transcript with no tool calls records zero tool errors, which it can know', () => {
    const counts = transcriptCounts([{ type: 'system', subtype: 'init' }, { type: 'assistant', message: { content: [{ type: 'text', text: '' }] } }]);
    expect(counts).toEqual({ tool_calls: 0, tool_errors: 0, compactions: 0 });
  });

  it('maps a terminal reason the schema doesn\'t know to other, so a CLI release can\'t fail rows', () => {
    const path = file('newreason.json', [INIT, { ...RESULT, terminal_reason: 'some_new_reason' }]);
    expect(both(path).v2?.terminal_reason).toBe('other');
  });
});

describe('where the rows go', () => {
  const telemetry = parse(readFileSync('actions/agent-telemetry/action.yml', 'utf8')) as {
    runs: { steps: { uses?: string; with?: Record<string, string> }[] };
  };
  const uploads = telemetry.runs.steps.filter((s) => s.uses?.startsWith('actions/upload-artifact'));

  it('falsifier: the old collector\'s prefix still matches exactly one artifact, the version-1 row', () => {
    const names = uploads.map((s) => String(s.with?.name));
    expect(names.filter((n) => n.startsWith('agent-telemetry-'))).toEqual([
      'agent-telemetry-${{ inputs.agent }}-${{ github.run_id }}-${{ github.run_attempt }}',
    ]);
    expect(uploads.find((s) => s.with?.name?.startsWith('agent-telemetry-'))?.with?.path).toBe('qa-agent-telemetry.json');
  });

  it('uploads the version-2 row as a second artifact, kanon-telemetry-<lane>-<run id>-<attempt>', () => {
    const v2 = uploads.filter((s) => s.with?.name?.startsWith('kanon-telemetry-'));
    expect(v2.map((s) => s.with)).toEqual([expect.objectContaining({
      name: 'kanon-telemetry-${{ inputs.lane }}-${{ github.run_id }}-${{ github.run_attempt }}',
      path: 'kanon-telemetry.json',
    })]);
  });

  type Step = { uses?: string; with?: Record<string, unknown> };
  type Workflow = { jobs: Record<string, { uses?: string; with?: Record<string, unknown>; steps?: Step[] }> };
  const workflows = readdirSync('.github/workflows').filter((f) => f.endsWith('.yml'))
    .map((f) => ({ f, doc: parse(readFileSync(join('.github/workflows', f), 'utf8')) as Workflow }));
  const finishCalls = workflows.flatMap(({ f, doc }) => Object.values(doc.jobs).flatMap((j) =>
    (j.steps ?? []).filter((s) => s.uses === '$/actions/agent-finish').map((s) => ({ f, with: s.with ?? {} }))));
  const spineCalls = workflows.flatMap(({ f, doc }) => Object.values(doc.jobs)
    .filter((j) => j.uses === '$/.github/workflows/agent-lane.yml').map((j) => ({ f, with: j.with ?? {} })));

  // THE EXEMPTION (`K-PRIN-11`): a lane the store's schema doesn't name yet passes `lane: ""`,
  // which the spine documents as writing the version-1 row alone, so it sends no version-2 row the
  // store would refuse. Its name joins `LANE_ROLES` once the store's intake takes it, which ships
  // before the release that writes it (docs/telemetry.md). The list is pinned: a lane is a red test
  // until it is named here, with the change that ends its exemption. Empty since kanon#966 named
  // the diagnose lane, `deploy-diagnose`.
  const NOT_YET_IN_SCHEMA: Record<string, string> = {};
  type LaneCall = { f: string; with: Record<string, unknown> };
  const laneCalls = (): LaneCall[] => [...finishCalls, ...spineCalls].filter((c) => c.f !== 'agent-lane.yml' && c.f !== 'lane-agent-job.yml' && c.f !== 'agent-blocks-smoke.yml');
  /** What is wrong with the lanes' names: each names a schema lane, or is exempt and names none. */
  const laneNameProblems = (calls: LaneCall[], exempt: Record<string, string>, schema: readonly string[] = LANES): string[] => {
    const out: string[] = [];
    for (const [f, why] of Object.entries(exempt)) {
      if (!/^kanon#\d+$/.test(why)) out.push(`${f} is exempt without the issue that ends it`);
      if (schema.includes(f.replace(/^agent-|\.yml$/g, ''))) out.push(`${f} is exempt, but the schema names it now`);
      if (!calls.some((c) => c.f === f)) out.push(`${f} is exempt, but no such lane runs the agent`);
    }
    for (const c of calls) {
      if (c.f in exempt) { if (c.with.lane !== '') out.push(`${c.f} is exempt, so it must pass lane: ""`); }
      else if (!schema.includes(String(c.with.lane))) out.push(`${c.f} names the lane "${String(c.with.lane)}", which the schema lacks`);
    }
    return out;
  };

  it('every Kanon lane names a lane from the schema\'s list, with no exemption left', () => {
    expect(laneCalls().length).toBe(17);
    expect(Object.keys(NOT_YET_IN_SCHEMA)).toEqual([]);
    expect(laneNameProblems(laneCalls(), NOT_YET_IN_SCHEMA)).toEqual([]);
  });

  it('the diagnose lane passes its own name, deploy-diagnose, which the schema names as the Explorer\'s (kanon#966)', () => {
    const diagnose = laneCalls().filter((c) => c.f === 'agent-deploy-diagnose.yml');
    expect(diagnose.map((c) => c.with.lane)).toEqual(['deploy-diagnose']);
    expect(diagnose.map((c) => c.with.role)).toEqual(['Explorer']);
    expect(LANE_ROLES['deploy-diagnose']).toBe('explorer');
    // Its rows validate under the name: the role the lane maps to, and no other.
    const row = { ...finished(), lane: 'deploy-diagnose', role: 'explorer' };
    expect(validate(row)).toEqual({ ok: true });
    expect(validate({ ...row, role: 'reviewer' })).toEqual({ ok: false, errors: [{ field: 'role', problem: 'lane-mismatch' }] });
    // Passing nothing again, or the schema dropping the name, is red.
    const blank = laneCalls().map((c) => (c.f === 'agent-deploy-diagnose.yml' ? { ...c, with: { ...c.with, lane: '' } } : c));
    expect(laneNameProblems(blank, NOT_YET_IN_SCHEMA)).toEqual(['agent-deploy-diagnose.yml names the lane "", which the schema lacks']);
    expect(laneNameProblems(laneCalls(), NOT_YET_IN_SCHEMA, LANES.filter((l) => l !== 'deploy-diagnose')))
      .toEqual(['agent-deploy-diagnose.yml names the lane "deploy-diagnose", which the schema lacks']);
  });

  describe('the exemption cannot widen (K-PRIN-11)', () => {
    /** An exemption as kanon#966's was, for a lane the schema doesn't name: the diagnose lane, before it. */
    const BEFORE = LANES.filter((l) => l !== 'deploy-diagnose');
    const EXEMPT = { 'agent-deploy-diagnose.yml': 'kanon#966' };
    const unnamed = () => laneCalls().map((c) => (c.f === 'agent-deploy-diagnose.yml' ? { ...c, with: { ...c.with, lane: '' } } : c));

    it('an exempt lane that passes lane: "" while the schema lacks it is green', () => {
      expect(laneNameProblems(unnamed(), EXEMPT, BEFORE)).toEqual([]);
    });
    it('a lane passing lane: "" outside the list is red', () => {
      const calls = laneCalls().map((c) => (c.f === 'agent-lead.yml' ? { ...c, with: { ...c.with, lane: '' } } : c));
      expect(laneNameProblems(calls, NOT_YET_IN_SCHEMA)).toEqual(['agent-lead.yml names the lane "", which the schema lacks']);
    });
    it('a lane added to the list is red, whether the schema names it or no such lane runs', () => {
      expect(laneNameProblems(laneCalls(), { 'agent-lead.yml': 'kanon#966' })).toEqual(expect.arrayContaining([
        'agent-lead.yml is exempt, but the schema names it now', 'agent-lead.yml is exempt, so it must pass lane: ""',
      ]));
      expect(laneNameProblems(laneCalls(), { 'agent-nothing.yml': 'kanon#966' })).toEqual(['agent-nothing.yml is exempt, but no such lane runs the agent']);
    });
    it('an exemption with no issue, or kept once the schema names the lane, is red', () => {
      expect(laneNameProblems(unnamed(), { 'agent-deploy-diagnose.yml': 'later' }, BEFORE)).toEqual(['agent-deploy-diagnose.yml is exempt without the issue that ends it']);
      expect(laneNameProblems(unnamed(), EXEMPT)).toEqual(['agent-deploy-diagnose.yml is exempt, but the schema names it now']);
    });
    it('the exempt lane naming a lane is red', () => {
      expect(laneNameProblems(laneCalls(), EXEMPT, BEFORE)).toEqual(['agent-deploy-diagnose.yml is exempt, so it must pass lane: ""']);
    });
  });

  type Job = { 'timeout-minutes'?: number; steps?: (Step & { id?: string; name?: string; run?: string; 'continue-on-error'?: boolean })[] };
  const laneJobs = workflows.flatMap(({ f, doc }) => Object.values(doc.jobs as Record<string, Job>)
    .filter((j) => (j.steps ?? []).some((s) => s.uses === '$/actions/agent-finish'))
    .map((j) => ({ f, job: j, with: j.steps!.find((s) => s.uses === '$/actions/agent-finish')!.with ?? {} })))
    .filter((c) => c.f !== 'agent-blocks-smoke.yml');

  it('passes each stage as a step conclusion, in the order the job runs those steps', () => {
    expect(laneJobs.length).toBe(12);
    for (const c of laneJobs) {
      // The agent step's outcome is passed beside the stages, never as one (kanon#1014): it
      // feeds only whether the step failed, so a tolerated step is still never blamed.
      expect(Object.keys(c.with).filter((k) => k.endsWith('-outcome') && k !== 'agent-outcome'), c.f).toEqual([]);
      const pairs = String(c.with.stages ?? '').trim().split(/\s+(?=[a-z]+=)/);
      // A job that mints an App token passes that stage too; the digests mint none (plan 0004
      // step 10), so theirs are the checkout, the set-up and the agent.
      const mints = c.job.steps!.some((s) => s.id === 'app-token');
      expect(pairs.length, c.f).toBeGreaterThanOrEqual(mints ? 4 : 3);
      if (mints) expect(pairs.some((p) => p.startsWith('token=')), c.f).toBe(true);
      const at: number[] = [];
      for (const pair of pairs) {
        const m = /^([a-z]+)=\$\{\{ (.*) \}\}$/.exec(pair);
        expect(m, `${c.f} ${pair}`).not.toBeNull();
        expect(STAGES, c.f).toContain(m![1]);
        // A conclusion, so a tolerated step is never blamed; never an output a step wrote.
        expect(m![2], `${c.f} ${pair}`).not.toMatch(/\.outcome|outputs/);
        const ids = [...m![2]!.matchAll(/steps\.([a-z-]+)\.conclusion/g)].map((x) => x[1]);
        expect(ids.length, `${c.f} ${pair}`).toBeGreaterThan(0);
        at.push(c.job.steps!.findIndex((s) => s.id === ids[0]));
      }
      expect(at.every((i) => i >= 0), c.f).toBe(true);
      expect(at, `${c.f}: stages out of the job's order`).toEqual([...at].sort((x, y) => x - y));
      expect(pairs.at(-1), c.f).toBe('agent=${{ steps.agent.conclusion }}');
    }
  });

  it('passes no Kanon code from a step the lane runs on past', () => {
    for (const c of laneJobs) {
      for (const id of [...String(c.with['kanon-error'] ?? '').matchAll(/steps\.([a-z-]+)\.outputs\.kanon-error/g)].map((m) => m[1])) {
        expect(c.job.steps!.find((s) => s.id === id)?.['continue-on-error'], `${c.f} ${id}`).not.toBe(true);
      }
    }
  });

  it('every lane stamps its start first and passes its own timeout, so a timed-out run says so', () => {
    for (const c of laneJobs) {
      expect(c.job.steps![0]?.id, c.f).toBe('job');
      expect(c.job.steps![0]?.run, c.f).toContain('started-at=$(date -u +%Y-%m-%dT%H:%M:%SZ)');
      expect(c.with['job-started-at'], c.f).toBe('${{ steps.job.outputs.started-at }}');
      // The spine's agent job (kanon#274) is handed the lane's timeout as an input.
      if (c.f === 'lane-agent-job.yml') expect(c.with['timeout-minutes']).toBe('${{ inputs.timeout-minutes }}');
      else expect(Number(c.with['timeout-minutes']), c.f).toBe(c.job['timeout-minutes']);
    }
  });

  it('the spine hands the finish block both Kanon codes and its lane', () => {
    const spine = laneJobs.find((c) => c.f === 'lane-agent-job.yml')!.with;
    expect(String(spine['kanon-error'])).toContain('steps.hook.outputs.kanon-error');
    expect(String(spine['kanon-error'])).toContain('steps.setup.outputs.kanon-error');
    expect(spine.lane).toBe('${{ inputs.lane }}');
  });

  it('the spine reports no hook failure for a lane that runs no hook (kanon#326)', () => {
    const spine = laneJobs.find((c) => c.f === 'lane-agent-job.yml')!.with;
    expect(String(spine.stages)).toContain("hook=${{ !inputs.project-setup && 'success' || steps.hook.conclusion");
    // A Lead run whose label step (after agent-setup) fails ends at the agent, and one whose
    // PATH step (before it) fails ends at the set-up: never at the hook it never runs.
    expect(failedStage(parseStages('token=success checkout=success hook=success setup=success agent=skipped finish=success'), 'not-reached')).toBe('agent');
    expect(failedStage(parseStages('token=success checkout=success hook=success setup=skipped agent=skipped finish=success'), 'not-reached')).toBe('setup');
  });

  it('the finish block hands all of it to the telemetry action', () => {
    const finish = parse(readFileSync('actions/agent-finish/action.yml', 'utf8')) as { runs: { steps: Step[] } };
    const t = finish.runs.steps.find((s) => s.uses === '$/actions/agent-telemetry')!.with!;
    expect(t.stages).toBe('${{ inputs.stages }} finish=${{ steps.quality.conclusion }}');
    expect(String(t.kanon_error)).toContain('inputs.kanon-error');
    expect(String(t.kanon_error)).toContain('steps.quality.outputs.kanon-error');
    expect(t).toMatchObject({ lane: '${{ inputs.lane }}', tag: '${{ inputs.tag }}', job_status: '${{ inputs.job-status }}' });
  });

  it('a lane that runs its agent continue-on-error hands the finish block the step\'s outcome (kanon#1014)', () => {
    // Its conclusion is `success` even when the action failed the step, so the outcome is the
    // only signal a turn-cap overshoot leaves. A lane whose agent step can fail has the stage.
    const tolerant: string[] = [];
    for (const c of laneJobs) {
      const agent = c.job.steps!.find((s) => s.id === 'agent');
      expect(agent?.uses, c.f).toBe('$/actions/agent-run');
      if (agent?.['continue-on-error'] === true) {
        tolerant.push(c.f);
        expect(c.with['agent-outcome'], c.f).toBe('${{ steps.agent.outcome }}');
      } else {
        expect(c.with['agent-outcome'], c.f).toBeUndefined();
      }
    }
    expect(tolerant.sort()).toEqual([
      'agent-project-digest.yml', 'agent-weekly-digest.yml', 'code-audit-agent-job.yml',
      'explore-telemetry-agent-job.yml', 'overseer-agent-job.yml', 'review-agent-job.yml',
    ]);
  });

  it('the finish block hands the agent outcome to the telemetry action, which hands it to the normaliser', () => {
    const finish = parse(readFileSync('actions/agent-finish/action.yml', 'utf8')) as {
      inputs: Record<string, unknown>; runs: { steps: Step[] };
    };
    expect(finish.inputs['agent-outcome']).toMatchObject({ required: false, default: '' });
    expect(finish.runs.steps.find((s) => s.uses === '$/actions/agent-telemetry')!.with!.agent_outcome).toBe('${{ inputs.agent-outcome }}');
    const telemetry = parse(readFileSync('actions/agent-telemetry/action.yml', 'utf8')) as {
      inputs: Record<string, unknown>; runs: { steps: (Step & { id?: string; env?: Record<string, string> })[] };
    };
    expect(telemetry.inputs.agent_outcome).toMatchObject({ required: false, default: '' });
    expect(telemetry.runs.steps.find((s) => s.id === 'row')?.env?.TELEMETRY_AGENT_OUTCOME).toBe('${{ inputs.agent_outcome }}');
  });

  it('every hook-missing error writes its code', () => {
    const files = workflows.map(({ f }) => join('.github/workflows', f));
    let errors = 0;
    for (const path of files) {
      const src = readFileSync(path, 'utf8');
      // The project-setup hook's, and the Explorer's sweep hook's (plan 0004 step 12).
      const n = (src.match(/title=(project-setup|explore-sweep) hook missing::/g) ?? []).length;
      errors += n;
      expect((src.match(/echo "kanon-error=hook_missing" >> "\$GITHUB_OUTPUT"/g) ?? []).length, path).toBe(n);
    }
    // The review lane calls no hook since kanon#185, so it has no presence check either.
    // The explore lane checks two hooks, the project-setup hook and its sweep hook (plan 0004 step 12).
    expect(errors).toBe(6);
  });

  it('the blocks smoke marks its row smoke', () => {
    const smoke = finishCalls.find((c) => c.f === 'agent-blocks-smoke.yml');
    expect(smoke?.with.tag).toBe('smoke');
  });
});

describe('the script writes the version-2 row only when it validates', () => {
  const runScript = (env: Record<string, string>) => {
    const out = mkdtempSync(join(tmpdir(), 'telemetry-cli-'));
    const v1 = join(out, 'v1.json');
    const v2 = join(out, 'v2.json');
    const stdout = execFileSync('node', [
      'actions/agent-telemetry/agent-telemetry.mjs', '--agent', 'reviewer',
      '--execution-file', 'tests/fixtures/agent-blocks/finished.json', '--out', v1, '--out-v2', v2,
    ], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...BASE_ENV, ...env } });
    return { stdout, v1: existsSync(v1), v2: existsSync(v2) ? JSON.parse(readFileSync(v2, 'utf8')) as Row : null };
  };

  it('a valid row is written', () => {
    const r = runScript({});
    expect(r.v1).toBe(true);
    expect(r.v2).toMatchObject({ schema_version: 2, lane: 'review', kanon_version: '0.12.0' });
  });

  it('an invalid row is not written, and the warning names the field, not its value', () => {
    const r = runScript({ TELEMETRY_KANON_ERROR: 'quoted src/app.ts' });
    expect(r.v1).toBe(true);
    expect(r.v2).toBeNull();
    expect(r.stdout).toMatch(/::warning title=agent-telemetry::.*kanon_error \(enum\)/);
    expect(r.stdout.split('\n').filter((l) => l.startsWith('::'))).not.toContainEqual(expect.stringContaining('src/app.ts'));
  });

  it('no lane, no version-2 row', () => {
    expect(runScript({ TELEMETRY_LANE: '' }).v2).toBeNull();
  });
});

describe('run row version 3: the TTL the run was pinned at (#546)', () => {
  const V3 = SCHEMAS.run![3]!;

  it('is version 2 and `prompt_cache_ttl`, nothing else', () => {
    expect(Object.keys(V3).sort()).toEqual([...Object.keys(RUN), 'prompt_cache_ttl'].sort());
    for (const [name, field] of Object.entries(RUN)) if (name !== 'schema_version') expect(V3[name], name).toEqual(field);
    expect(V3.prompt_cache_ttl).toEqual({ type: 'enum', values: [...PROMPT_CACHE_TTLS] });
    expect([...PROMPT_CACHE_TTLS]).toEqual(['5m', '1h', 'default']);
  });

  it('still accepts a version-2 row, which an older release writes, and refuses the field on one', () => {
    const old: Row = { ...finished(), schema_version: 2 };
    delete old.prompt_cache_ttl;
    expect(validate(old)).toEqual({ ok: true });
    const v = validate({ ...old, prompt_cache_ttl: '5m' });
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors).toEqual([{ field: 'prompt_cache_ttl', problem: 'unknown' }]);
  });

  it('writes the TTL the lane handed in, and leaves out one it does not know', () => {
    for (const ttl of ['5m', '1h', 'default']) {
      const { v2, errors } = both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_PROMPT_CACHE_TTL: ttl });
      expect(errors, ttl).toEqual([]);
      expect(v2, ttl).toMatchObject({ schema_version: 3, prompt_cache_ttl: ttl });
    }
    // Not handed in, by a lane that doesn't pass it: unknown, never `default`. Without its one
    // field the row is version 2, which a collector or ingest function from an older release
    // still accepts: the blocks smoke's row is one.
    for (const ttl of ['', '10m', '5m\nlane=x']) {
      const { v2, errors } = both('tests/fixtures/agent-blocks/finished.json', { TELEMETRY_PROMPT_CACHE_TTL: ttl });
      expect(errors, ttl).toEqual([]);
      expect(v2, ttl).toMatchObject({ schema_version: 2 });
      expect(v2, ttl).not.toHaveProperty('prompt_cache_ttl');
    }
  });

  type Step = { id?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown> };
  const action = (name: string) => parse(readFileSync(join('actions', name, 'action.yml'), 'utf8')) as {
    inputs: Record<string, unknown>; outputs?: Record<string, { value: string }>; runs: { steps: Step[] };
  };

  it("agent-run says the TTL it set, `default` when the lane left it unset, and nothing for a value it can't vouch for", () => {
    const run = action('agent-run');
    expect(run.outputs?.['prompt-cache-ttl']?.value).toBe('${{ steps.ttl.outputs.value }}');
    const step = run.runs.steps.find((s) => s.id === 'ttl')!;
    expect(step.env).toEqual({ TTL: '${{ inputs.prompt-cache-ttl }}' });
    // Before the agent step, which stays last.
    expect(run.runs.steps.findIndex((s) => s.id === 'ttl')).toBeLessThan(run.runs.steps.findIndex((s) => s.id === 'agent'));
    const out = (ttl: string) => {
      const d = mkdtempSync(join(tmpdir(), 'agent-run-ttl-'));
      const f = join(d, 'out');
      writeFileSync(f, '');
      execFileSync('bash', ['-e', '-c', step.run!], { env: { PATH: process.env.PATH ?? '', TTL: ttl, GITHUB_OUTPUT: f } });
      return readFileSync(f, 'utf8');
    };
    expect(out('5m')).toBe('value=5m\n');
    expect(out('1h')).toBe('value=1h\n');
    expect(out('')).toBe('value=default\n');
    expect(out('5m\nat=x')).toBe('value=\n');
    expect(out('5 m')).toBe('value=\n');
  });

  it('agent-finish hands it to the telemetry action, which hands it to the normaliser', () => {
    const finish = action('agent-finish');
    expect(finish.inputs['prompt-cache-ttl']).toMatchObject({ required: false, default: '' });
    const t = finish.runs.steps.find((s) => s.uses === '$/actions/agent-telemetry')!.with!;
    expect(t.prompt_cache_ttl).toBe('${{ inputs.prompt-cache-ttl }}');
    const telemetry = action('agent-telemetry');
    expect(telemetry.inputs.prompt_cache_ttl).toMatchObject({ required: false, default: '' });
    expect(telemetry.runs.steps.find((s) => s.id === 'row')?.env?.TELEMETRY_PROMPT_CACHE_TTL).toBe('${{ inputs.prompt_cache_ttl }}');
  });

  it("every lane hands the finish block its own agent step's TTL", () => {
    type Workflow = { jobs: Record<string, { steps?: Step[] }> };
    const files = [
      ...readdirSync('.github/workflows').filter((f) => f.endsWith('.yml')).map((f) => join('.github/workflows', f)),
      'tests/fixtures/agent-direct-lane.yml',
    ];
    let calls = 0;
    for (const path of files) {
      const doc = parse(readFileSync(path, 'utf8')) as Workflow;
      for (const job of Object.values(doc.jobs ?? {})) {
        const steps = job.steps ?? [];
        const finish = steps.find((s) => s.uses === '$/actions/agent-finish');
        if (!finish) continue;
        calls += 1;
        expect(steps.find((s) => s.uses === '$/actions/agent-run')?.id, path).toBe('agent');
        expect(finish.with?.['prompt-cache-ttl'], path).toBe('${{ steps.agent.outputs.prompt-cache-ttl }}');
      }
    }
    // The twelve lane jobs, the blocks smoke, and the direct-lane fixture.
    expect(calls).toBe(14);
  });
});

describe('run row version 4: the counts the turn-budget measurement asked for (#173)', () => {
  const V3 = SCHEMAS.run![3]!;
  const V4 = SCHEMAS.run![4]!;
  const COUNTS = ['review_open_items', 'issue_ac_count'];
  const tmp = mkdtempSync(join(tmpdir(), 'telemetry-v4-'));
  const body = (name: string, text: string) => { const f = join(tmp, name); writeFileSync(f, text); return f; };
  const REVIEW = body('review.md', '**Reviewer** <!-- kanon:role=reviewer -->\n\nTwo things.\n\n<!-- qa:open-items 2 -->\n');
  const ISSUE = body('issue.md', '## Acceptance criteria\n\n- one\n- two\n- three\n');
  const FINISHED = 'tests/fixtures/agent-blocks/finished.json';
  const revise = { TELEMETRY_LANE: 'implement-revise', TELEMETRY_PR: '41', TELEMETRY_REVIEW_BODY_FILE: REVIEW };
  const implement = { TELEMETRY_LANE: 'implement', TELEMETRY_ISSUE_NUMBER: '7', TELEMETRY_ISSUE_BODY_FILE: ISSUE };

  it('is version 3 and the two counts, nothing else, each a non-negative integer', () => {
    expect(Object.keys(V4).sort()).toEqual([...Object.keys(V3), ...COUNTS].sort());
    for (const [name, field] of Object.entries(V3)) if (name !== 'schema_version') expect(V4[name], name).toEqual(field);
    for (const c of COUNTS) expect(V4[c], c).toEqual({ type: 'int', max: 2 ** 31 - 1 });
    expect(V4.schema_version).toEqual({ type: 'enum', values: [4], required: true });
  });

  it('accepts each count, 0 among them, and refuses a negative, a fraction or a string', () => {
    const row: Row = { ...finished(), schema_version: 4 };
    for (const c of COUNTS) {
      for (const n of [0, 1, 37]) expect(validate({ ...row, [c]: n }), `${c} ${n}`).toEqual({ ok: true });
      for (const [bad, problem] of [[-1, 'range'], [1.5, 'type'], ['3', 'type'], [null, 'type']] as const) {
        expect(validate({ ...row, [c]: bad }), `${c} ${String(bad)}`).toEqual({ ok: false, errors: [{ field: c, problem }] });
      }
    }
  });

  it('still accepts versions 2 and 3, and refuses the counts on them', () => {
    for (const version of [2, 3]) {
      const old: Row = { ...finished(), schema_version: version };
      expect(validate(old)).toEqual({ ok: true });
      for (const c of COUNTS) expect(validate({ ...old, [c]: 1 }), `${version} ${c}`).toEqual({ ok: false, errors: [{ field: c, problem: 'unknown' }] });
    }
  });

  it('a revise run records the open items of the review it answers, at version 4', () => {
    const { v2, errors } = both(FINISHED, revise);
    expect(errors).toEqual([]);
    expect(v2).toMatchObject({ schema_version: 4, lane: 'implement-revise', review_open_items: 2 });
    expect(v2).not.toHaveProperty('issue_ac_count');
    // With its TTL too: version 4 holds version 3's field.
    expect(both(FINISHED, { ...revise, TELEMETRY_PROMPT_CACHE_TTL: '1h' }).v2)
      .toMatchObject({ schema_version: 4, prompt_cache_ttl: '1h', review_open_items: 2 });
  });

  it('only a revise lane reads the review, and only for a row that names its pull request', () => {
    for (const env of [{ ...revise, TELEMETRY_LANE: 'review' }, { ...revise, TELEMETRY_PR: '' }]) {
      const { v2, errors } = both(FINISHED, env);
      expect(errors).toEqual([]);
      expect(v2).toMatchObject({ schema_version: 2 });
      expect(v2).not.toHaveProperty('review_open_items');
    }
    expect(both(FINISHED, { ...revise, TELEMETRY_LANE: 'lead-revise' }).v2).toMatchObject({ schema_version: 4, review_open_items: 2 });
  });

  it('an implement run records the issue\'s acceptance criteria, at version 4', () => {
    const { v2, errors } = both(FINISHED, implement);
    expect(errors).toEqual([]);
    expect(v2).toMatchObject({ schema_version: 4, lane: 'implement', issue_ac_count: 3 });
    expect(v2).not.toHaveProperty('review_open_items');
  });

  it('an unread body, or a review the count can\'t be read from, records nothing and stays at version 2', () => {
    const cases = [
      { ...implement, TELEMETRY_ISSUE_BODY_FILE: join(tmp, 'missing.md') },
      { ...revise, TELEMETRY_REVIEW_BODY_FILE: join(tmp, 'missing.md') },
      { ...revise, TELEMETRY_REVIEW_BODY_FILE: body('person.md', 'Please fix. <!-- qa:open-items 4 -->') },
      { ...revise, TELEMETRY_REVIEW_BODY_FILE: body('old.md', '**Reviewer** <!-- kanon:role=reviewer -->\nNo marker.') },
    ];
    for (const env of cases) {
      const { v2, errors } = both(FINISHED, env);
      expect(errors).toEqual([]);
      expect(v2).toMatchObject({ schema_version: 2 });
      for (const c of COUNTS) expect(v2).not.toHaveProperty(c);
    }
  });
});


describe('the run row records which Claude credential it ran on (plan 0009 §12, A6)', () => {
  const FINISHED = 'tests/fixtures/agent-blocks/finished.json';

  it('`auth` is an enum of exactly `subscription` and `api-key`, optional, on every run row version', () => {
    expect([...AUTHS]).toEqual(['subscription', 'api-key']);
    for (const [version, fields] of Object.entries(SCHEMAS.run!)) {
      expect(fields.auth, `version ${version}`).toEqual({ type: 'enum', values: ['subscription', 'api-key'] });
    }
  });

  it('accepts its two values, at version 2, and refuses any other', () => {
    const row: Row = { ...finished(), schema_version: 2 };
    delete row.auth;
    for (const auth of ['subscription', 'api-key']) expect(validate({ ...row, auth }), auth).toEqual({ ok: true });
    for (const bad of ['oauth', 'API-KEY', 'api_key', 'subscription ', '', 'sk-ant-oat01', 'sk-ant-api03', 'none']) {
      expect(validate({ ...row, auth: bad }), JSON.stringify(bad)).toEqual({ ok: false, errors: [{ field: 'auth', problem: 'enum' }] });
    }
    for (const bad of [1, true, null, ['api-key']]) {
      expect(validate({ ...row, auth: bad }), JSON.stringify(bad)).toEqual({ ok: false, errors: [{ field: 'auth', problem: 'type' }] });
    }
  });

  it('a row without it validates, at every version', () => {
    for (const version of [2, 3, 4]) {
      const row: Row = { ...finished(), schema_version: version };
      delete row.auth;
      expect(validate(row), `version ${version}`).toEqual({ ok: true });
    }
  });

  it('writes the credential the lane handed in, and never raises the row\'s version for it', () => {
    for (const auth of ['subscription', 'api-key']) {
      const { v2, errors } = both(FINISHED, { TELEMETRY_AUTH: auth });
      expect(errors, auth).toEqual([]);
      expect(v2, auth).toMatchObject({ schema_version: 2, auth });
      expect(both(FINISHED, { TELEMETRY_AUTH: auth, TELEMETRY_PROMPT_CACHE_TTL: '1h' }).v2).toMatchObject({ schema_version: 3, auth });
    }
  });

  it('leaves out a value it does not know, never guessing `subscription`', () => {
    for (const auth of ['', 'oauth', 'api-key\nlane=x', 'sk-ant-oat01-abc']) {
      const { v2, errors } = both(FINISHED, { TELEMETRY_AUTH: auth });
      expect(errors, auth).toEqual([]);
      expect(v2, auth).not.toHaveProperty('auth');
    }
  });

  type Step = { id?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown> };
  const action = (name: string) => parse(readFileSync(join('actions', name, 'action.yml'), 'utf8')) as {
    inputs: Record<string, unknown>; outputs?: Record<string, { value: string }>; runs: { steps: Step[] };
  };

  it('agent-run\'s output reaches the row: agent-finish, then the telemetry action, then the normaliser', () => {
    expect(action('agent-run').outputs?.auth?.value).toBe('${{ steps.credential.outputs.auth }}');
    const finish = action('agent-finish');
    expect(finish.inputs.auth).toMatchObject({ required: false, default: '' });
    expect(finish.runs.steps.find((s) => s.uses === '$/actions/agent-telemetry')!.with!.auth).toBe('${{ inputs.auth }}');
    const telemetry = action('agent-telemetry');
    expect(telemetry.inputs.auth).toMatchObject({ required: false, default: '' });
    expect(telemetry.runs.steps.find((s) => s.id === 'row')?.env?.TELEMETRY_AUTH).toBe('${{ inputs.auth }}');
  });

  it('every lane hands the finish block its own agent step\'s `auth`, and no secret', () => {
    type Workflow = { jobs: Record<string, { steps?: Step[] }> };
    const files = [
      ...readdirSync('.github/workflows').filter((f) => f.endsWith('.yml')).map((f) => join('.github/workflows', f)),
      'tests/fixtures/agent-direct-lane.yml',
    ];
    let calls = 0;
    for (const path of files) {
      const doc = parse(readFileSync(path, 'utf8')) as Workflow;
      for (const job of Object.values(doc.jobs ?? {})) {
        const finish = (job.steps ?? []).find((s) => s.uses === '$/actions/agent-finish');
        if (!finish) continue;
        calls += 1;
        expect(finish.with?.auth, path).toBe('${{ steps.agent.outputs.auth }}');
        for (const v of Object.values(finish.with ?? {})) expect(String(v), path).not.toMatch(/secrets\.|claude-token|anthropic-api-key/i);
      }
    }
    // The twelve lane jobs, the blocks smoke, and the direct-lane fixture.
    expect(calls).toBe(14);
  });
});


describe('the deploy row (plan 0010 §10, step D3)', () => {
  const DEPLOY = SCHEMAS.deploy![1]!;
  /** A production deploy that succeeded: the last of a two-environment chain. */
  const deployed = (): Row => ({
    schema_version: 1, row_kind: 'deploy', tag: 'run', recorded_at: '2026-10-14T10:00:00Z',
    run_id: 33679229731, run_attempt: 1, trigger: 'release', kanon_version: '0.31.0',
    role: 'production', position: 2, outcome: 'ok',
    prerelease: false, redeploy: false, rollback: false,
    wait_ms: 600_000, build_ms: 120_000, deploy_ms: 240_000, smoke_ms: 30_000, duration_ms: 300_000,
    since_release_ms: 1_500_000,
  });
  const fails = (row: Row, field: string) => {
    const v = validate(row);
    expect(v.ok, field).toBe(false);
    if (!v.ok) expect(v.errors.map((e) => e.field)).toContain(field);
  };

  it('has the twenty-two fields §10 lists, and requires the row, the run, the environment\'s place and the outcome', () => {
    expect(Object.keys(DEPLOY).sort()).toEqual([
      'build_ms', 'deploy_ms', 'duration_ms', 'failed_stage', 'kanon_version', 'outcome', 'position',
      'prerelease', 'recorded_at', 'redeploy', 'refusal', 'role', 'rollback', 'row_kind', 'run_attempt',
      'run_id', 'schema_version', 'since_release_ms', 'smoke_ms', 'tag', 'trigger', 'wait_ms',
    ]);
    const required = Object.entries(DEPLOY).filter(([, f]) => f.required).map(([k]) => k).sort();
    expect(required).toEqual([
      'kanon_version', 'outcome', 'position', 'recorded_at', 'role', 'row_kind', 'run_attempt', 'run_id', 'schema_version', 'tag',
    ]);
  });

  it('holds the closed lists to §10', () => {
    expect([...DEPLOY_ROLES]).toEqual(['production', 'pre-production']);
    expect([...DEPLOY_OUTCOMES]).toEqual(['ok', 'failed', 'smoke_failed', 'refused', 'rejected', 'cancelled']);
    expect([...DEPLOY_STAGES]).toEqual(['gate', 'probe', 'build', 'approval', 'deploy', 'reset', 'smoke']);
    expect([...DEPLOY_REFUSALS]).toEqual([
      'draft', 'no-release', 'not-default-branch', 'declaration-mismatch', 'ci-red', 'ci-timeout',
      'superseded', 'trust-unbound', 'probe-unconfigured', 'not-maintainer',
    ]);
  });

  it('a valid row validates, and so do a refusal, a failure and a dispatched rollback', () => {
    expect(validate(deployed())).toEqual({ ok: true });
    expect(validate({ ...deployed(), role: 'pre-production', position: 1 })).toEqual({ ok: true });
    expect(validate({ ...deployed(), outcome: 'refused', failed_stage: 'gate', refusal: 'ci-red' })).toEqual({ ok: true });
    expect(validate({ ...deployed(), outcome: 'smoke_failed', failed_stage: 'smoke' })).toEqual({ ok: true });
    expect(validate({ ...deployed(), trigger: 'workflow_dispatch', rollback: true })).toEqual({ ok: true });
    for (const tag of ['smoke', 'test']) expect(validate({ ...deployed(), tag })).toEqual({ ok: true });
  });

  it('a row without `tag`, or with a tag outside run, smoke and test, is rejected', () => {
    const row = deployed();
    delete row.tag;
    fails(row, 'tag');
    fails({ ...deployed(), tag: 'production' }, 'tag');
  });

  it('a row carrying the commit, the release, the adopter\'s version, the environment\'s name or a URL is rejected, naming the field', () => {
    for (const field of ['sha', 'release', 'release_tag', 'version', 'environment', 'url']) {
      const v = validate({ ...deployed(), [field]: 'staging' });
      expect(v, field).toEqual({ ok: false, errors: [{ field, problem: 'unknown' }] });
    }
  });

  it('a role outside the two words, or a position below 1, is rejected', () => {
    for (const role of ['staging', 'prod', 'reviewer', '']) fails({ ...deployed(), role }, 'role');
    fails({ ...deployed(), position: 0 }, 'position');
    fails({ ...deployed(), position: -1 }, 'position');
    fails({ ...deployed(), position: 1.5 }, 'position');
  });

  it('`refusal` only with `refused`, and a refusal names its code', () => {
    fails({ ...deployed(), refusal: 'superseded' }, 'refusal');
    fails({ ...deployed(), outcome: 'failed', failed_stage: 'deploy', refusal: 'ci-red' }, 'refusal');
    fails({ ...deployed(), outcome: 'refused', failed_stage: 'gate' }, 'refusal');
    fails({ ...deployed(), outcome: 'refused', failed_stage: 'gate', refusal: 'looked-wrong' }, 'refusal');
  });

  it('a production dispatch by anyone but the Maintainer is refused `not-maintainer` at stage `deploy` (§13)', () => {
    const dispatch = { ...deployed(), trigger: 'workflow_dispatch', outcome: 'refused', failed_stage: 'deploy' };
    expect(validate({ ...dispatch, refusal: 'not-maintainer' })).toEqual({ ok: true });
    fails({ ...dispatch, refusal: 'not-the-maintainer' }, 'refusal');
  });

  it('`failed_stage` never with `ok`, and always with any other outcome', () => {
    fails({ ...deployed(), failed_stage: 'smoke' }, 'failed_stage');
    for (const outcome of ['failed', 'smoke_failed', 'rejected', 'cancelled']) fails({ ...deployed(), outcome }, 'failed_stage');
    fails({ ...deployed(), outcome: 'failed', failed_stage: 'agent' }, 'failed_stage');
  });

  it('a rollback only on a dispatch', () => {
    fails({ ...deployed(), rollback: true }, 'rollback');
    const row = deployed();
    delete row.trigger;
    fails({ ...row, rollback: true }, 'rollback');
    fails({ ...deployed(), trigger: 'push' }, 'trigger');
  });

  it('no lane may be named `deploy`: a run row with that lane is rejected', () => {
    expect(LANES).not.toContain('deploy');
    fails({ ...finished(), lane: 'deploy' }, 'lane');
  });

  it('version 1 is unchanged by plan 0013: no `reset` stage, no `reset_ms`', () => {
    expect((DEPLOY.failed_stage as { values: readonly string[] }).values).toEqual(['gate', 'probe', 'build', 'approval', 'deploy', 'smoke']);
    fails({ ...deployed(), outcome: 'smoke_failed', failed_stage: 'reset' }, 'failed_stage');
    expect(validate({ ...deployed(), reset_ms: 5_000 })).toEqual({ ok: false, errors: [{ field: 'reset_ms', problem: 'unknown' }] });
  });
});

describe('deploy row version 2: the reset hook (plan 0013 §8, step S2)', () => {
  const V1 = SCHEMAS.deploy![1]!;
  const V2 = SCHEMAS.deploy![2]!;
  const deployed = (): Row => ({
    schema_version: 2, row_kind: 'deploy', tag: 'run', recorded_at: '2026-10-20T10:00:00Z',
    run_id: 33679229731, run_attempt: 1, trigger: 'release', kanon_version: '0.43.0',
    role: 'production', position: 2, outcome: 'ok', wait_ms: 600_000, deploy_ms: 240_000, reset_ms: 8_000, smoke_ms: 30_000,
  });

  it("is version 1's fields and `reset_ms`, with the same required ones", () => {
    expect(Object.keys(V2).sort()).toEqual([...Object.keys(V1), 'reset_ms'].sort());
    const required = (f: typeof V1) => Object.entries(f).filter(([, x]) => x.required).map(([k]) => k).sort();
    expect(required(V2)).toEqual(required(V1));
    expect(V2.reset_ms).toEqual({ type: 'int', max: 2 ** 31 - 1 });
  });

  it('a row with `reset_ms` validates, and so does a smoke check failed at `reset`', () => {
    expect(validate(deployed())).toEqual({ ok: true });
    expect(validate({ ...deployed(), outcome: 'smoke_failed', failed_stage: 'reset' })).toEqual({ ok: true });
    expect(validate({ ...deployed(), outcome: 'smoke_failed', failed_stage: 'smoke' })).toEqual({ ok: true });
  });

  it("keeps version 1's checks: no environment's name, `failed_stage` never with `ok`", () => {
    for (const field of ['sha', 'release', 'environment', 'url']) {
      expect(validate({ ...deployed(), [field]: 'staging' }), field).toEqual({ ok: false, errors: [{ field, problem: 'unknown' }] });
    }
    const v = validate({ ...deployed(), failed_stage: 'reset' });
    expect(v).toEqual({ ok: false, errors: [{ field: 'failed_stage', problem: 'outcome-mismatch' }] });
    for (const reset_ms of [-1, 1.5, '8000']) expect(validate({ ...deployed(), reset_ms }).ok, String(reset_ms)).toBe(false);
  });
});

describe('the smoke-check row (plan 0013 §8, step S2)', () => {
  const SMOKE = SCHEMAS.smoke_check![1]!;
  /** A scheduled smoke run on pre-production that passed, with a reset hook. */
  const passed = (): Row => ({
    schema_version: 1, row_kind: 'smoke_check', tag: 'run', recorded_at: '2026-10-20T03:10:00Z',
    run_id: 33679229731, run_attempt: 1, trigger: 'schedule', kanon_version: '0.43.0',
    role: 'pre-production', position: 1, outcome: 'ok', reset_ran: true,
    wait_ms: 4_000, reset_ms: 12_000, smoke_ms: 95_000, duration_ms: 120_000,
  });
  const fails = (row: Row, field: string, problem?: string) => {
    const v = validate(row);
    expect(v.ok, field).toBe(false);
    if (!v.ok) expect(v.errors, field).toContainEqual(problem ? { field, problem } : expect.objectContaining({ field }));
  };

  it('has the eighteen fields §8 lists, and requires the row, the run, the environment\'s place and the outcome', () => {
    expect(Object.keys(SMOKE).sort()).toEqual([
      'duration_ms', 'failed_stage', 'kanon_version', 'outcome', 'position', 'recorded_at', 'refusal', 'reset_ms',
      'reset_ran', 'role', 'row_kind', 'run_attempt', 'run_id', 'schema_version', 'smoke_ms', 'tag', 'trigger', 'wait_ms',
    ]);
    const required = Object.entries(SMOKE).filter(([, f]) => f.required).map(([k]) => k).sort();
    expect(required).toEqual([
      'kanon_version', 'outcome', 'position', 'recorded_at', 'role', 'row_kind', 'run_attempt', 'run_id', 'schema_version', 'tag',
    ]);
    // `role` and `position` are the deploy row's own, not copies that could drift.
    expect(SMOKE.role).toBe(SCHEMAS.deploy![1]!.role);
    expect(SMOKE.position).toBe(SCHEMAS.deploy![1]!.position);
  });

  it('holds the closed lists to §8, and its kind is not `smoke`, a value of `tag`', () => {
    expect([...SMOKE_TRIGGERS]).toEqual(['schedule', 'workflow_dispatch']);
    expect([...SMOKE_OUTCOMES]).toEqual(['ok', 'failed', 'refused', 'rejected', 'cancelled']);
    expect([...SMOKE_STAGES]).toEqual(['approval', 'reset', 'smoke']);
    expect([...SMOKE_REFUSALS]).toEqual(['no-release', 'declaration-mismatch', 'not-live', 'not-person', 'not-maintainer', 'superseded']);
    expect(Object.keys(SCHEMAS)).not.toContain('smoke');
    fails({ ...passed(), row_kind: 'smoke' }, 'row_kind', 'enum');
  });

  it('a valid row validates, and so does each outcome §7.3 records', () => {
    expect(validate(passed())).toEqual({ ok: true });
    const bare = passed();
    for (const k of ['trigger', 'reset_ran', 'wait_ms', 'reset_ms', 'smoke_ms', 'duration_ms']) delete bare[k];
    expect(validate(bare)).toEqual({ ok: true });
    expect(validate({ ...passed(), trigger: 'workflow_dispatch', role: 'production', position: 2 })).toEqual({ ok: true });
    for (const failed_stage of ['reset', 'smoke']) expect(validate({ ...passed(), outcome: 'failed', failed_stage }), failed_stage).toEqual({ ok: true });
    for (const refusal of SMOKE_REFUSALS) expect(validate({ ...passed(), outcome: 'refused', refusal }), refusal).toEqual({ ok: true });
    expect(validate({ ...passed(), outcome: 'rejected', failed_stage: 'approval' })).toEqual({ ok: true });
    expect(validate({ ...passed(), outcome: 'cancelled' })).toEqual({ ok: true });
    for (const tag of ['smoke', 'test']) expect(validate({ ...passed(), tag }), tag).toEqual({ ok: true });
  });

  it('a row with an `environment`, `release`, `sha` or `url` field is rejected, naming it and never its value (K-OBS-16)', () => {
    for (const field of ['environment', 'release', 'sha', 'url']) {
      const v = validate({ ...passed(), [field]: 'staging.example.com' });
      expect(v, field).toEqual({ ok: false, errors: [{ field, problem: 'unknown' }] });
      expect(JSON.stringify(v)).not.toContain('example.com');
    }
  });

  it('`refusal` only with `refused`, and a refusal names its code', () => {
    fails({ ...passed(), refusal: 'superseded' }, 'refusal', 'outcome-mismatch');
    fails({ ...passed(), outcome: 'failed', failed_stage: 'smoke', refusal: 'not-live' }, 'refusal', 'outcome-mismatch');
    fails({ ...passed(), outcome: 'refused' }, 'refusal', 'required');
    fails({ ...passed(), outcome: 'refused', refusal: 'ci-red' }, 'refusal', 'enum');
  });

  it('`failed_stage` never with `ok`, and a failure names its stage', () => {
    fails({ ...passed(), failed_stage: 'smoke' }, 'failed_stage', 'outcome-mismatch');
    fails({ ...passed(), outcome: 'failed' }, 'failed_stage', 'required');
    fails({ ...passed(), outcome: 'failed', failed_stage: 'deploy' }, 'failed_stage', 'enum');
  });

  it('a value outside each closed list is refused', () => {
    fails({ ...passed(), trigger: 'release' }, 'trigger', 'enum');
    fails({ ...passed(), outcome: 'smoke_failed' }, 'outcome', 'enum');
    fails({ ...passed(), role: 'staging' }, 'role', 'enum');
    fails({ ...passed(), position: 0 }, 'position', 'range');
    fails({ ...passed(), reset_ran: 'yes' }, 'reset_ran', 'type');
  });
});

describe('the notify row (plan 0011 §11, step N5)', () => {
  const NOTIFY = SCHEMAS.notify![1]!;
  /** The project digest, posted through Kanon's Slack hook. */
  const posted = (): Row => ({
    schema_version: 1, row_kind: 'notify', tag: 'run', recorded_at: '2026-10-14T10:00:00Z',
    run_id: 33679229731, run_attempt: 1, producer_attempt: 1, lane: 'project-digest', kanon_version: '0.40.0',
    kind: 'project-digest', contract_version: 1, hook: 'slack', outcome: 'posted', duration_ms: 1_200,
  });
  /** Skipped before the hook was read: no artifact, so no producer attempt and no contract version. */
  const skipped = (skip_reason = 'no-secret'): Row => {
    const row: Row = { ...posted(), outcome: 'skipped', skip_reason };
    delete row.producer_attempt;
    delete row.contract_version;
    return row;
  };
  const fails = (row: Row, field: string) => {
    const v = validate(row);
    expect(v.ok, field).toBe(false);
    if (!v.ok) expect(v.errors.map((e) => e.field)).toContain(field);
  };

  it('has the sixteen fields §11 lists, and requires the row, the run, the lane, the kind, the hook and the outcome', () => {
    expect(Object.keys(NOTIFY).sort()).toEqual([
      'contract_version', 'duration_ms', 'failure', 'hook', 'kanon_version', 'kind', 'lane', 'outcome', 'producer_attempt',
      'recorded_at', 'row_kind', 'run_attempt', 'run_id', 'schema_version', 'skip_reason', 'tag',
    ]);
    const required = Object.entries(NOTIFY).filter(([, f]) => f.required).map(([k]) => k).sort();
    expect(required).toEqual([
      'hook', 'kanon_version', 'kind', 'lane', 'outcome', 'recorded_at', 'row_kind', 'run_attempt', 'run_id', 'schema_version', 'tag',
    ]);
  });

  it('holds the closed lists to §11, and the message kinds to the contract library\'s', () => {
    expect([...NOTIFY_KINDS]).toEqual([...MESSAGE_KINDS]);
    expect([...NOTIFY_HOOKS]).toEqual(['slack', 'webhook', 'custom']);
    expect([...NOTIFY_OUTCOMES]).toEqual(['posted', 'failed', 'skipped']);
    expect([...NOTIFY_SKIP_REASONS]).toEqual(['no-message', 'no-secret']);
    expect([...NOTIFY_FAILURES]).toEqual(['invalid-message', 'hook-step-failed']);
  });

  it('a row of each outcome validates, for each hook kind and each tag', () => {
    expect(validate(posted())).toEqual({ ok: true });
    for (const skip of NOTIFY_SKIP_REASONS) expect(validate(skipped(skip)), skip).toEqual({ ok: true });
    for (const failure of NOTIFY_FAILURES) expect(validate({ ...posted(), outcome: 'failed', failure }), failure).toEqual({ ok: true });
    for (const hook of NOTIFY_HOOKS) expect(validate({ ...posted(), hook }), hook).toEqual({ ok: true });
    for (const kind of ['weekly-digest', 'deploy']) expect(validate({ ...posted(), kind }), kind).toEqual({ ok: true });
    for (const tag of ['smoke', 'test']) expect(validate({ ...posted(), tag }), tag).toEqual({ ok: true });
  });

  it('a re-run of `notify` alone validates: its own attempt 2, the producer\'s attempt 1', () => {
    expect(validate({ ...posted(), run_attempt: 2, producer_attempt: 1 })).toEqual({ ok: true });
    fails({ ...posted(), producer_attempt: 0 }, 'producer_attempt');
    fails({ ...posted(), contract_version: 0 }, 'contract_version');
  });

  it('a row with a `url`, `channel` or `text` is refused whole, naming the field and never the value (decision 14)', () => {
    for (const field of ['url', 'channel', 'text', 'host', 'webhook_url', 'status_body', 'secret', 'title']) {
      const value = 'https://hooks.slack.com/services/T0/B0/xyz';
      const v = validate({ ...posted(), [field]: value });
      expect(v, field).toEqual({ ok: false, errors: [{ field, problem: 'unknown' }] });
      expect(JSON.stringify(v)).not.toContain('hooks.slack.com');
    }
  });

  it('a value outside each closed list is refused', () => {
    fails({ ...posted(), outcome: 'ok' }, 'outcome');
    fails({ ...posted(), hook: 'discord' }, 'hook');
    fails({ ...posted(), kind: 'health' }, 'kind');
    fails({ ...posted(), lane: 'notify' }, 'lane');
    fails({ ...skipped(), skip_reason: 'no-hook' }, 'skip_reason');
    fails({ ...posted(), outcome: 'failed', failure: 'http-500' }, 'failure');
  });

  it('`skip_reason` only with `skipped`, and a skip names its reason', () => {
    fails({ ...posted(), skip_reason: 'no-message' }, 'skip_reason');
    fails({ ...posted(), outcome: 'failed', failure: 'hook-step-failed', skip_reason: 'no-secret' }, 'skip_reason');
    const row = skipped();
    delete row.skip_reason;
    fails(row, 'skip_reason');
  });

  it('`failure` only with `failed`, and a failure names its cause', () => {
    fails({ ...skipped(), failure: 'invalid-message' }, 'failure');
    fails({ ...posted(), failure: 'hook-step-failed' }, 'failure');
    fails({ ...posted(), outcome: 'failed' }, 'failure');
  });

  it('no lane is named `notify`: the row lives in its lane\'s partition, not one of its own', () => {
    expect(LANES).not.toContain('notify');
    fails({ ...finished(), lane: 'notify' }, 'lane');
  });
});
