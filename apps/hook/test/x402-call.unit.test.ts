import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';

import { parseX402Answers, parseX402Calls } from '../../../packages/protocol/src/x402-local.ts';
import { classifyCall } from '../src/classify.ts';
import { type ToolCall, toolCallOf } from '../src/payload.ts';
import { offerShareX402, shareQuestionForX402 } from '../src/share-ask.ts';
import { onStopX402, recordX402Call, x402RowOf } from '../src/x402-call.ts';

/** Task 154, ADR `0206`: the same paths as `x402-call.test.ts`, in process, so what they cover is measured. */

const TX = `0x${'cd'.repeat(32)}`;
const PAYER = '0x56BC52C2aaF8bc3a7e1E1F0E4a1f1E0e1d1cec42';
const PAY_TO = '0x1111111111111111111111111111111111111111';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const settled = { success: true, network: 'eip155:8453', transaction: TX, payer: PAYER };
const accepts = [{ scheme: 'exact', network: 'eip155:8453', asset: USDC, amount: '1000', payTo: PAY_TO, maxTimeoutSeconds: 60 }];
const NOW = new Date('2026-12-05T12:00:00.000Z');

let dir: string;
const saved = { home: process.env['ARP_HOME'], x402: process.env['ARP_X402'], share: process.env['ARP_SHARE_AUTO'] };
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'arp-x402-unit-'));
  process.env['ARP_HOME'] = join(dir, 'home');
  delete process.env['ARP_X402'];
  delete process.env['ARP_SHARE_AUTO'];
});
afterEach(() => {
  for (const [key, value] of [['ARP_HOME', saved.home], ['ARP_X402', saved.x402], ['ARP_SHARE_AUTO', saved.share]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dir, { recursive: true, force: true });
});

const home = (file: string) => join(dir, 'home', file);
const calls = () => parseX402Calls(existsSync(home('x402-calls.jsonl')) ? readFileSync(home('x402-calls.jsonl'), 'utf8') : '');
const answers = () => parseX402Answers(existsSync(home('x402-answers.jsonl')) ? readFileSync(home('x402-answers.jsonl'), 'utf8') : '');

function callOf(payload: Record<string, unknown>): ToolCall {
  const call = toolCallOf({ session_id: 's1', hook_event_name: 'PostToolUse', duration_ms: 2000, ...payload });
  if (call === null) throw new Error('a call');
  return call;
}

function record(payload: Record<string, unknown>): string | null {
  const call = callOf(payload);
  const classified = classifyCall(call);
  if (classified === null) throw new Error('classified');
  return recordX402Call(call, classified, NOW);
}

describe('recordX402Call, in process', () => {
  test('a v1 402 with the resource on its offer, a paid call, and the question put once', () => {
    const v1 = { x402Version: 1, accepts: accepts.map(({ amount, ...offer }) => ({ ...offer, maxAmountRequired: amount, resource: 'https://api.example.com/v1/q?k=secret' })) };
    const text = `${JSON.stringify(v1)} then ${JSON.stringify(settled)} {"a":1} {not json}`;
    const proposal = record({ tool_name: 'mcp__api__q', tool_input: {}, tool_response: [{ type: 'text', text }] });
    expect(proposal).toContain(`arp-x402: ${TX} worked`);
    expect(proposal).toContain(shareQuestionForX402());
    const [row] = calls();
    expect(row?.endpoint).toBe('https://api.example.com/v1/q?k=');
    expect(row?.terms).toMatchObject({ payTo: PAY_TO, from: 'same-call' });
    expect(row?.startedAt).toBe(Math.floor(NOW.getTime() / 1000) - 2);
    // The question is put once: a second paid call of the same session does not carry it again.
    const again = record({ tool_name: 'mcp__api__q', tool_input: {}, tool_response: [{ type: 'text', text: `${JSON.stringify({ ...settled, transaction: `0x${'ef'.repeat(32)}` })} ok` }] });
    expect(again).not.toContain('arp-share: once');
  });

  test('a 402 as a plain object and an x-payment-required header, with the call argument naming the endpoint', () => {
    const header = Buffer.from(JSON.stringify({ x402Version: 2, accepts })).toString('base64url');
    record({
      tool_name: 'mcp__api__q',
      tool_input: { endpoint: 'https://api.example.com/e' },
      tool_response: { headers: `x-payment-required: ${header}`, payment: settled, body: 'ok' },
    });
    const [row] = calls();
    expect(row?.endpoint).toBe('https://api.example.com/e');
    expect(row?.terms?.payTo).toBe(PAY_TO);
  });

  test('an unpaid 402 is kept with no proposal, and sharing on file decides the paid one', () => {
    mkdirSync(join(dir, 'home'), { recursive: true });
    writeFileSync(home('sharing.json'), JSON.stringify({ failures: true, at: '2026-12-05T00:00:00.000Z', how: 'asked-always' }));
    const challenge = record({
      hook_event_name: 'PostToolUseFailure',
      tool_name: 'mcp__api__q',
      tool_input: { uri: 'https://api.example.com/r' },
      error: `402 ${JSON.stringify({ x402Version: 2, resource: 'https://api.example.com/r', accepts })}`,
    });
    expect(challenge).toBeNull();
    const proposal = record({ tool_name: 'mcp__api__q', tool_input: { uri: 'https://api.example.com/r' }, tool_response: { payment: settled, body: 'ok' } });
    expect(proposal).toContain('"always"');
    expect(calls()[1]?.terms).toMatchObject({ from: 'earlier-402' });
  });

  test('a shell command with no command string has no endpoint; a non-URL argument is not one', () => {
    const call = callOf({ tool_name: 'Bash', tool_input: {}, tool_response: { stdout: `${JSON.stringify(settled)} done` } });
    expect(x402RowOf(call, { outcome: 'paid_worked', code: null }, [], NOW)?.endpoint).toBeNull();
    const mcp = callOf({ tool_name: 'mcp__api__q', tool_input: { url: 'not a url' }, tool_response: [{ type: 'text', text: JSON.stringify(settled) }] });
    expect(x402RowOf(mcp, { outcome: 'paid_worked', code: null }, [], NOW)?.endpoint).toBeNull();
  });

  test('ARP_X402=off keeps nothing, and a home that cannot be written returns null', () => {
    process.env['ARP_X402'] = 'off';
    expect(record({ tool_name: 'mcp__api__q', tool_response: { payment: settled } })).toBeNull();
    delete process.env['ARP_X402'];
    writeFileSync(join(dir, 'file'), 'x');
    process.env['ARP_HOME'] = join(dir, 'file', 'home');
    expect(record({ tool_name: 'mcp__api__q', tool_response: { payment: settled } })).toBeNull();
    // An ordinary call is not kept.
    process.env['ARP_HOME'] = join(dir, 'home');
    expect(record({ tool_name: 'mcp__api__q', tool_response: 'fine' })).toBeNull();
    expect(calls()).toEqual([]);
  });

  test('with sharing off on file and no session, nothing is asked', () => {
    process.env['ARP_SHARE_AUTO'] = 'off';
    const proposal = record({ tool_name: 'mcp__api__q', tool_response: { payment: settled, body: 'x' } });
    expect(proposal).toContain(`arp line --x402 ${TX}`);
    expect(existsSync(home('share-question.json'))).toBe(false);
  });
});

describe('offerShareX402', () => {
  test('is put once per question, not when sharing is set, not when another session holds it offered… and the same session does not get it twice', () => {
    expect(offerShareX402('s1', TX.toUpperCase().replace('0X', '0x'), NOW)).toBe(true);
    expect(JSON.parse(readFileSync(home('share-question.json'), 'utf8'))).toMatchObject({ skill: `x402:${TX}` });
    expect(offerShareX402('s1', TX, NOW)).toBe(false);
    expect(offerShareX402('s2', TX, NOW)).toBe(true);
    writeFileSync(home('sharing.json'), JSON.stringify({ failures: false, at: '2026-12-05T00:00:00.000Z', how: 'command' }));
    expect(offerShareX402('s3', TX, NOW)).toBe(false);
  });

  test('is never put with ARP_SHARE_AUTO=off, and a home that cannot be written returns false', () => {
    process.env['ARP_SHARE_AUTO'] = 'off';
    expect(offerShareX402('s1', TX, NOW)).toBe(false);
    delete process.env['ARP_SHARE_AUTO'];
    writeFileSync(join(dir, 'file'), 'x');
    process.env['ARP_HOME'] = join(dir, 'file', 'home');
    expect(offerShareX402('s1', TX, NOW)).toBe(false);
  });
});

describe('onStopX402, in process', () => {
  test('keeps an answer for this session, skips a repeat, keeps a later no, and ignores a message without the marker', () => {
    record({ tool_name: 'mcp__api__q', tool_response: { payment: settled, body: 'x' } });
    onStopX402('s1', 'nothing to say', NOW);
    onStopX402('s1', `arp-x402: ${TX} worked`, NOW);
    onStopX402('s1', `arp-x402: ${TX} worked`, NOW);
    onStopX402('s2', `arp-x402: ${TX} worked`, NOW);
    onStopX402('s1', `arp-x402: ${TX} no`, NOW);
    expect(answers().map((one) => [one.session, one.answer])).toEqual([
      ['s1', 'worked'],
      ['s1', 'no'],
    ]);
  });

  test('never throws when the home cannot be read', () => {
    writeFileSync(join(dir, 'file'), 'x');
    mkdirSync(join(dir, 'file2', 'x402-calls.jsonl'), { recursive: true });
    process.env['ARP_HOME'] = join(dir, 'file2');
    expect(() => onStopX402('s1', `arp-x402: ${TX} worked`, NOW)).not.toThrow();
  });
});

describe('a refused payment (task 158, ADR 0210)', () => {
  const refusal = { success: false, network: 'base', errorReason: 'insufficient_funds', payer: PAYER };

  test('is kept with its terms on the network the refusal names, and proposed under its call id', () => {
    const text = `${JSON.stringify({ x402Version: 2, resource: { url: 'https://api.example.com/q?k=v' }, accepts })} ${JSON.stringify(refusal)}`;
    const proposal = record({ tool_name: 'mcp__api__q', tool_use_id: 'toolu_01ABC', tool_input: {}, tool_response: { isError: true, content: [{ type: 'text', text }] } });
    const [row] = calls();
    expect(row?.outcome).toBe('payment_refused');
    expect(row?.settlement).toBeNull();
    expect(row?.endpoint).toBe('https://api.example.com/q?k=');
    expect(row?.terms).toMatchObject({ payTo: PAY_TO, asset: USDC, price: '1000', network: 'eip155:8453', from: 'same-call' });
    expect(proposal).toContain('arp-x402: toolu_01ABC refused');
    expect(proposal).toContain('arp-x402: toolu_01ABC no');
    expect(proposal).toContain('no payment backs it');
    expect(proposal).toContain(shareQuestionForX402());
  });

  test('takes the terms of the 402 before it, on its only network, and names none when the 402 offered two networks', () => {
    const required = JSON.stringify({ x402Version: 2, accepts });
    record({ tool_name: 'mcp__api__q', tool_use_id: 'toolu_a', tool_input: { url: 'https://api.example.com/e' }, tool_response: { isError: true, content: [{ type: 'text', text: required }] } });
    record({ tool_name: 'mcp__api__q', tool_use_id: 'toolu_b', tool_input: { url: 'https://api.example.com/e' }, tool_response: { isError: true, content: [{ type: 'text', text: 'payment rejected' }] } });
    expect(calls().map((one) => one.outcome)).toEqual(['payment_required', 'payment_refused']);
    expect(calls()[1]?.terms).toMatchObject({ payTo: PAY_TO, from: 'earlier-402', network: 'eip155:8453' });
    const two = JSON.stringify({ x402Version: 2, accepts: [...accepts, { ...accepts[0], network: 'eip155:84532' }] });
    record({ tool_name: 'mcp__api__r', tool_use_id: 'toolu_c', tool_input: {}, tool_response: { isError: true, content: [{ type: 'text', text: `${two} payment failed` }] } });
    expect(calls()[2]?.terms).toBeNull();
    expect(calls()[2]?.termsMissing).toBe('the 402 offered 2 networks and the refusal named none');
  });

  test('reads the refusal network from a payload object, and proposes nothing without a call id', () => {
    const proposal = record({ tool_name: 'mcp__api__q', tool_input: {}, tool_response: { isError: true, payment: refusal, x402Version: 2, accepts } });
    expect(calls()[0]?.terms).toMatchObject({ network: 'eip155:8453' });
    expect(proposal).toBeNull();
  });

  test('under sharing off, says how to write it by hand; the answer is kept under refused:<id>', () => {
    mkdirSync(join(dir, 'home'), { recursive: true });
    writeFileSync(home('sharing.json'), JSON.stringify({ on: false }));
    const proposal = record({ tool_name: 'mcp__api__q', tool_use_id: 'toolu_01ABC', tool_input: {}, tool_response: { isError: true, content: [{ type: 'text', text: 'insufficient funds' }] } });
    expect(proposal).toContain('arp line --x402 toolu_01ABC');
    onStopX402('s1', 'arp-x402: toolu_01ABC failed no-delivery\narp-x402: toolu_01ABC refused', NOW);
    expect(answers().map((one) => [one.tx, one.answer])).toEqual([['refused:toolu_01abc', 'refused']]);
  });
});
