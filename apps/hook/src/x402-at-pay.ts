/**
 * ARP's x402 outcomes feed, read at the moment an agent is about to pay (task 157, ADR `0209`).
 *
 * ```
 * PreToolUse, `--at-pay`   an MCP call, or a Bash command that names a URL  → one sentence per endpoint the feed holds
 *                          (`atPayContext`)                                   (records, outcomes, payers, the payee last
 *                                                                             checked, the endpoint's page)
 * PostToolUse              a call whose result is a `402` (`payment_required`) → facts about each payee it asks for,
 *                          (`after402Context`, from `hook.ts`)                  and one sentence when it is not the payee
 *                                                                             the index last checked for the endpoint
 * ```
 *
 * ## What leaves the machine
 *
 * One `GET` of the **whole** feed, `https://arp.intuition.box/feeds/x402-outcomes.json`, the same file for everyone,
 * kept in `~/.arp/x402-feed.json` and asked again at most every ten minutes, with its `ETag` and `Last-Modified` so
 * an unchanged feed costs a `304`. The URL about to be paid, the call's arguments and the `402` are matched here and
 * never sent. Only a call whose arguments name an http(s) URL reads the feed at all.
 *
 * Facts, never a verdict: no `permissionDecision`, nothing blocks or asks. The whole read is bounded at 3 s; on any
 * failure, or when the feed holds nothing, the hook adds nothing. `ARP_X402=off` reads and adds nothing;
 * `ARP_X402_FEED` names another feed URL, or `off` for no read at all (the tests set it).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Pure modules by path, never the package index: the published hook carries no dependency (ADR `0145`).
import {
  after402Sentences,
  beforeCallSentences,
  endpointKeysIn,
  x402EndpointKey,
  type X402PayView,
  x402PayViewOf,
} from '../../../packages/protocol/src/x402-at-pay.ts';

import type { Classified } from './classify.ts';
import { type ToolCall, toolCallOf } from './payload.ts';
import { arpHome } from './skill-failure.ts';
import { x402RowOf } from './x402-call.ts';

export const X402_FEED_URL = 'https://arp.intuition.box/feeds/x402-outcomes.json';
export const X402_FEED_CACHE = 'x402-feed.json';
/** The flag the two `PreToolUse` rows of this path carry, so the `Bash` row of a skills install never runs it. */
export const AT_PAY_FLAG = '--at-pay';
/** The whole read's budget, as for the index's lines before an install (`INDEX_BUDGET_MS`). */
export const AT_PAY_BUDGET_MS = 3_000;
/** A cached feed younger than this is used as it is, with no request. */
export const FEED_TTL_MS = 10 * 60 * 1000;
/** A feed larger than this is not kept: today's is about 5 KB. */
const MAX_FEED_BYTES = 8 * 1024 * 1024;

const FOR_THE_AGENT =
  "Facts from ARP's public x402 outcomes feed, matched on this machine before the call; nothing was sent about it, " +
  'nothing was blocked, and they are not a verdict.';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type AtPayOptions = {
  env?: NodeJS.ProcessEnv;
  fetch?: FetchLike;
  now?: Date;
  budgetMs?: number;
};

type Cached = { url: string; fetchedAt: number; etag: string | null; lastModified: string | null; body: string };

function cacheOf(path: string, url: string): Cached | null {
  if (!existsSync(path)) return null;
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<Cached>; // read field by field below
    if (raw.url !== url || typeof raw.fetchedAt !== 'number' || typeof raw.body !== 'string') return null;
    return {
      url,
      fetchedAt: raw.fetchedAt,
      etag: typeof raw.etag === 'string' ? raw.etag : null,
      lastModified: typeof raw.lastModified === 'string' ? raw.lastModified : null,
      body: raw.body,
    };
  } catch {
    // A cache cut mid-write is a cache not there.
    return null;
  }
}

/** Written beside and renamed, so a reader never sees half a file. A cache not kept costs one more request, no more. */
function keep(path: string, cached: Cached): void {
  try {
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify(cached), { mode: 0o600 });
    renameSync(temporary, path);
  } catch {
    // Read again next time.
  }
}

function parsedView(body: string): X402PayView | null {
  try {
    return x402PayViewOf(JSON.parse(body));
  } catch {
    return null;
  }
}

/** The feed's URL, or `null` when the read is off. */
export function feedUrlOf(env: NodeJS.ProcessEnv): string | null {
  if (env['ARP_X402'] === 'off') return null;
  const url = env['ARP_X402_FEED']?.trim() || X402_FEED_URL;
  if (url === 'off' || !/^https?:\/\//i.test(url)) return null;
  return url;
}

/** The site a feed URL belongs to, for the endpoint's page. */
function siteOf(url: string): string {
  return new URL(url).origin;
}

/**
 * The feed, from the cache when it is younger than {@link FEED_TTL_MS}, else from the network with the cache's
 * validators. `null` on any failure: a refused request, a status other than 200 or 304, a body that is not a feed.
 */
export async function readX402Feed(url: string, options: AtPayOptions = {}): Promise<X402PayView | null> {
  const path = join(arpHome(), X402_FEED_CACHE);
  const now = (options.now ?? new Date()).getTime();
  const cached = cacheOf(path, url);
  if (cached !== null && now - cached.fetchedAt >= 0 && now - cached.fetchedAt < FEED_TTL_MS) return parsedView(cached.body);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (cached?.etag != null) headers['if-none-match'] = cached.etag;
  if (cached?.lastModified != null) headers['if-modified-since'] = cached.lastModified;
  const fetcher = options.fetch ?? fetch;
  const response = await fetcher(url, { headers, signal: AbortSignal.timeout(options.budgetMs ?? AT_PAY_BUDGET_MS) });
  if (response.status === 304 && cached !== null) {
    keep(path, { ...cached, fetchedAt: now });
    return parsedView(cached.body);
  }
  if (response.status !== 200) return null;
  const body = await response.text();
  if (body.length > MAX_FEED_BYTES) return null;
  const view = parsedView(body);
  if (view === null) return null;
  keep(path, {
    url,
    fetchedAt: now,
    etag: response.headers.get('etag'),
    lastModified: response.headers.get('last-modified'),
    body,
  });
  return view;
}

/** `work`, or `null` once `budgetMs` has passed or when it throws. */
async function within<T>(work: Promise<T | null>, budgetMs: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  try {
    return await Promise.race([work.catch(() => null), late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Where a call names its URLs: a shell command's text, or an MCP tool's arguments. Any other tool names none. */
function argumentsOf(call: ToolCall): unknown {
  if (call.tool === 'Bash') return call.input?.['command'];
  if (call.tool.startsWith('mcp__')) return call.input;
  return undefined;
}

/**
 * The hook's stdout for one `PreToolUse` payload of the `--at-pay` rows, or `null`: the call names no URL the feed
 * holds, the read is off, failed or ran past its budget.
 */
export async function atPayContext(raw: unknown, options: AtPayOptions = {}): Promise<string | null> {
  const call = toolCallOf(raw);
  if (call === null) return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  if (url === null) return null;
  // No URL in the arguments, no read: most calls end here, before any file or request.
  const keys = endpointKeysIn(argumentsOf(call));
  if (keys.length === 0) return null;
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const view = await within(readX402Feed(url, { ...options, budgetMs }), budgetMs);
  if (view === null) return null;
  const sentences = beforeCallSentences(view, keys, siteOf(url));
  if (sentences.length === 0) return null;
  return JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `${sentences.join('\n')}\n\n${FOR_THE_AGENT}` },
  });
}

/**
 * For a call whose result is a `402`: facts about each payee it asks for, and the change of payee when there is one,
 * as text for `additionalContext`, or `null`. The `402` is read as `x402-call.ts` reads it; nothing of it is sent.
 */
export async function after402Context(call: ToolCall, classified: Classified, options: AtPayOptions = {}): Promise<string | null> {
  if (classified.outcome !== 'payment_required') return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  if (url === null) return null;
  const row = x402RowOf(call, classified, [], options.now);
  if (row === null || row.offers.length === 0) return null;
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const view = await within(readX402Feed(url, { ...options, budgetMs }), budgetMs);
  if (view === null) return null;
  const canonical = row.endpoint === null ? null : x402EndpointKey(row.endpoint);
  const sentences = after402Sentences(view, canonical, row.offers.map((offer) => offer.payTo));
  return sentences.length === 0 ? null : `${sentences.join('\n')}\n\n${FOR_THE_AGENT.replace('before the call', 'after the 402')}`;
}
