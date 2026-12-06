/** What the hook sends to Lumière PayCheck at pay time, and what the agent sees, against the real API (task 164, ADR `0216`).
 *
 *      bun run scripts/measure/paycheck-live.ts
 *      bun run scripts/measure/paycheck-live.ts --json data/measurements/paycheck-live-<date>.json
 *      bun run scripts/measure/paycheck-live.ts --url https://2s.io/api/aviation/taf?station=KJFK
 *
 * Runs the hook's `atPayContext` in process on one MCP `PreToolUse` that names `--url` (default: an endpoint PayCheck
 * grades, with a query value that must not leave the machine), ARP's feed read off, a temporary `ARP_HOME`, and a fetch
 * that records every request's URL, method, headers and body before passing it on. One read-only `GET`; no payment, no
 * chain. Prints the record, and fails when anything but a 3-character prefix of the range path was sent.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { atPayContext } from '../../apps/hook/src/x402-at-pay.ts';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

const url = arg('url') ?? 'https://2s.io/api/aviation/taf?station=KJFK';
const home = mkdtempSync(join(tmpdir(), 'arp-paycheck-live-'));
process.env['ARP_HOME'] = home;

type Sent = { method: string; url: string; headers: Record<string, string>; body: string | null };
const sent: Sent[] = [];
const recording = async (input: string, init?: RequestInit) => {
  sent.push({
    method: init?.method ?? 'GET',
    url: input,
    headers: { ...(init?.headers as Record<string, string> | undefined) }, // the hook passes a plain object
    body: typeof init?.body === 'string' ? init.body : init?.body == null ? null : '<non-string body>',
  });
  return fetch(input, init);
};

const call = { session_id: 'live', hook_event_name: 'PreToolUse', tool_name: 'mcp__live__call', tool_input: { url } };
const started = performance.now();
const out = await atPayContext(call, { env: { ARP_X402_FEED: 'off' }, fetch: recording });
const ms = Math.round(performance.now() - started);
rmSync(home, { recursive: true, force: true });

const onlyPrefix = sent.every((one) => /^https:\/\/lumierepaycheck\.org\/v1\/range\/[0-9a-f]{3}$/.test(one.url) && one.method === 'GET' && one.body === null);
const record = {
  at: new Date().toISOString(),
  script: 'scripts/measure/paycheck-live.ts',
  calledUrl: url,
  sent,
  onlyPrefixSent: onlyPrefix && sent.length > 0,
  ms,
  additionalContext: out === null ? null : (JSON.parse(out) as { hookSpecificOutput: { additionalContext: string } }).hookSpecificOutput.additionalContext,
};
const text = JSON.stringify(record, null, 1);
const target = arg('json');
if (target !== undefined) writeFileSync(target, `${text}\n`);
console.log(text);
if (!record.onlyPrefixSent) process.exit(1);
