/**
 * A paid x402 call, kept on this machine, and the line proposed about it (task 154, ADR `0206`).
 *
 * ```
 * PostToolUse, an MCP call or Bash   an x402 outcome (`classify.ts`)  → a row in x402-calls.jsonl: the endpoint with its
 *                                                                        values removed, the settlement, the 402's terms
 * the same call, paid                 the sharing choice on file       → additionalContext: propose the line, show what
 *                                                                        would be public, ask for `arp-x402: <tx> …`
 * Stop                                that closed line, for a call of this session → x402-answers.jsonl
 * SessionEnd                          `share-ask.ts`, unchanged        → `arp share send --auto` sends what the choice allows
 * ```
 *
 * The terms come from the call's own `402` when the tool's result holds it, else from the `payment_required` row of
 * the same endpoint just before (`termsForPaidCall`). When neither is there the row says why, and `arp share send`
 * reads them from the payment itself (`apps/mcp/src/line.ts`, `x402LineInput`).
 *
 * **A refused payment** (task 158, ADR `0210`) is proposed the same way, known by the call's own id: `arp-x402: <id>
 * refused|no`. Its terms carry their network, the one the refusal names or the `402`'s only one (`termsForRefusedCall`);
 * nothing else names it, and there is no payment to read them from. Without terms the line names none. The hook never
 * blocks: it records and proposes after the call.
 *
 * **No network.** Nothing here reads a chain or an endpoint: the row is what the payload showed, and the response
 * itself is never kept. The tool's content is read to find the `402`, its URL and the settlement, then dropped.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Pure modules by path, never the package index: the published hook carries no dependency (ADR `0145`).
import { redactEndpointUrl } from '../../../packages/protocol/src/endpoint-redaction.ts';
import { sharingChoiceOf } from '../../../packages/protocol/src/sharing-state.ts';
import {
  parseX402Answers,
  parseX402Calls,
  termsForPaidCall,
  termsForRefusedCall,
  x402CallKey,
  X402_CALL_OUTCOMES,
  X402_PAID_OUTCOMES,
  x402AnswersIn,
  type X402CallOutcome,
  type X402CallRow,
  type X402LocalOffer,
  x402ProposalText,
  type X402Sharing,
} from '../../../packages/protocol/src/x402-local.ts';
import { x402NetworkOf, x402OffersOfRequired } from '../../../packages/protocol/src/x402-terms.ts';

import { appendOwn } from './append.ts';
import { type Classified, settlementOf } from './classify.ts';
import type { ToolCall } from './payload.ts';
import { offerShareX402, shareQuestionForX402 } from './share-ask.ts';
import { arpHome } from './skill-failure.ts';

export const X402_CALLS = 'x402-calls.jsonl';
export const X402_ANSWERS = 'x402-answers.jsonl';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isX402Outcome = (outcome: string): outcome is X402CallOutcome => X402_CALL_OUTCOMES.some((one) => one === outcome);

function parsedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: a sentence that holds braces.
    return null;
  }
}

function decodedBase64(text: string): string {
  try {
    return Buffer.from(text.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  } catch {
    // Not base64 after all.
    return '';
  }
}

const REQUIRED_HEADER = /\b(?:x-)?payment-required\s*[:=]\s*"?([A-Za-z0-9+/=_-]{16,8000})/gi;

/** Every balanced `{…}` of a text, outermost first, at most 50: a `402` can sit among other objects and prose. */
function objectsIn(text: string): string[] {
  const found: string[] = [];
  let start = -1;
  let depth = 0;
  let quoted = false;
  for (let at = 0; at < text.length && found.length < 50; at += 1) {
    const char = text[at];
    if (quoted) {
      if (char === '\\') at += 1;
      else if (char === '"') quoted = false;
    } else if (char === '"' && depth > 0) quoted = true;
    else if (char === '{') {
      if (depth === 0) start = at;
      depth += 1;
    } else if (char === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0) found.push(text.slice(start, at + 1));
    }
  }
  return found;
}

/** Every `PaymentRequired` object the response holds: as an object, as JSON text, or as a `PAYMENT-REQUIRED` header. */
function requiredObjects(response: unknown, error: string | null): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  const visit = (value: unknown, depth: number) => {
    if (typeof value === 'string') {
      const text = value.slice(0, 64_000);
      if (text.includes('x402Version')) for (const object of objectsIn(text)) visit(parsedJson(object), depth + 1);
      for (const match of text.matchAll(REQUIRED_HEADER)) visit(parsedJson(decodedBase64(match[1] ?? '')), depth + 1);
      return;
    }
    if (depth > 5) return;
    if (isRecord(value) && x402OffersOfRequired(value) !== null) found.push(value);
    const items = Array.isArray(value) ? value : isRecord(value) ? Object.values(value) : [];
    for (const item of items) visit(item, depth + 1);
  };
  visit(response, 0);
  if (error !== null) visit(error, 0);
  return found;
}

/** The URL the `402` names for itself: `resource.url` (x402 v2) or `resource` (v1, on each offer). */
function resourceOf(required: Record<string, unknown>): string | null {
  const resource = required['resource'];
  if (typeof resource === 'string') return resource;
  if (isRecord(resource) && typeof resource['url'] === 'string') return resource['url'];
  const accepts = required['accepts'];
  if (Array.isArray(accepts)) {
    for (const offer of accepts) if (isRecord(offer) && typeof offer['resource'] === 'string') return offer['resource'];
  }
  return null;
}

const URL_IN_TEXT = /https?:\/\/[^\s"'`<>|;)]+/g;

/**
 * The URL the call paid, before its values are removed: the `402`'s own, then the MCP call's argument that names
 * one, then the one URL of a shell command. Two URLs in a command are not chosen between.
 */
function calledUrl(call: ToolCall, required: readonly Record<string, unknown>[]): string | null {
  for (const one of required) {
    const url = resourceOf(one);
    if (url !== null) return url;
  }
  if (call.tool === 'Bash') {
    const command = call.input?.['command'];
    if (typeof command !== 'string') return null;
    const urls = [...new Set(command.match(URL_IN_TEXT) ?? [])];
    return urls.length === 1 ? (urls[0] ?? null) : null;
  }
  for (const key of ['url', 'endpoint', 'resource', 'uri']) {
    const value = call.input?.[key];
    if (typeof value === 'string' && /^https?:\/\//i.test(value)) return value;
  }
  return null;
}

/** The URL as a line would sign it, or `null`: one with a credential has no public form (ADR `0186`). */
function endpointOf(url: string | null): string | null {
  if (url === null) return null;
  try {
    return redactEndpointUrl(url);
  } catch {
    return null;
  }
}

/**
 * The network a refusal names, as x402's `SettleResponse` with `success: false` does, CAIP-2, or `null`. Read from the
 * payload as an object, or as JSON in its text.
 */
export function refusedNetworkOf(call: ToolCall): string | null {
  const unsettled = (value: unknown): string | null =>
    isRecord(value) && value['success'] === false && typeof value['network'] === 'string' ? x402NetworkOf(value['network']) : null;
  let found: string | null = null;
  const visit = (value: unknown, depth: number) => {
    if (found !== null || depth > 4) return;
    if (typeof value === 'string') {
      if (value.includes('"success"')) for (const object of objectsIn(value.slice(0, 64_000))) visit(parsedJson(object), depth + 1);
      return;
    }
    found = unsettled(value);
    const items = Array.isArray(value) ? value : isRecord(value) ? Object.values(value) : [];
    for (const item of items) visit(item, depth + 1);
  };
  visit(call.response, 0);
  if (call.error !== null) visit(call.error, 0);
  return found;
}

function readIfThere(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}

/**
 * The row for an x402 call, built from the payload, or `null` for any other call. `earlier` is this machine's rows
 * so far, for a paid call whose `402` came in the call before it.
 */
export function x402RowOf(
  call: ToolCall,
  classified: Classified,
  earlier: readonly X402CallRow[],
  now: Date = new Date(),
): X402CallRow | null {
  if (!isX402Outcome(classified.outcome)) return null;
  const via = call.tool === 'Bash' ? 'bash' : call.tool.startsWith('mcp__') ? 'mcp' : null;
  if (via === null) return null;
  const required = requiredObjects(call.response, call.error);
  const offers: X402LocalOffer[] = required.flatMap((one) => x402OffersOfRequired(one) ?? []);
  const endpoint = endpointOf(calledUrl(call, required));
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const startedAt = call.ms === null ? null : Math.floor((now.getTime() - call.ms) / 1000);
  const tool = via === 'bash' ? 'Bash' : (/^mcp__(.+?)__/.exec(call.tool)?.[1] ?? call.tool);
  const settlement = X402_PAID_OUTCOMES.has(classified.outcome) ? settlementOf(call) : null;
  let terms: X402CallRow['terms'] = null;
  let termsMissing: string | null = null;
  if (classified.outcome === 'payment_refused') {
    const found = termsForRefusedCall({
      offers,
      refusedOn: refusedNetworkOf(call),
      startedAt,
      earlier,
      session: call.session,
      endpoint,
      now: nowSeconds,
    });
    if ('terms' in found) terms = found.terms;
    else termsMissing = found.missing;
  }
  if (settlement !== null) {
    const found = termsForPaidCall({
      offers,
      network: settlement.network,
      startedAt,
      earlier,
      session: call.session,
      endpoint,
      now: nowSeconds,
    });
    if ('terms' in found) terms = found.terms;
    else termsMissing = found.missing;
  }
  return {
    at: now.toISOString(),
    session: call.session,
    call: call.id,
    via,
    tool,
    endpoint,
    outcome: classified.outcome,
    startedAt,
    settlement: settlement === null ? null : { ...settlement, transaction: settlement.transaction.toLowerCase() },
    offers,
    terms,
    termsMissing,
  };
}

/** The sharing choice as the proposal needs it: on is "always", a question put now is "undecided", anything else off. */
function sharingFor(home: string, row: X402CallRow, now: Date): { sharing: X402Sharing; question: string | null } {
  const path = join(home, 'sharing.json');
  if (existsSync(path)) return { sharing: sharingChoiceOf(readFileSync(path, 'utf8'))?.on === true ? 'always' : 'off', question: null };
  const tx = x402CallKey(row);
  if (row.session !== null && tx !== null && offerShareX402(row.session, tx, now)) {
    return { sharing: 'undecided', question: shareQuestionForX402() };
  }
  return { sharing: 'off', question: null };
}

/**
 * Keeps an x402 call in `x402-calls.jsonl`, and for a paid or refused one returns the proposal for the model, or `null`.
 * Never throws: a record not kept must not stop a session.
 */
export function recordX402Call(call: ToolCall, classified: Classified, now: Date = new Date()): string | null {
  try {
    if (process.env['ARP_X402'] === 'off') return null;
    const home = arpHome();
    const path = join(home, X402_CALLS);
    const row = x402RowOf(call, classified, parseX402Calls(readIfThere(path)), now);
    if (row === null) return null;
    mkdirSync(home, { recursive: true });
    appendOwn(path, `${JSON.stringify(row)}\n`);
    if (x402CallKey(row) === null) return null;
    const { sharing, question } = sharingFor(home, row, now);
    return x402ProposalText(row, sharing, question);
  } catch {
    return null;
  }
}

/**
 * `onStop` in `worked.ts`: the `arp-x402:` lines in the last message, for the paid and refused calls of this session not
 * yet answered, into `x402-answers.jsonl`. A `no` is kept even after another answer: it withdraws the line.
 */
export function onStopX402(session: string, last: string, now: Date = new Date()): void {
  try {
    if (!last.includes('arp-x402:')) return;
    const home = arpHome();
    const calls = parseX402Calls(readIfThere(join(home, X402_CALLS)));
    const answers = parseX402Answers(readIfThere(join(home, X402_ANSWERS)));
    const answered = new Set(answers.filter((one) => one.answer !== 'no').map((one) => one.tx));
    const proposed = new Map<string, X402CallOutcome>();
    for (const row of calls) {
      const key = x402CallKey(row);
      if (row.session === session && key !== null) proposed.set(key, row.outcome);
    }
    for (const [tx, word] of x402AnswersIn(last, proposed)) {
      if (word.answer !== 'no' && answered.has(tx)) continue;
      appendOwn(join(home, X402_ANSWERS), `${JSON.stringify({ at: now.toISOString(), session, tx, ...word })}\n`);
    }
  } catch {
    // A session must not fail because a record could not be kept.
  }
}
