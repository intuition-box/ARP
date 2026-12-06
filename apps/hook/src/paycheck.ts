/**
 * Lumière PayCheck's grade, read at pay time beside ARP's x402 feed (task 164, ADR `0216`).
 *
 * ## What leaves the machine
 *
 * For each of at most three URLs a call names, **3 hex characters**: the first three of the SHA-256 of PayCheck's
 * canonical form of the URL, in `GET https://lumierepaycheck.org/v1/range/{prefix}`. Nothing else is sent: not the
 * full hash, the URL, a wallet, an amount, an agent id or any header of ours. PayCheck answers every endpoint it grades
 * in that range (50 and 59 in the two ranges read on 2026-12-06), and the match is made here. Each prefix's answer, or its failure, is kept
 * five minutes in `~/.arp/paycheck-ranges.json`, so one machine asks PayCheck about one prefix at most once in five
 * minutes, which is also how long PayCheck says its answers may be cached.
 *
 * Its answers are **not signed**; its per-test receipts are, on the page the line links. Its line is its own, named,
 * and never merged into ARP's counts. 1.5 s budget, inside the at-pay read's 3 s; any failure adds nothing.
 * `ARP_PAYCHECK=off`, or `ARP_X402=off`, sends and adds nothing. `ARP_PAYCHECK` may also name another origin (the
 * tests do).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// The pure module by path, never the package index: the published hook carries no dependency (ADR `0145`).
import {
  PAYCHECK_NOTICE,
  PAYCHECK_NOTICE_FILE,
  PAYCHECK_ORIGIN,
  type PaycheckAsk,
  paycheckEntryFor,
  paycheckFindings,
  paycheckKey,
  paycheckNoticeText,
  paycheckPrefix,
  paycheckRangeOf,
  paycheckRangeUrl,
  paycheckSentence,
} from '../../../packages/protocol/src/paycheck.ts';

import { arpHome } from './skill-failure.ts';

export const PAYCHECK_CACHE = 'paycheck-ranges.json';
/** PayCheck's own read budget, inside the at-pay read's. */
export const PAYCHECK_BUDGET_MS = 1_500;
/** A prefix asked less than this ago, answered or not, is not asked again. PayCheck caches its answers as long. */
export const PAYCHECK_TTL_MS = 5 * 60 * 1000;
/** At most this many URLs of one call are looked up. */
const MAX_URLS = 3;
/** A range larger than this is not kept: one is about 25 KB. */
const MAX_RANGE_BYTES = 2 * 1024 * 1024;

export const PAYCHECK_FOR_THE_AGENT =
  "PayCheck's line is its own grade, not ARP's and not a verdict: it was matched on this machine from PayCheck's " +
  'public range API, which was sent only a 3-character prefix of the URL’s hash. Its range answers are not signed; its ' +
  'per-test receipts are, on the linked page.';

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type PaycheckOptions = { fetch?: FetchLike; now?: Date; budgetMs?: number };

type Kept = { fetchedAt: number; body: string | null };
type Cache = { origin: string; ranges: Record<string, Kept> };

/** PayCheck's origin, or `null` when the read is off. A value that is not an http(s) origin falls back to PayCheck's. */
export function paycheckOriginOf(env: NodeJS.ProcessEnv): string | null {
  if (env['ARP_X402'] === 'off') return null;
  const value = env['ARP_PAYCHECK']?.trim() ?? '';
  if (value === 'off') return null;
  if (!/^https?:\/\//i.test(value)) return PAYCHECK_ORIGIN;
  // A malformed origin (`https://`) is PayCheck's, never a throw: a throw here would lose ARP's own sentence too.
  try {
    return new URL(value).origin;
  } catch {
    return PAYCHECK_ORIGIN;
  }
}

function cacheOf(path: string, origin: string): Cache {
  try {
    const raw = JSON.parse(readFileSync(path, 'utf8')) as Partial<Cache>; // checked field by field below
    if (raw.origin !== origin || typeof raw.ranges !== 'object' || raw.ranges === null) return { origin, ranges: {} };
    const ranges: Record<string, Kept> = {};
    for (const [prefix, kept] of Object.entries(raw.ranges)) {
      if (typeof kept?.fetchedAt === 'number' && (typeof kept.body === 'string' || kept.body === null)) ranges[prefix] = kept;
    }
    return { origin, ranges };
  } catch {
    // No cache, or one cut mid-write: a cache not there.
    return { origin, ranges: {} };
  }
}

/** Written beside and renamed, keeping only fresh prefixes. A cache not kept costs one more request, no more. */
function keep(path: string, cache: Cache, now: number): void {
  try {
    const ranges = Object.fromEntries(Object.entries(cache.ranges).filter(([, kept]) => now - kept.fetchedAt < PAYCHECK_TTL_MS));
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync(temporary, JSON.stringify({ origin: cache.origin, ranges }), { mode: 0o600 });
    renameSync(temporary, path);
  } catch {
    // Asked again next time.
  }
}

async function fetchRange(url: string, options: PaycheckOptions): Promise<string | null> {
  try {
    const fetcher = options.fetch ?? fetch;
    const response = await fetcher(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(options.budgetMs ?? PAYCHECK_BUDGET_MS),
    });
    if (response.status !== 200) return null;
    const body = await response.text();
    return body.length > MAX_RANGE_BYTES ? null : body;
  } catch {
    return null;
  }
}

/**
 * PayCheck's lines for the URLs a call names, one per monitored endpoint with a verdict worth a line, at most three
 * URLs looked up. `offers`, a `402`'s for these URLs, add the payee comparison and the rules: the offer compared is the
 * first that fires a rule, so a mismatch is never hidden behind an offer that matches, else the first. Empty on any
 * failure.
 */
export async function paycheckLines(
  urls: readonly string[],
  origin: string,
  options: PaycheckOptions = {},
  offers?: readonly PaycheckAsk[],
): Promise<string[]> {
  const keys = new Map<string, string>();
  for (const url of urls) {
    if (keys.size >= MAX_URLS) break;
    const key = await paycheckKey(url);
    if (key !== null) keys.set(key.canonical, key.hash);
  }
  if (keys.size === 0) return [];
  const path = join(arpHome(), PAYCHECK_CACHE);
  const now = (options.now ?? new Date()).getTime();
  const cache = cacheOf(path, origin);
  const prefixes = [...new Set([...keys.values()].map(paycheckPrefix))];
  const stale = prefixes.filter((prefix) => {
    const kept = cache.ranges[prefix];
    return kept === undefined || now - kept.fetchedAt < 0 || now - kept.fetchedAt >= PAYCHECK_TTL_MS;
  });
  if (stale.length > 0) {
    const bodies = await Promise.all(stale.map((prefix) => fetchRange(paycheckRangeUrl(prefix, origin), options)));
    stale.forEach((prefix, index) => {
      cache.ranges[prefix] = { fetchedAt: now, body: bodies[index] ?? null };
    });
    keep(path, cache, now);
  }
  const lines: string[] = [];
  for (const [canonical, hash] of keys) {
    const prefix = paycheckPrefix(hash);
    const body = cache.ranges[prefix]?.body ?? null;
    const entries = body === null ? null : rangeOf(body, prefix);
    const entry = entries === null ? null : paycheckEntryFor(entries, hash);
    if (entry === null) continue;
    const ask = offers === undefined ? undefined : (offers.find((offer) => paycheckFindings(entry, offer).length > 0) ?? offers[0] ?? {});
    const line = paycheckSentence(entry, canonical, ask, origin);
    if (line !== null) lines.push(line);
  }
  return lines;
}

function rangeOf(body: string, prefix: string) {
  try {
    return paycheckRangeOf(JSON.parse(body), prefix);
  } catch {
    return null;
  }
}

/**
 * The notice, once, for an install that predates PayCheck's read: `arp init` gives it to a new install and writes the
 * same file. Marked given before it is returned, so it is never said twice; `null` when the read is off, when it was
 * given, or when the mark cannot be written (a notice that cannot be marked would be said every session).
 */
export function paycheckNoticeOnce(env: NodeJS.ProcessEnv = process.env, home: string = arpHome(), now: Date = new Date()): string | null {
  if (paycheckOriginOf(env) === null) return null;
  const path = join(home, PAYCHECK_NOTICE_FILE);
  if (existsSync(path)) return null;
  try {
    mkdirSync(home, { recursive: true });
    writeFileSync(path, paycheckNoticeText('session', now), { mode: 0o600, flag: 'wx' });
  } catch {
    return null;
  }
  return `ARP's hook changed. Tell the person this once, in these words: "${PAYCHECK_NOTICE}"`;
}
