import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { classifyCall } from '../src/classify.ts';
import { type ToolCall, toolCallOf } from '../src/payload.ts';
import {
  after402Context,
  atPayContext,
  FEED_TTL_MS,
  feedUrlOf,
  readX402Feed,
  X402_FEED_CACHE,
  X402_FEED_URL,
  X402_MAINNET_FEED_URL,
} from '../src/x402-at-pay.ts';
import { type Sandbox, sandbox } from './sandbox.ts';

// Task 157, ADR `0209`: ARP's x402 feed, read at pay time. In process, so what it covers is measured; the feed is a
// fake fetch, and every URL it was asked for is kept and checked: the paid URL never reaches it.

const ENDPOINT = 'https://api.example.com/v1/quote?city=';
const P1 = '0x1111111111111111111111111111111111111111';
const P2 = '0x2222222222222222222222222222222222222222';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const NOW = new Date('2026-12-05T12:00:00.000Z');

const FEED = {
  schema: 'arp.x402-outcomes/5',
  generated_at: '2026-12-05T09:00:00.000Z',
  records: [
    { endpoint_canonical: ENDPOINT, outcome: 'worked', payer: '0xA', pay_to: P1, payee_check: 'live', payee_checked_at: '2026-12-03T08:00:00.000Z' },
    { endpoint_canonical: ENDPOINT, outcome: 'failed', reason: 'no-delivery', payer: '0xB', pay_to: P1, payee_check: 'probe', payee_checked_at: '2026-12-01T08:00:00.000Z' },
  ],
  by_endpoint: { [ENDPOINT]: { records: 2, worked: 1, failed: 1, no_delivery: 1, buyer_side: 0, payers: 2, unchecked: 0 } },
};

type Asked = { url: string; headers: Record<string, string> };

function fakeFeed(asked: Asked[], answer: () => Response | Promise<Response>) {
  return async (url: string, init?: RequestInit) => {
    asked.push({ url, headers: { ...(init?.headers as Record<string, string>) } }); // our own call passes a plain object
    return answer();
  };
}

const ok = (body: unknown = FEED, headers: Record<string, string> = { etag: '"v1"', 'last-modified': 'Fri, 05 Dec 2026 09:00:00 GMT' }) =>
  new Response(JSON.stringify(body), { status: 200, headers });

const ON = { ARP_X402_FEED: X402_FEED_URL, ARP_PAYCHECK: 'off' } as NodeJS.ProcessEnv;

const pre = (input: Record<string, unknown>, tool = 'mcp__weather__quote') => ({
  session_id: 's1',
  hook_event_name: 'PreToolUse',
  tool_name: tool,
  tool_input: input,
});

let box: Sandbox;
beforeEach(() => {
  box = sandbox('arp-at-pay-');
});
afterEach(() => box.restore());

const cache = () => join(box.home, X402_FEED_CACHE);

describe('before the call', () => {
  test('an MCP argument naming a paid endpoint gets the feed facts; its value never leaves the machine', async () => {
    const asked: Asked[] = [];
    const out = await atPayContext(pre({ url: 'https://api.example.com/v1/quote?city=paris#s3cret' }), {
      env: ON,
      fetch: fakeFeed(asked, () => ok()),
      now: NOW,
    });
    expect(asked.map((one) => one.url)).toEqual([X402_FEED_URL]);
    expect(JSON.stringify(asked)).not.toContain('paris');
    const parsed = JSON.parse(out ?? '{}') as { hookSpecificOutput: { hookEventName: string; additionalContext: string } };
    expect(parsed.hookSpecificOutput.hookEventName).toBe('PreToolUse');
    expect(parsed).not.toHaveProperty('systemMessage');
    expect(out).not.toContain('permissionDecision');
    const context = parsed.hookSpecificOutput.additionalContext;
    expect(context).toContain('holds 2 paid records for https://api.example.com/v1/quote?city=: 1 worked, 1 failed, 1 no-delivery, 0 buyer-side, 2 distinct paying addresses.');
    expect(context).toContain(`The index last checked its payee as ${P1} on 2026-12-03 (a live read of its 402).`);
    expect(context).toContain(`https://arp.intuition.box/x402?u=${encodeURIComponent(ENDPOINT)}`);
    expect(context).toContain('not a verdict');
    expect(context).not.toContain('paris');
  });

  test('a shell command naming the endpoint, through the hook\'s default feed URL', async () => {
    const asked: Asked[] = [];
    const out = await atPayContext(pre({ command: "curl -s 'http://www.api.example.com/v1/quote?city=rome'" }, 'Bash'), {
      env: { ARP_PAYCHECK: 'off' },
      fetch: fakeFeed(asked, () => ok()),
      now: NOW,
    });
    // Mainnet's feed by default since task 212 (ADR `0243`): testnet's copy grows no longer.
    expect(asked[0]?.url).toBe(X402_MAINNET_FEED_URL);
    expect(out).toContain('holds 2 paid records');
  });

  test('no URL, another tool, or an endpoint the feed does not hold: nothing, and no read without a URL', async () => {
    const asked: Asked[] = [];
    const fetcher = fakeFeed(asked, () => ok());
    expect(await atPayContext(pre({ query: 'weather in paris' }), { env: ON, fetch: fetcher })).toBeNull();
    expect(await atPayContext(pre({ file_path: 'https://api.example.com/v1/quote' }, 'Read'), { env: ON, fetch: fetcher })).toBeNull();
    expect(await atPayContext(pre({}, 'Bash'), { env: ON, fetch: fetcher })).toBeNull();
    expect(asked).toHaveLength(0);
    expect(await atPayContext(pre({ url: 'https://api.example.com/v2/other' }), { env: ON, fetch: fetcher, now: NOW })).toBeNull();
    expect(await atPayContext({ hook_event_name: 'PreToolUse' }, { env: ON, fetch: fetcher })).toBeNull();
  });

  test('ARP_X402=off and ARP_X402_FEED=off send and add nothing', async () => {
    const asked: Asked[] = [];
    const fetcher = fakeFeed(asked, () => ok());
    const call = pre({ url: ENDPOINT });
    expect(await atPayContext(call, { env: { ...ON, ARP_X402: 'off' }, fetch: fetcher })).toBeNull();
    expect(await atPayContext(call, { env: { ARP_X402_FEED: 'off', ARP_PAYCHECK: 'off' }, fetch: fetcher })).toBeNull();
    expect(asked).toHaveLength(0);
    expect(feedUrlOf({ ARP_X402_FEED: 'file:///etc/passwd' })).toBeNull();
    expect(feedUrlOf({ ARP_X402_FEED: ' https://staging.example/feeds/x.json ' })).toBe('https://staging.example/feeds/x.json');
  });

  test("reads the feed of the chain ARP_TARGET names, mainnet's by default (ADR 0237, 0241)", () => {
    expect(feedUrlOf({})).toBe(X402_MAINNET_FEED_URL);
    expect(feedUrlOf({ ARP_TARGET: 'mainnet' })).toBe(X402_MAINNET_FEED_URL);
    expect(feedUrlOf({ ARP_TARGET: 'testnet' })).toBe(X402_FEED_URL);
    expect(feedUrlOf({ ARP_TARGET: 'base' })).toBeNull();
  });

  test('a failed, refused, slow or malformed feed adds nothing', async () => {
    const call = pre({ url: ENDPOINT });
    const asked: Asked[] = [];
    const cases: (() => Response | Promise<Response>)[] = [
      () => {
        throw new Error('ECONNREFUSED');
      },
      () => new Response('down', { status: 503 }),
      () => new Response('not json', { status: 200 }),
      () => ok({ ...FEED, schema: 'arp.x402-outcomes/4' }),
      () => ok('x'.repeat(9 * 1024 * 1024)),
    ];
    for (const answer of cases) {
      expect(await atPayContext(call, { env: ON, fetch: fakeFeed(asked, answer), now: NOW })).toBeNull();
    }
    expect(existsSync(cache())).toBe(false);
    const started = Date.now();
    const slow = fakeFeed(asked, () => new Promise<Response>((resolve) => setTimeout(() => resolve(ok()), 400)));
    expect(await atPayContext(call, { env: ON, fetch: slow, now: NOW, budgetMs: 50 })).toBeNull();
    expect(Date.now() - started).toBeLessThan(350);
  });
});

describe('the cache', () => {
  test('a feed younger than ten minutes is used with no request; older, it is asked again with its validators', async () => {
    const asked: Asked[] = [];
    const call = pre({ url: ENDPOINT });
    await atPayContext(call, { env: ON, fetch: fakeFeed(asked, () => ok()), now: NOW });
    expect(asked).toHaveLength(1);
    const kept = JSON.parse(readFileSync(cache(), 'utf8')) as { etag: string; lastModified: string; fetchedAt: number };
    expect(kept.etag).toBe('"v1"');
    expect(kept.fetchedAt).toBe(NOW.getTime());

    const soon = new Date(NOW.getTime() + FEED_TTL_MS - 1);
    expect(await atPayContext(call, { env: ON, fetch: fakeFeed(asked, () => ok()), now: soon })).toContain('holds 2 paid records');
    expect(asked).toHaveLength(1);

    const later = new Date(NOW.getTime() + FEED_TTL_MS);
    const out = await atPayContext(call, { env: ON, fetch: fakeFeed(asked, () => new Response(null, { status: 304 })), now: later });
    expect(out).toContain('holds 2 paid records');
    expect(asked[1]?.headers).toMatchObject({ 'if-none-match': '"v1"', 'if-modified-since': 'Fri, 05 Dec 2026 09:00:00 GMT' });
    expect((JSON.parse(readFileSync(cache(), 'utf8')) as { fetchedAt: number }).fetchedAt).toBe(later.getTime());
  });

  test('a changed feed replaces the cache; a 304 with no cache, a cache for another URL or a broken one is not used', async () => {
    const asked: Asked[] = [];
    mkdirSync(box.home, { recursive: true });
    writeFileSync(cache(), '{"url":');
    expect(await readX402Feed(X402_FEED_URL, { fetch: fakeFeed(asked, () => new Response(null, { status: 304 })), now: NOW })).toBeNull();
    writeFileSync(cache(), JSON.stringify({ url: 'https://other/feed.json', fetchedAt: NOW.getTime(), body: JSON.stringify(FEED) }));
    const fresh = await readX402Feed(X402_FEED_URL, { fetch: fakeFeed(asked, () => ok({ ...FEED, generated_at: 'new' }, {})), now: NOW });
    expect(fresh?.generatedAt).toBe('new');
    expect(asked[1]?.headers).not.toHaveProperty('if-none-match');
    const kept = JSON.parse(readFileSync(cache(), 'utf8')) as { url: string; etag: string | null };
    expect(kept).toMatchObject({ url: X402_FEED_URL, etag: null });
    // A clock set back is not a fresh cache.
    const back = await readX402Feed(X402_FEED_URL, { fetch: fakeFeed(asked, () => ok()), now: new Date(NOW.getTime() - 1000) });
    expect(back?.generatedAt).toBe(FEED.generated_at);
    expect(asked).toHaveLength(3);
  });
});

describe('after a 402', () => {
  const required = (payTo: string, resource = 'https://api.example.com/v1/quote?city=oslo') => ({
    x402Version: 2,
    resource: { url: resource },
    accepts: [{ scheme: 'exact', network: 'eip155:8453', asset: USDC, amount: '1000', payTo, maxTimeoutSeconds: 60 }],
  });
  const challenge = (body: unknown) => ({ status: 402, content: [{ type: 'text', text: JSON.stringify(body) }] });
  const callOf = (response: unknown, tool = 'mcp__weather__quote'): ToolCall => {
    const call = toolCallOf({ session_id: 's1', hook_event_name: 'PostToolUse', tool_name: tool, tool_input: {}, tool_response: response });
    if (call === null) throw new Error('a call');
    return call;
  };
  const answer = async (call: ToolCall, env: NodeJS.ProcessEnv = ON) => {
    const classified = classifyCall(call);
    if (classified === null) throw new Error('classified');
    const asked: Asked[] = [];
    const out = await after402Context(call, classified, { env, fetch: fakeFeed(asked, () => ok()), now: NOW });
    return { out, asked };
  };

  test('a 402 asking for another payee than the one the index last checked: the difference, stated, and nothing more', async () => {
    const { out, asked } = await answer(callOf(challenge(required(P2))));
    expect(out).toContain(`The index last saw payee ${P1} for ${ENDPOINT} on 2026-12-03; this 402 asks for ${P2}.`);
    expect(out?.toLowerCase()).not.toContain('fraud');
    expect(out).toContain('after the 402');
    expect(JSON.stringify(asked)).not.toContain('oslo');
  });

  test('a 402 asking for the payee the index checked: facts about it, and no change', async () => {
    const { out } = await answer(callOf(challenge(required(P1))));
    expect(out).toContain(`holds 2 paid records to ${P1}, across 1 endpoint: 1 worked, 1 failed, 2 distinct paying addresses.`);
    expect(out).not.toContain('last saw payee');
  });

  test('nothing for a payee and an endpoint the feed does not hold, a paid call, a call with no offers, or with ARP_X402=off', async () => {
    expect((await answer(callOf(challenge(required('0x9', 'https://new.io/x'))))).out).toBeNull();
    const paid = callOf([{ type: 'text', text: `done ${JSON.stringify({ success: true, network: 'eip155:8453', transaction: `0x${'cd'.repeat(32)}` })}` }]);
    expect((await answer(paid)).out).toBeNull();
    expect((await answer(callOf({ status: 402, content: [{ type: 'text', text: 'Payment Required' }] }))).out).toBeNull();
    expect((await answer(callOf(challenge(required(P2))), { ...ON, ARP_X402: 'off' })).out).toBeNull();
    expect((await answer(callOf({ result: 'ok' }))).out).toBeNull();
  });
});
