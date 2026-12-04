/** `GET /stats`: what the service paid for and how it answered, per UTC day, for the last 30 days
 *  (task 149, ADR `0204`). Reads and spends nothing.
 *
 *  **What was paid comes from the ledger**, the one record of it (`docs/02`: one canonical source per
 *  datum), so it reaches back over the ledger's whole history and needs no second write. **How each
 *  spending route answered** is in no ledger: a refusal spends nothing and writes nothing there. So
 *  those are counted here, as `<route> <status>` and the refusal's `rule` when the answer names one —
 *  a closed word of this service's own code, never a caller's text. No address, agent, URL, payment or
 *  nonce is in either half.
 */
import { DailyCounts, lastDays, STATS_DAYS, statsResponse } from '@arp-protocol/core/node';
import { utcDay } from '@arp-protocol/core';

import type { SponsorLedger } from '../ledger.ts';

/** The routes that spend, whose answers are counted. */
export const COUNTED_ROUTES = ['/gas', '/mint-gas', '/identity', '/deposit', '/list-tool', '/propose-category', '/line'] as const;

/** `<route without its slash> <status>[ <rule>]`, every part from this service's own code. */
const OUTCOME = /^(gas|mint-gas|identity|deposit|list-tool|propose-category|line) [1-5][0-9]{2}( [a-z][a-z0-9-]{0,39})?$/;
const RULE = /^[a-z][a-z0-9-]{0,39}$/;

export function sponsorCounts(file: string | null, now?: () => number): DailyCounts {
  return new DailyCounts({ isName: (name) => OUTCOME.test(name), file, ...(now ? { now } : {}) });
}

export function isCountedRoute(path: string): boolean {
  return (COUNTED_ROUTES as readonly string[]).includes(path);
}

/** Count one answer of a spending route: its status, and its `rule` when the body names one. */
export async function countOutcome(counts: DailyCounts, path: string, response: Response): Promise<void> {
  let rule: string | null = null;
  try {
    const body: unknown = await response.clone().json();
    const named = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)['rule'] : undefined;
    if (typeof named === 'string' && RULE.test(named)) rule = named;
  } catch {
    rule = null; // an answer that is not JSON is counted by its status alone
  }
  counts.add(`${path.slice(1)} ${response.status}${rule === null ? '' : ` ${rule}`}`);
}

export function sponsorStats(ledger: SponsorLedger, counts: DailyCounts, chainId: number, now: number): Response {
  const answers = new Map(counts.rows(STATS_DAYS).map((row) => [row.day, row.counts]));
  return statsResponse({
    service: 'sponsor',
    chainId,
    at: new Date(now).toISOString(),
    days: lastDays(now, STATS_DAYS).map((day) => ({
      day,
      paid: ledger.spentOn(utcDay(Date.parse(day))),
      answered: answers.get(day) ?? {},
    })),
    answered_since: counts.since,
    answered_kept: counts.kept,
    about: {
      paid: 'from the ledger, its whole history: per kind, `transactions` not reverted (a pending one counts, as it does against the budget) and `writes`, one per request that paid',
      answered: `each spending route's answers as "<route> <status>[ <rule>]", counted since answered_since, ${counts.kept === 'file' ? 'in a file on the volume' : 'in memory: a restart starts them again'}`,
      holds: 'counts per UTC day only: no address, agent, URL, payment, nonce or IP (ADR 0204)',
    },
  });
}
