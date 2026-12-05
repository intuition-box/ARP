import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { parseX402Answers, parseX402Calls } from '../../../packages/protocol/src/x402-local.ts';
import { classifyCall } from '../src/classify.ts';
import { toolCallOf } from '../src/payload.ts';
import { x402RowOf } from '../src/x402-call.ts';

/** Task 154, ADR `0206`: a paid x402 call is kept on this machine, its line proposed, and the model's word read on Stop. */

const HOOK = join(import.meta.dir, '..', 'src', 'hook.ts');
const TX = `0x${'ab'.repeat(32)}`;
const PAYER = '0x56BC52C2aaF8bc3a7e1E1F0E4a1f1E0e1d1cec42';
const PAY_TO = '0x1111111111111111111111111111111111111111';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const settled = { success: true, network: 'eip155:8453', transaction: TX, payer: PAYER };
const required = {
  x402Version: 2,
  resource: { url: 'https://api.example.com/x402/weather?city=paris' },
  accepts: [{ scheme: 'exact', network: 'eip155:8453', asset: USDC, amount: '1000', payTo: PAY_TO, maxTimeoutSeconds: 60 }],
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'arp-x402-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function fire(payload: Record<string, unknown>): string {
  const run = Bun.spawnSync(['bun', HOOK], {
    stdin: new TextEncoder().encode(JSON.stringify({ session_id: 's1', cwd: dir, ...payload })),
    env: { ...process.env, HOME: dir, ARP_HOME: join(dir, 'home'), ARP_SESSION_LOG: join(dir, 'session.jsonl'), ARP_SHARE_AUTO: '', ARP_X402: '' },
  });
  expect(run.exitCode).toBe(0);
  return run.stdout.toString();
}

const home = (file: string) => join(dir, 'home', file);
const calls = () => parseX402Calls(existsSync(home('x402-calls.jsonl')) ? readFileSync(home('x402-calls.jsonl'), 'utf8') : '');
const answers = () => parseX402Answers(existsSync(home('x402-answers.jsonl')) ? readFileSync(home('x402-answers.jsonl'), 'utf8') : '');
const contextOf = (out: string) =>
  (JSON.parse(out) as { hookSpecificOutput: { hookEventName: string; additionalContext: string } }).hookSpecificOutput;

const paidCall = (response: unknown, input: Record<string, unknown> = { city: 'paris' }) => ({
  hook_event_name: 'PostToolUse',
  tool_name: 'mcp__weather__get_weather',
  tool_input: input,
  tool_response: response,
  duration_ms: 2000,
});

describe('a paid MCP call (task 154)', () => {
  test('is kept with its endpoint redacted, its settlement and the terms of the 402 in the same result', () => {
    const response = [{ type: 'text', text: `${JSON.stringify(required)}\npaid: ${JSON.stringify(settled)}\n{"temp":12}` }];
    const out = fire(paidCall(response));
    const [row] = calls();
    expect(row?.outcome).toBe('paid_worked');
    expect(row?.endpoint).toBe('https://api.example.com/x402/weather?city=');
    expect(row?.settlement).toEqual({ network: 'eip155:8453', transaction: TX, payer: PAYER });
    expect(row?.terms).toMatchObject({ payTo: PAY_TO, asset: USDC, price: '1000', from: 'same-call' });
    expect(row?.tool).toBe('weather');
    // The response itself is never kept.
    expect(readFileSync(home('x402-calls.jsonl'), 'utf8')).not.toContain('temp');
    // Sharing undecided: the proposal carries the one sharing question, and the question is marked offered.
    const answer = contextOf(out);
    expect(answer.hookEventName).toBe('PostToolUse');
    expect(answer.additionalContext).toContain(`arp-x402: ${TX} worked`);
    expect(answer.additionalContext).toContain('paying wallet becomes public');
    expect(answer.additionalContext).toContain('arp-share: once');
    expect(JSON.parse(readFileSync(home('share-question.json'), 'utf8'))).toMatchObject({ skill: `x402:${TX}`, state: 'offered' });
  });

  test('takes the terms from the 402 of the call before it, and says sharing is on under "always"', () => {
    mkdirSync(join(dir, 'home'), { recursive: true });
    writeFileSync(home('sharing.json'), JSON.stringify({ failures: true, at: '2026-12-05T00:00:00.000Z', how: 'asked-always' }));
    const challenge = fire({
      hook_event_name: 'PostToolUseFailure',
      tool_name: 'mcp__weather__get_weather',
      tool_input: { url: 'https://api.example.com/x402/weather?city=paris' },
      error: `402 Payment Required ${JSON.stringify(required)}`,
    });
    expect(challenge).toBe('');
    const out = fire(paidCall({ content: [{ type: 'text', text: 'sunny' }], paymentResponse: settled }, { url: 'https://api.example.com/x402/weather?city=lyon' }));
    const rows = calls();
    expect(rows.map((row) => row.outcome)).toEqual(['payment_required', 'paid_worked']);
    expect(rows[1]?.terms).toMatchObject({ payTo: PAY_TO, from: 'earlier-402' });
    expect(contextOf(out).additionalContext).toContain('Sharing is on here ("always")');
  });

  test('says nothing is sent when sharing is off, and names the command that writes it by hand', () => {
    mkdirSync(join(dir, 'home'), { recursive: true });
    writeFileSync(home('sharing.json'), JSON.stringify({ failures: false, at: '2026-12-05T00:00:00.000Z', how: 'command' }));
    const out = fire(paidCall([{ type: 'text', text: `paid: ${JSON.stringify(settled)} ok` }]));
    expect(contextOf(out).additionalContext).toContain(`arp line --x402 ${TX}`);
    expect(calls()[0]?.terms).toBeNull();
    expect(calls()[0]?.termsMissing).toContain('no 402');
  });

  test('a call that failed after paying is proposed as a failure on PostToolUseFailure', () => {
    const out = fire({
      hook_event_name: 'PostToolUseFailure',
      tool_name: 'mcp__weather__get_weather',
      tool_input: {},
      error: `HTTP 500 after payment ${JSON.stringify(settled)}`,
    });
    expect(calls()[0]?.outcome).toBe('paid_no_delivery');
    const answer = contextOf(out);
    expect(answer.hookEventName).toBe('PostToolUseFailure');
    expect(answer.additionalContext).toContain(`arp-x402: ${TX} failed no-delivery`);
    expect(answer.additionalContext).not.toContain(`${TX} worked`);
  });

  test('ARP_X402=off keeps nothing', () => {
    const run = Bun.spawnSync(['bun', HOOK], {
      stdin: new TextEncoder().encode(JSON.stringify({ session_id: 's1', cwd: dir, ...paidCall([{ type: 'text', text: JSON.stringify(settled) + ' x' }]) })),
      env: { ...process.env, HOME: dir, ARP_HOME: join(dir, 'home'), ARP_SESSION_LOG: join(dir, 'session.jsonl'), ARP_X402: 'off' },
    });
    expect(run.stdout.toString()).toBe('');
    expect(calls()).toEqual([]);
  });
});

describe('a paid shell command (task 154)', () => {
  test('is kept with the one URL of its command, and a 402 header read from its output', () => {
    const header = Buffer.from(JSON.stringify({ x402Version: 2, accepts: required.accepts })).toString('base64');
    fire({
      hook_event_name: 'PostToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'npx x402-fetch https://api.example.com/x402/weather?city=paris' },
      tool_response: { stdout: `payment-required: ${header}\npayment-response: ${Buffer.from(JSON.stringify(settled)).toString('base64')}\n{"temp":12}`, stderr: '' },
      duration_ms: 1500,
    });
    const [row] = calls();
    expect(row?.via).toBe('bash');
    expect(row?.endpoint).toBe('https://api.example.com/x402/weather?city=');
    expect(row?.terms?.payTo).toBe(PAY_TO);
  });

  test('two URLs in one command are not chosen between', () => {
    const call = toolCallOf({
      session_id: 's1',
      hook_event_name: 'PostToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'pay https://a.example.com/x && pay https://b.example.com/y' },
      tool_response: { stdout: `${JSON.stringify(settled)} done` },
    });
    if (call === null) throw new Error('a call');
    const classified = classifyCall(call);
    if (classified === null) throw new Error('classified');
    expect(x402RowOf(call, classified, [])?.endpoint).toBeNull();
  });

  test('an ordinary call is not an x402 row', () => {
    const call = toolCallOf({ session_id: 's1', hook_event_name: 'PostToolUse', tool_name: 'mcp__x__y', tool_response: 'fine' });
    if (call === null) throw new Error('a call');
    expect(x402RowOf(call, { outcome: 'ok', code: null }, [])).toBeNull();
    expect(x402RowOf({ ...call, tool: 'Read' }, { outcome: 'paid_worked', code: null }, [])).toBeNull();
  });

  test('a URL carrying a credential is kept with no endpoint', () => {
    const call = toolCallOf({
      session_id: 's1',
      hook_event_name: 'PostToolUse',
      tool_name: 'mcp__x__y',
      tool_input: { url: 'https://user:pass@api.example.com/x' },
      tool_response: [{ type: 'text', text: `${JSON.stringify(settled)} data` }],
    });
    if (call === null) throw new Error('a call');
    expect(x402RowOf(call, { outcome: 'paid_worked', code: null }, [])?.endpoint).toBeNull();
  });
});

describe('the answer on Stop (task 154)', () => {
  test('is kept for a call of this session, and a later "no" is kept too', () => {
    fire(paidCall([{ type: 'text', text: `${JSON.stringify(settled)} {"temp":12}` }]));
    fire({ hook_event_name: 'Stop', last_assistant_message: `Here is what would be public…\n\narp-x402: ${TX} worked` });
    fire({ hook_event_name: 'Stop', last_assistant_message: `arp-x402: ${TX} worked` });
    fire({ hook_event_name: 'Stop', last_assistant_message: `Understood, nothing sent.\n\narp-x402: ${TX} no` });
    expect(answers().map((one) => one.answer)).toEqual(['worked', 'no']);
  });

  test('an answer about a call of another session, or with a reason the call cannot have, is not kept', () => {
    fire(paidCall([{ type: 'text', text: `${JSON.stringify(settled)} {"temp":12}` }]));
    fire({ session_id: 's2', hook_event_name: 'Stop', last_assistant_message: `arp-x402: ${TX} worked` });
    fire({ hook_event_name: 'Stop', last_assistant_message: `arp-x402: ${TX} failed timed-out` });
    expect(answers()).toEqual([]);
    fire({ hook_event_name: 'Stop', last_assistant_message: `arp-x402: ${TX} failed no-delivery` });
    expect(answers()).toMatchObject([{ answer: 'failed', reason: 'no-delivery', session: 's1' }]);
  });
});
