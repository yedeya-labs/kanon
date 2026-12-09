import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { validate } from '../../actions/agent-telemetry/schema.mjs';
import {
  ENDPOINT, KINDS, MODEL, THRESHOLD, TIMEOUT_MS, UNANSWERED, buildRequest, call, decide, holdsKey, judge, parseResponse, unanswered,
} from '../../scripts/telemetry/jev.mjs';

/**
 * Plan 0006 F6: `jev.mjs`, the client for TypeSafe's Jev that decides whether a private upstream
 * finding is promoted to a public Kanon issue. Every test runs on recorded fixtures and a fake
 * `fetch`; none reaches the network, and no real key exists here.
 */

type J = Record<string, unknown>;
const FIXTURES = 'tests/fixtures/jev';
const fixture = (name: string): J => JSON.parse(readFileSync(`${FIXTURES}/${name}`, 'utf8')) as J;
const INPUT = fixture('input.json') as unknown as Parameters<typeof buildRequest>[0];
const RESPONSE = fixture('response.json');
const KEY = 'k3f9a2';
const KEYS = new Set([KEY, 'q8w7e6']);
const API_KEY = 'ts-test-not-a-key';

/** The fixture response with its answers changed. */
const answering = (kind: J | null, actionable: J | null): J => {
  const answers = { ...(RESPONSE.answers as J) };
  if (kind === null) delete answers.kind; else answers.kind = { ...(answers.kind as J), ...kind };
  if (actionable === null) delete answers.actionable; else answers.actionable = { ...(answers.actionable as J), ...actionable };
  return { ...RESPONSE, answers };
};

type Seen = { url: string; init: RequestInit };
/** A fake `fetch` that records each call and answers `status` and `body`. */
const replying = (body: unknown, status = 200) => {
  const seen: Seen[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as unknown as typeof globalThis.fetch;
  return { fetch, seen };
};

const judged = (body: unknown, status = 200) => judge(INPUT, { keys: KEYS, apiKey: API_KEY, fetch: replying(body, status).fetch });

describe('the wire, pinned by recorded fixtures (§7.3)', () => {
  it('builds exactly the recorded request from the recorded finding', () => {
    expect(buildRequest(INPUT, { keys: KEYS })).toEqual(fixture('request.json'));
  });

  it('posts it to TypeSafe with model jev-latest, the key as a bearer token and a 30-second timeout', async () => {
    const { fetch, seen } = replying(RESPONSE);
    await judge(INPUT, { keys: KEYS, apiKey: API_KEY, fetch });
    expect(seen).toHaveLength(1);
    expect(seen[0]!.url).toBe('https://api.typesafe.ai/v1/systemone');
    expect(ENDPOINT).toBe('https://api.typesafe.ai/v1/systemone');
    expect(MODEL).toBe('jev-latest');
    expect(TIMEOUT_MS).toBe(30_000);
    expect(seen[0]!.init.method).toBe('POST');
    expect(seen[0]!.init.headers).toEqual({ authorization: `Bearer ${API_KEY}`, 'content-type': 'application/json' });
    expect(seen[0]!.init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(seen[0]!.init.body))).toEqual(fixture('request.json'));
  });

  it('reads the recorded response into both answers, and promotes it', async () => {
    expect(parseResponse(JSON.stringify(RESPONSE))).toEqual({ ok: true, choice: 'kanon_bug', choice_confidence: 0.93, noul: 0.96 });
    expect(await judged(RESPONSE)).toEqual({
      call: 'promote', reason: 'kanon_bug', choice: 'kanon_bug', choice_confidence: 0.93, noul: 0.96, noul_confidence: 0.96,
    });
  });

  it('asks the four kinds and the Noul, and only one kind can be promoted', () => {
    const { questions } = buildRequest(INPUT, { keys: KEYS });
    expect(Object.keys(questions.kind.criteria)).toEqual([...KINDS]);
    expect(KINDS).toEqual(['kanon_bug', 'adopter_configuration', 'platform', 'unclear']);
    expect(questions.actionable.type).toBe('noul');
    expect(questions.actionable.instructions).toMatch(/maintainer can act on this .*without asking the adopt/);
    expect(THRESHOLD).toBe(0.90);
  });
});

describe('what the request holds (§7.2)', () => {
  it('never a run id, a time or a finding index, whatever the finding carries', () => {
    const text = JSON.stringify(buildRequest(INPUT, { keys: KEYS }));
    for (const banned of ['98765432101', '98765432177', '2026-10-0', 'run_id', 'recorded_at', 'finding_index', 'first_seen']) {
      expect(text).not.toContain(banned);
    }
  });

  it('sends evidence only from a level-2 finding', () => {
    const codes = { ...INPUT, findings: [{ ...INPUT.findings[0]!, evidence: 'a stray text' }] };
    expect(buildRequest(codes, { keys: KEYS }).state.evidence).toEqual([]);
  });

  it('a request built from a finding that holds an adopter key throws, before fetch is called', async () => {
    const { fetch, seen } = replying(RESPONSE);
    const asField = { ...INPUT, findings: [{ ...INPUT.findings[0]!, kanon_version: KEY }] };
    const inText = { ...INPUT, findings: [{ ...INPUT.findings[1]!, evidence: `Observed: the key ${KEY} failed.` }] };
    for (const input of [asField, inText]) {
      await expect(judge(input, { keys: KEYS, apiKey: API_KEY, fetch })).rejects.toThrow(/adopter key/);
    }
    expect(seen).toHaveLength(0);
  });

  it('a key is refused however the text joins it: by _, by -, in any case, mid-text, or a key that holds - itself (#597)', async () => {
    const hyphenated = 'ab-c7d9';
    const keys = new Set([...KEYS, hyphenated]);
    const texts = [
      `seen under ${KEY}_review`, `${KEY}-prod failed`, KEY.toUpperCase(), `the run of K3f9A2 stopped`,
      `stopped at step 3 under ${KEY} while reviewing`, `path/${KEY}.log was read`, `(${KEY})`,
      `the ${hyphenated} lane`, `x-${hyphenated}-prod`, `${hyphenated.toUpperCase()}_run`,
    ];
    for (const text of texts) {
      const { fetch, seen } = replying(RESPONSE);
      const input = { ...INPUT, findings: [{ ...INPUT.findings[1]!, evidence: text }] };
      const err = await judge(input, { keys, apiKey: API_KEY, fetch }).then(() => null, (e: unknown) => e as Error);
      expect(err, text).toBeInstanceOf(Error);
      // The message says only that a key was found: never which, the text around it, or the aggregate.
      expect(err!.message).toBe('jev: the request holds an adopter key; nothing is sent');
      for (const k of keys) expect(err!.message.toLowerCase()).not.toContain(k);
      expect(seen).toHaveLength(0);
    }
  });

  it('a key inside a longer run of letters and digits is not a key, so a short key does not refuse every word', () => {
    for (const text of [`x${KEY}`, `${KEY}9`, `ab-c7d9e`, `zab-c7d9`]) expect(holdsKey(text, text.includes('ab-') ? 'ab-c7d9' : KEY), text).toBe(false);
    expect(holdsKey('anything', '')).toBe(false);
  });

  it('throws without the keys to check against, so an unchecked request is never sent', () => {
    expect(() => buildRequest(INPUT, {} as { keys: Set<string> })).toThrow(/no adopter keys/);
  });
});

describe('a finding in the shape the schema stores (plan 0006 §2.1, #1857)', () => {
  it('every fixture finding is a row `validate` accepts', () => {
    for (const row of INPUT.findings) expect(validate(row)).toEqual({ ok: true });
  });

  it('splits rules and kanon_paths at their commas and de-duplicates them across findings', () => {
    const base = INPUT.findings[0]!;
    const findings = [
      { ...base, rules: 'K-SELF-8,K-LAYOUT-10', kanon_paths: 'actions/agent-run/action.yml,docs/init.md' },
      { ...base, rules: 'K-SELF-8', kanon_paths: 'actions/agent-run/action.yml' },
    ];
    for (const row of findings) expect(validate(row)).toEqual({ ok: true });
    const { state } = buildRequest({ ...INPUT, findings }, { keys: KEYS });
    expect(state.rules).toEqual(['K-LAYOUT-10', 'K-SELF-8']);
    expect(state.kanon_paths).toEqual(['actions/agent-run/action.yml', 'docs/init.md']);
  });

  it('a finding without either field adds nothing to them', () => {
    const bare = { ...INPUT.findings[0]! };
    delete bare.rules;
    delete bare.kanon_paths;
    expect(validate(bare)).toEqual({ ok: true });
    const { state } = buildRequest({ ...INPUT, findings: [bare] }, { keys: KEYS });
    expect(state.rules).toEqual([]);
    expect(state.kanon_paths).toEqual([]);
  });
});

describe('failing closed (§7.3): every case keeps the finding private', () => {
  it('a network error', async () => {
    const fetch = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof globalThis.fetch;
    expect(await judge(INPUT, { keys: KEYS, apiKey: API_KEY, fetch })).toMatchObject({ call: 'keep', reason: 'network_error' });
  });

  it('a timeout', async () => {
    // Answers only when the call's own signal aborts it, so only the timeout ends the call.
    const fetch = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(init.signal!.reason));
    })) as unknown as typeof globalThis.fetch;
    expect(await judge(INPUT, { keys: KEYS, apiKey: API_KEY, fetch, timeoutMs: 10 })).toMatchObject({ call: 'keep', reason: 'timeout' });
  }, 2_000);

  it('a 500, even with a promotable body', async () => {
    expect(await judged(RESPONSE, 500)).toMatchObject({ call: 'keep', reason: 'http_500' });
  });

  it('a malformed body', async () => {
    expect(await judged('{"answers": {"kind": ')).toMatchObject({ call: 'keep', reason: 'malformed_body' });
  });

  it('a body without answers, or without either answer', async () => {
    expect(await judged({ model: 'jev-1.13.0' })).toMatchObject({ call: 'keep', reason: 'no_answers' });
    expect(await judged(answering(null, {}))).toMatchObject({ call: 'keep', reason: 'no_choice' });
    expect(await judged(answering({}, null))).toMatchObject({ call: 'keep', reason: 'no_noul' });
    expect(await judged(answering({}, { noul: 'yes' }))).toMatchObject({ call: 'keep', reason: 'no_noul' });
    expect(await judged(answering({ confidence: 'high' }, {}))).toMatchObject({ call: 'keep', reason: 'no_choice' });
  });

  it('Choice unclear, or any kind but a Kanon bug', async () => {
    expect(await judged(answering({ choice: 'unclear' }, {}))).toMatchObject({ call: 'keep', reason: 'choice_unclear' });
    expect(await judged(answering({ choice: 'platform' }, {}))).toMatchObject({ call: 'keep', reason: 'choice_platform' });
    expect(await judged(answering({ choice: 'something_else' }, {}))).toMatchObject({ call: 'keep', reason: 'choice_unknown' });
  });

  it('the Noul not affirmed, however confident', async () => {
    expect(await judged(answering({}, { noul: 0.04 }))).toMatchObject({ call: 'keep', reason: 'noul_not_affirmed', noul_confidence: 0.96 });
  });

  it('a confidence of 0.89 on either answer', async () => {
    expect(await judged(answering({ confidence: 0.89 }, {}))).toMatchObject({ call: 'keep', reason: 'low_choice_confidence' });
    expect(await judged(answering({}, { noul: 0.89 }))).toMatchObject({ call: 'keep', reason: 'low_noul_confidence' });
  });

  it('no confidence on the Choice', async () => {
    const kind = { ...((RESPONSE.answers as J).kind as J) };
    delete kind.confidence;
    const body = { ...RESPONSE, answers: { ...(RESPONSE.answers as J), kind } };
    expect(await judged(body)).toMatchObject({ call: 'keep', reason: 'no_confidence', choice_confidence: null });
  });

  it('no provider key: nothing is called', async () => {
    const { fetch, seen } = replying(RESPONSE);
    expect(await judge(INPUT, { keys: KEYS, fetch })).toMatchObject({ call: 'keep', reason: 'no_provider_key' });
    expect(seen).toHaveLength(0);
  });

  it('promotes at exactly the threshold on both answers', () => {
    expect(decide({ ok: true, choice: 'kanon_bug', choice_confidence: 0.9, noul: 0.9 }).call).toBe('promote');
  });

  it('call never throws, and parseResponse reads text', async () => {
    const { fetch } = replying('not json');
    await expect(call(buildRequest(INPUT, { keys: KEYS }), { apiKey: API_KEY, fetch })).resolves.toEqual({ ok: false, reason: 'malformed_body' });
  });
});

describe('which keeps Jev answered (§7.3, Owner decision A, #616)', () => {
  it('every call Jev did not answer has a reason in UNANSWERED, so the job writes no ledger line for it', async () => {
    const throwing = (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof globalThis.fetch;
    const reasons = [
      (await judge(INPUT, { keys: KEYS, fetch: throwing })).reason,
      (await judge(INPUT, { keys: KEYS, apiKey: API_KEY, fetch: throwing })).reason,
      (await judged(RESPONSE, 500)).reason,
      (await judged(RESPONSE, 429)).reason,
      (await judged('{"answers": {"kind": ')).reason,
      (await judged({ model: 'jev-1.13.0' })).reason,
      (await judged(answering(null, {}))).reason,
      (await judged(answering({}, null))).reason,
    ];
    expect(reasons).toEqual(['no_provider_key', 'network_error', 'http_500', 'http_429', 'malformed_body', 'no_answers', 'no_choice', 'no_noul']);
    for (const r of reasons) expect(unanswered(r), r).toBe(true);
    expect(unanswered('timeout')).toBe(true);
    expect([...UNANSWERED].sort()).toEqual(['malformed_body', 'network_error', 'no_answers', 'no_choice', 'no_noul', 'no_provider_key', 'timeout']);
  });

  it('every keep Jev answered is Jev\'s own call, and so is a promote', async () => {
    const kept = [
      answering({ choice: 'unclear' }, {}), answering({ choice: 'something_else' }, {}), answering({}, { noul: 0.04 }),
      answering({ confidence: 0.89 }, {}), answering({}, { noul: 0.89 }),
    ];
    for (const body of kept) {
      const d = await judged(body);
      expect(d.call).toBe('keep');
      expect(unanswered(d.reason), d.reason).toBe(false);
    }
    expect(unanswered((await judged(RESPONSE)).reason)).toBe(false);
    expect(unanswered('http_')).toBe(false);
  });

  it('the module\'s header does not say every keep reaches the ledger', () => {
    const header = readFileSync('scripts/telemetry/jev.mjs', 'utf8').split('\nexport const ENDPOINT')[0]!;
    expect(header).not.toMatch(/reason for the job's ledger/);
    expect(header).toMatch(/`UNANSWERED`[\s\S]*no[\s/]+ledger line/);
  });
});

describe('the provider key goes only to ENDPOINT (#597)', () => {
  it('call takes no endpoint: one passed anyway is ignored', async () => {
    const { fetch, seen } = replying(RESPONSE);
    const options = { apiKey: API_KEY, fetch, endpoint: 'https://elsewhere.invalid/' } as Parameters<typeof call>[1];
    await call(buildRequest(INPUT, { keys: KEYS }), options);
    expect(seen.map((x) => x.url)).toEqual([ENDPOINT]);
  });
});

describe('K-SELF-8', () => {
  it('imports nothing but node: built-ins and Kanon\'s own files', () => {
    const src = readFileSync('scripts/telemetry/jev.mjs', 'utf8');
    const specs = [...src.matchAll(/^import [^;]*? from ['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
    expect(specs.filter((s) => !/^(node:|\.\.?\/)/.test(s))).toEqual([]);
  });
});
