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
 * One `GET` of the **whole** feed of the chain `ARP_TARGET` names, the same file for everyone on it: mainnet 1155's
 * `https://arp.intuition.box/feeds/x402-outcomes-1155.json` by default, testnet's committed copy
 * `https://arp.intuition.box/feeds/x402-outcomes.json` with `ARP_TARGET=testnet` (ADR `0237`, `0241`). Kept in `~/.arp/x402-feed.json` and asked again at most every ten minutes, with its `ETag` and `Last-Modified` so
 * an unchanged feed costs a `304`. The URL about to be paid, the call's arguments and the `402` are matched here and
 * never sent. Only a call whose arguments name an http(s) URL reads the feed at all.
 *
 * Beside it, in parallel, **Lumière PayCheck's grade** of the same URLs (task 164, ADR `0216`): a 3-character prefix of
 * each URL's hash is sent to PayCheck, and its line comes after ARP's, its own. `paycheck.ts` says what it sends.
 *
 * Facts, never a verdict: no `permissionDecision`, nothing blocks or asks. The whole read is bounded at 3 s, PayCheck's
 * at 1.5 s inside it; on any failure, or when neither holds anything, the hook adds nothing. `ARP_X402=off` reads and
 * adds nothing; `ARP_X402_FEED` names another feed URL, or `off` for no feed read (the tests set it); `ARP_PAYCHECK=off`
 * turns off PayCheck's read alone.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Pure modules by path, never the package index: the published hook carries no dependency (ADR `0145`).
import {
  after402Sentences,
  beforeCallSentences,
  endpointKeysIn,
  x402EndpointKey,
  urlsIn,
  type X402PayView,
  x402PayViewOf,
} from '../../../packages/protocol/src/x402-at-pay.ts';

import type { Classified } from './classify.ts';
import { PAYCHECK_BUDGET_MS, PAYCHECK_FOR_THE_AGENT, paycheckLines, paycheckOriginOf } from './paycheck.ts';
import { type ToolCall, toolCallOf } from './payload.ts';
import { targetFrom } from './line-chain.ts';
import { arpHome } from './skill-failure.ts';
import { x402RowOf } from './x402-call.ts';

/** Testnet 13579's feed: the copy committed on the site, which grows no longer (ADR `0241`). */
export const X402_FEED_URL = 'https://arp.intuition.box/feeds/x402-outcomes.json';
/** Mainnet 1155's feed, forwarded live to the hosted sponsoring service (ADR `0237`). */
export const X402_MAINNET_FEED_URL = 'https://arp.intuition.box/feeds/x402-outcomes-1155.json';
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
  "Facts from ARP's public x402 outcomes feed, matched on this machine before the call; nothing about the call was " +
  'sent to ARP, nothing was blocked, and they are not a verdict.';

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

/** The feed's URL, the chain's `ARP_TARGET` names, or `null` when the read is off or that name cannot be read. */
export function feedUrlOf(env: NodeJS.ProcessEnv): string | null {
  if (env['ARP_X402'] === 'off') return null;
  let chainFeed: string;
  try {
    chainFeed = targetFrom(env) === 'mainnet' ? X402_MAINNET_FEED_URL : X402_FEED_URL;
  } catch {
    // A chain the hook cannot name reads no chain's feed, as the index's reads say nothing then.
    return null;
  }
  const url = env['ARP_X402_FEED']?.trim() || chainFeed;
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

/** ARP's sentences with their note, then PayCheck's lines with theirs, or `null` when both are empty. */
function contextOf(sentences: readonly string[], forTheAgent: string, paycheck: readonly string[]): string | null {
  const blocks = [
    ...(sentences.length === 0 ? [] : [`${sentences.join('\n')}\n\n${forTheAgent}`]),
    ...(paycheck.length === 0 ? [] : [`${paycheck.join('\n')}\n\n${PAYCHECK_FOR_THE_AGENT}`]),
  ];
  return blocks.length === 0 ? null : blocks.join('\n\n');
}

/**
 * The hook's stdout for one `PreToolUse` payload of the `--at-pay` rows, or `null`: the call names no URL ARP's feed or
 * PayCheck holds, both reads are off, failed or ran past their budget.
 */
export async function atPayContext(raw: unknown, options: AtPayOptions = {}): Promise<string | null> {
  const call = toolCallOf(raw);
  if (call === null) return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  const origin = paycheckOriginOf(env);
  if (url === null && origin === null) return null;
  // No URL in the arguments, no read: most calls end here, before any file or request.
  const urls = urlsIn(argumentsOf(call));
  if (urls.length === 0) return null;
  const keys = endpointKeysIn(urls);
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const [view, paycheck] = await Promise.all([
    url === null || keys.length === 0 ? null : within(readX402Feed(url, { ...options, budgetMs }), budgetMs),
    origin === null ? null : within(paycheckLines(urls, origin, { ...options, budgetMs: Math.min(budgetMs, PAYCHECK_BUDGET_MS) }), budgetMs),
  ]);
  const sentences = view === null || url === null ? [] : beforeCallSentences(view, keys, siteOf(url));
  const context = contextOf(sentences, FOR_THE_AGENT, paycheck ?? []);
  return context === null ? null : JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: context } });
}

/**
 * For a call whose result is a `402`: facts about each payee it asks for, and the change of payee when there is one,
 * as text for `additionalContext`, then PayCheck's line for the endpoint with its rules on the offers, or `null`. The
 * `402` is read as `x402-call.ts` reads it; nothing of it is sent.
 */
export async function after402Context(call: ToolCall, classified: Classified, options: AtPayOptions = {}): Promise<string | null> {
  if (classified.outcome !== 'payment_required') return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  const origin = paycheckOriginOf(env);
  if (url === null && origin === null) return null;
  const row = x402RowOf(call, classified, [], options.now);
  if (row === null || row.offers.length === 0) return null;
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const offers = row.offers.map(({ network, payTo, amount }) => ({ network, payTo, amount }));
  const [view, paycheck] = await Promise.all([
    url === null ? null : within(readX402Feed(url, { ...options, budgetMs }), budgetMs),
    origin === null || row.endpoint === null
      ? null
      : within(paycheckLines([row.endpoint], origin, { ...options, budgetMs: Math.min(budgetMs, PAYCHECK_BUDGET_MS) }, offers), budgetMs),
  ]);
  const canonical = row.endpoint === null ? null : x402EndpointKey(row.endpoint);
  const sentences = view === null ? [] : after402Sentences(view, canonical, row.offers.map((offer) => offer.payTo));
  return contextOf(sentences, FOR_THE_AGENT.replace('before the call', 'after the 402'), paycheck ?? []);
}
