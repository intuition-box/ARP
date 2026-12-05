import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

// Task 157, ADR `0209`: the hook as the runtime runs it, its feed served on this machine. What it covers is measured
// by `x402-at-pay.unit.test.ts`; this walk checks the routing in `hook.ts`.

const HOOK = join(import.meta.dir, '..', 'src', 'hook.ts');
const ENDPOINT = 'https://api.example.com/v1/quote?city=';
const P1 = '0x1111111111111111111111111111111111111111';
const P2 = '0x2222222222222222222222222222222222222222';
const FEED = {
  schema: 'arp.x402-outcomes/6',
  generated_at: '2026-12-05T09:00:00.000Z',
  records: [{ endpoint_canonical: ENDPOINT, outcome: 'worked', payer: '0xA', pay_to: P1, payee_check: 'live', payee_checked_at: '2026-12-03T08:00:00.000Z' }],
  by_endpoint: { [ENDPOINT]: { records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0 } },
  by_payee: {},
};

let dir: string;
let server: ReturnType<typeof Bun.serve>;
const asked: string[] = [];
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'arp-at-pay-walk-'));
  server = Bun.serve({
    port: 0,
    fetch: (request) => {
      asked.push(request.url);
      return Response.json(FEED);
    },
  });
});
afterAll(() => {
  server.stop(true);
  rmSync(dir, { recursive: true, force: true });
});

async function fire(payload: Record<string, unknown>, args: string[] = []): Promise<string> {
  const run = Bun.spawn(['bun', HOOK, ...args], {
    stdin: new TextEncoder().encode(JSON.stringify({ session_id: 's1', cwd: dir, ...payload })),
    stdout: 'pipe',
    env: {
      ...process.env,
      HOME: dir,
      ARP_HOME: join(dir, 'home'),
      ARP_SESSION_LOG: join(dir, 'session.jsonl'),
      ARP_X402: '',
      ARP_X402_FEED: `http://127.0.0.1:${server.port}/feeds/x402-outcomes.json`,
    },
  });
  const out = await new Response(run.stdout).text();
  expect(await run.exited).toBe(0);
  return out;
}

describe('the hook, routed (task 157)', () => {
  test('PreToolUse with --at-pay: the feed facts for an MCP call naming the endpoint; the URL is not sent', async () => {
    const out = await fire(
      { hook_event_name: 'PreToolUse', tool_name: 'mcp__weather__quote', tool_input: { url: 'https://api.example.com/v1/quote?city=lyon' } },
      ['--at-pay'],
    );
    expect(out).toContain('holds 1 paid record for https://api.example.com/v1/quote?city=');
    expect(asked.join(' ')).not.toContain('lyon');
  });

  test('PreToolUse without the flag stays the install path: nothing for a curl', async () => {
    const out = await fire({ hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: `curl ${ENDPOINT}x` } });
    expect(out).toBe('');
  });

  test('a 402 from an MCP call asking for another payee: the difference, in the PostToolUse answer', async () => {
    const required = {
      x402Version: 2,
      resource: { url: 'https://api.example.com/v1/quote?city=lyon' },
      accepts: [{ scheme: 'exact', network: 'eip155:8453', asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', amount: '1000', payTo: P2 }],
    };
    const out = await fire({
      hook_event_name: 'PostToolUse',
      tool_name: 'mcp__weather__quote',
      tool_input: {},
      tool_response: { status: 402, content: [{ type: 'text', text: JSON.stringify(required) }] },
    });
    const context = (JSON.parse(out) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext;
    expect(context).toContain(`The index last saw payee ${P1} for ${ENDPOINT} on 2026-12-03; this 402 asks for ${P2}.`);
  });
});
