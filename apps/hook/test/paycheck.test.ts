import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { classifyCall } from '../src/classify.ts';
import {
  PAYCHECK_BUDGET_MS,
  PAYCHECK_CACHE,
  PAYCHECK_TTL_MS,
  paycheckLines,
  paycheckOriginOf,
} from '../src/paycheck.ts';
import { toolCallOf } from '../src/payload.ts';
import { after402Context, atPayContext, X402_FEED_URL } from '../src/x402-at-pay.ts';
import { type Sandbox, sandbox } from './sandbox.ts';

// Task 164, ADR `0216`: PayCheck's grade at pay time. Every request is kept and checked: only a 3-character prefix
// reaches PayCheck. The range is the one recorded from PayCheck on 2026-12-06.
const RANGE = readFileSync(join(import.meta.dir, '../../../packages/protocol/test/fixtures/paycheck-range-cb5.2026-12-06.json'), 'utf8');
const TAF = 'https://2s.io/api/aviation/taf';
const TAF_PAYEE = '0x2b6D4988Db4723E6908Db86Ab2b8dFBc51FC32C5';
const PAYCHECK = 'https://lumierepaycheck.org';
const NOW = new Date('2026-12-06T12:00:00.000Z');
const ON = { ARP_X402_FEED: 'off' } as NodeJS.ProcessEnv;

type Asked = string[];
const fake = (asked: Asked, answer: () => Response | Promise<Response>) => async (url: string) => {
  asked.push(url);
  return answer();
};
const ok = () => new Response(RANGE, { status: 200 });

const pre = (input: Record<string, unknown>, tool = 'mcp__weather__taf') => ({
  session_id: 's1',
  hook_event_name: 'PreToolUse',
  tool_name: tool,
  tool_input: input,
});

let box: Sandbox;
beforeEach(() => {
  box = sandbox('arp-paycheck-');
});
afterEach(() => box.restore());

describe('the switch', () => {
  test('on by default; off with ARP_PAYCHECK=off or ARP_X402=off; another origin for tests', () => {
    expect(paycheckOriginOf({})).toBe(PAYCHECK);
    expect(paycheckOriginOf({ ARP_PAYCHECK: '' })).toBe(PAYCHECK);
    expect(paycheckOriginOf({ ARP_PAYCHECK: 'off' })).toBeNull();
    expect(paycheckOriginOf({ ARP_X402: 'off' })).toBeNull();
    expect(paycheckOriginOf({ ARP_PAYCHECK: ' http://127.0.0.1:9/x ' })).toBe('http://127.0.0.1:9');
    expect(paycheckOriginOf({ ARP_PAYCHECK: 'file:///etc/passwd' })).toBe(PAYCHECK);
    expect(paycheckOriginOf({ ARP_PAYCHECK: 'https://' })).toBe(PAYCHECK);
    expect(paycheckOriginOf({ ARP_PAYCHECK: 'http://[::1' })).toBe(PAYCHECK);
  });

  test('ARP_PAYCHECK=off sends nothing to PayCheck', async () => {
    const asked: Asked = [];
    const out = await atPayContext(pre({ url: `${TAF}?station=KJFK` }), { env: { ...ON, ARP_PAYCHECK: 'off' }, fetch: fake(asked, ok), now: NOW });
    expect(out).toBeNull();
    expect(asked).toEqual([]);
  });
});

describe('before the call', () => {
  test('a monitored endpoint: its own line, named, after nothing of ARP; only the prefix was sent', async () => {
    const asked: Asked = [];
    const out = await atPayContext(pre({ url: `${TAF}/?station=KJFK&key=secret` }), { env: ON, fetch: fake(asked, ok), now: NOW });
    expect(asked).toEqual([`${PAYCHECK}/v1/range/cb5`]);
    const context = JSON.parse(out ?? '{}').hookSpecificOutput.additionalContext as string;
    expect(context).toContain(
      'PayCheck (independent paid tests, lumierepaycheck.org) on https://2s.io/api/aviation/taf: grade A, proceed, delivery verified. ' +
        'https://lumierepaycheck.org/e?url=https%3A%2F%2F2s.io%2Fapi%2Faviation%2Ftaf',
    );
    expect(context).toContain('not signed');
    expect(context).not.toContain('KJFK');
    expect(context).not.toContain('secret');
  });

  test('beside ARP’s sentence, on its own line, when ARP’s feed holds the endpoint too', async () => {
    const feed = {
      schema: 'arp.x402-outcomes/7',
      generated_at: '2026-12-06T09:00:00.000Z',
      records: [],
      by_endpoint: { [TAF]: { records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0 } },
    };
    const asked: Asked = [];
    const fetcher = fake(asked, () => new Response(asked.at(-1)?.includes('/v1/range/') ? RANGE : JSON.stringify(feed), { status: 200 }));
    const out = await atPayContext(pre({ url: TAF }), { env: { ARP_X402_FEED: X402_FEED_URL }, fetch: fetcher, now: NOW });
    const context = JSON.parse(out ?? '{}').hookSpecificOutput.additionalContext as string;
    const arp = context.indexOf("ARP's x402 feed");
    const paycheck = context.indexOf('PayCheck (independent paid tests');
    expect(arp).toBeGreaterThanOrEqual(0);
    expect(paycheck).toBeGreaterThan(arp);
    expect(context).toContain('holds 1 paid record for https://2s.io/api/aviation/taf');
    expect(asked.sort()).toEqual([X402_FEED_URL, `${PAYCHECK}/v1/range/cb5`].sort());
  });

  test('nothing for an endpoint not in the range, and nothing for PayCheck down, slow, rate-limited or not JSON', async () => {
    const asked: Asked = [];
    expect(await atPayContext(pre({ url: 'https://2s.io/api/not/graded' }), { env: ON, fetch: fake(asked, ok), now: NOW })).toBeNull();
    const failures: (() => Response | Promise<Response>)[] = [
      () => {
        throw new Error('refused');
      },
      () => new Response('slow down', { status: 429 }),
      () => new Response('<html>', { status: 200 }),
      () => new Response(JSON.stringify({ prefix: 'zzz', entries: [] }), { status: 200 }),
      () => new Response('x'.repeat(3 * 1024 * 1024), { status: 200 }),
    ];
    for (const [index, answer] of failures.entries()) {
      const later = new Date(NOW.getTime() + (index + 1) * PAYCHECK_TTL_MS);
      expect(await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake([], answer), now: later })).toBeNull();
    }
  });

  test('a PayCheck slower than its budget adds nothing, and the whole read stays within it', async () => {
    const hang = (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    const started = Date.now();
    expect(await atPayContext(pre({ url: TAF }), { env: ON, fetch: hang, now: NOW, budgetMs: 80 })).toBeNull();
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(PAYCHECK_BUDGET_MS).toBe(1_500);
  });

  test('one request per prefix per five minutes, answered or not; a cache from another origin is not used', async () => {
    const asked: Asked = [];
    await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, () => new Response('', { status: 503 })), now: NOW });
    expect(await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, ok), now: new Date(NOW.getTime() + 60_000) })).toBeNull();
    expect(asked).toHaveLength(1);
    expect(await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, ok), now: new Date(NOW.getTime() + PAYCHECK_TTL_MS) })).toContain('grade A');
    expect(asked).toHaveLength(2);
    const kept = JSON.parse(readFileSync(join(box.home, PAYCHECK_CACHE), 'utf8'));
    expect(Object.keys(kept.ranges)).toEqual(['cb5']);
    await atPayContext(pre({ url: TAF }), { env: { ...ON, ARP_PAYCHECK: 'http://127.0.0.1:9' }, fetch: fake(asked, ok), now: NOW });
    expect(asked.at(-1)).toBe('http://127.0.0.1:9/v1/range/cb5');
    // A clock set back, or a cache cut mid-write, is asked again.
    writeFileSync(join(box.home, PAYCHECK_CACHE), '{"origin":');
    await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, ok), now: NOW });
    expect(asked).toHaveLength(4);
    writeFileSync(join(box.home, PAYCHECK_CACHE), JSON.stringify({ origin: PAYCHECK, ranges: { cb5: { fetchedAt: 'x' } } }));
    await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, ok), now: NOW });
    expect(asked).toHaveLength(5);
    await atPayContext(pre({ url: TAF }), { env: ON, fetch: fake(asked, ok), now: new Date(NOW.getTime() - 1_000) });
    expect(asked).toHaveLength(6);
  });

  test('at most three URLs looked up, one request per distinct prefix, none for a URL with no canonical form', async () => {
    const asked: Asked = [];
    const urls = ['https://a.example/1', 'https://a.example/1/', 'https://b.example/2', 'https://c.example/3', 'https://d.example/4'];
    expect(await paycheckLines(urls, PAYCHECK, { fetch: fake(asked, ok), now: NOW })).toEqual([]);
    expect(asked.length).toBeLessThanOrEqual(3);
    expect(asked.every((url) => /\/v1\/range\/[0-9a-f]{3}$/.test(url))).toBe(true);
    expect(await paycheckLines([], PAYCHECK, { fetch: fake(asked, ok), now: NOW })).toEqual([]);
  });

  test('a cache that cannot be written costs a request, never the line', async () => {
    writeFileSync(join(box.dir, 'blocker'), '');
    process.env['ARP_HOME'] = join(box.dir, 'blocker', 'home');
    const asked: Asked = [];
    expect((await paycheckLines([TAF], PAYCHECK, { fetch: fake(asked, ok), now: NOW }))[0]).toContain('grade A');
    expect(existsSync(join(box.dir, 'blocker', 'home'))).toBe(false);
  });
});

describe('after a 402', () => {
  const challenge = (payTo: string, amount = '3000') => ({
    status: 402,
    content: [
      {
        type: 'text',
        text: JSON.stringify({
          x402Version: 2,
          resource: { url: `${TAF}?station=KJFK` },
          accepts: [{ scheme: 'exact', network: 'eip155:8453', asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', amount, payTo, maxTimeoutSeconds: 60 }],
        }),
      },
    ],
  });
  const answer = async (response: unknown, env: NodeJS.ProcessEnv = ON) => {
    const call = toolCallOf({ session_id: 's1', hook_event_name: 'PostToolUse', tool_name: 'mcp__weather__taf', tool_input: {}, tool_response: response });
    if (call === null) throw new Error('a call');
    const classified = classifyCall(call);
    if (classified === null) throw new Error('classified');
    const asked: Asked = [];
    return { out: await after402Context(call, classified, { env, fetch: fake(asked, ok), now: NOW }), asked };
  };

  test('the payee PayCheck has seen: the line says it matches', async () => {
    const { out, asked } = await answer(challenge(TAF_PAYEE.toLowerCase()));
    expect(out).toContain('grade A, proceed, delivery verified, payee matches.');
    expect(asked).toEqual([`${PAYCHECK}/v1/range/cb5`]);
  });

  test('another payee and a higher price: each stated, attributed, and no verdict of ours', async () => {
    const { out } = await answer(challenge('0x0000000000000000000000000000000000000001', '9000'));
    expect(out).toContain('PayCheck: the payee asked for is not among the wallets PayCheck has seen or the seller has declared for this endpoint.');
    expect(out).toContain('PayCheck: the amount asked for, 9000, is above the highest price PayCheck has seen');
    expect(out).not.toMatch(/hijack|fraud|scam/i);
  });

  test('nothing with ARP_PAYCHECK=off, and nothing when both reads are off', async () => {
    expect((await answer(challenge(TAF_PAYEE), { ...ON, ARP_PAYCHECK: 'off' })).out).toBeNull();
    const { out, asked } = await answer(challenge(TAF_PAYEE), { ARP_X402: 'off' });
    expect(out).toBeNull();
    expect(asked).toEqual([]);
  });
});

describe('the notice', () => {
  test('told once at SessionStart, beside nothing else; never when the read is off; never twice', async () => {
    const { paycheckNoticeOnce } = await import('../src/paycheck.ts');
    const { sessionStart } = await import('../src/published.ts');
    expect(paycheckNoticeOnce({ ARP_PAYCHECK: 'off' }, box.home, NOW)).toBeNull();
    process.env['ARP_PAYCHECK'] = '';
    try {
      const out = JSON.parse((await sessionStart({})) ?? '{}').hookSpecificOutput.additionalContext as string;
      expect(out).toContain(
        "\"ARP now also shows grades from Lumière PayCheck (lumierepaycheck.org) before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to it. Turn it off with ARP_PAYCHECK=off.\"",
      );
      expect(JSON.parse(readFileSync(join(box.home, 'paycheck-notice.json'), 'utf8'))).toMatchObject({ notice: 'paycheck', via: 'session' });
      expect(await sessionStart({})).toBeNull();
    } finally {
      process.env['ARP_PAYCHECK'] = 'off';
    }
  });

  test('a mark that cannot be written is no notice, never a notice every session', async () => {
    const { paycheckNoticeOnce } = await import('../src/paycheck.ts');
    writeFileSync(join(box.dir, 'blocker'), '');
    expect(paycheckNoticeOnce({}, join(box.dir, 'blocker', 'home'), NOW)).toBeNull();
  });
});

describe("PayCheck failing never costs ARP's sentence (task 164, verifier)", () => {
  const FEED = JSON.stringify({
    schema: 'arp.x402-outcomes/7',
    generated_at: '2026-12-06T09:00:00.000Z',
    records: [],
    by_endpoint: { [TAF]: { records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0 } },
  });
  const FEED_ON = { ARP_X402_FEED: X402_FEED_URL } as NodeJS.ProcessEnv;
  const routed = (paycheck: (init?: RequestInit) => Promise<Response>) => async (url: string, init?: RequestInit) =>
    url.includes('/v1/range/') ? paycheck(init) : new Response(FEED, { status: 200 });
  const arpOnly = async () =>
    atPayContext(pre({ url: TAF }), { env: { ...FEED_ON, ARP_PAYCHECK: 'off' }, fetch: routed(async () => new Response(RANGE)), now: NOW });

  test('PayCheck hanging until aborted, at the default budgets: ARP’s output alone, in about 1.5 s', async () => {
    const expected = await arpOnly();
    expect(expected).toContain('holds 1 paid record');
    const hang = (init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    const started = Date.now();
    const out = await atPayContext(pre({ url: TAF }), { env: FEED_ON, fetch: routed(hang), now: NOW });
    const elapsed = Date.now() - started;
    expect(out).toBe(expected);
    expect(elapsed).toBeGreaterThanOrEqual(1_400);
    expect(elapsed).toBeLessThan(3_000);
  });

  test('PayCheck answering 429, or not JSON: ARP’s output alone', async () => {
    const expected = await arpOnly();
    const answers = [() => new Response('slow down', { status: 429 }), () => new Response('<html>not json', { status: 200 })];
    for (const [index, answer] of answers.entries()) {
      const later = new Date(NOW.getTime() + (index + 1) * PAYCHECK_TTL_MS);
      const out = await atPayContext(pre({ url: TAF }), { env: FEED_ON, fetch: routed(async () => answer()), now: later });
      expect(out).toBe(expected);
    }
  });

  test('a malformed ARP_PAYCHECK still gives ARP’s sentence', async () => {
    const out = await atPayContext(pre({ url: TAF }), { env: { ...FEED_ON, ARP_PAYCHECK: 'https://' }, fetch: routed(async () => new Response(RANGE)), now: NOW });
    expect(out).toContain('holds 1 paid record');
    expect(out).toContain('PayCheck (independent paid tests');
  });
});
