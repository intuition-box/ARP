/** Task 175: what is already observed about x402 endpoints without anyone writing a line (ADR `0222`). Reads only;
 *  holds no key, signs nothing.
 *
 *      bun run scripts/measure/x402-observed.ts [--top 10] [--days 30]
 *
 *  Two readings, kept apart because they are two sources:
 *
 *  1. **Coinbase's x402 discovery list** (`DISCOVERY`), every page: each resource's `quality` figures, which are
 *     Coinbase's (`l30DaysTotalCalls`, `l30DaysUniquePayers`), not ARP's. Summarised by call volume, by calls per
 *     payer, and by host. How Coinbase counts them is not stated on the list, so they are quoted, never re-derived.
 *  2. **USDC `Transfer` logs on Base** to the `--top` Base payees with the most calls on that list: transfers, distinct
 *     paying wallets, wallets that paid more than once, the largest payer's share, and volume, over `--days`. A transfer
 *     to a payee is not proof of a call to one endpoint: a payee can serve several endpoints, or take other USDC.
 *
 *  Logs come from `ARP_X402_LOGS_RPC_8453` or PublicNode (`FUNDING_LOGS_RPC`), which keeps about a month of Base logs.
 *  Writes `data/measurements/x402-observed-<UTC date>T<HHMM>.json`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { createPublicClient, getAddress, http, pad, type Address, type Hex } from 'viem';

import { FUNDING_LOGS_RPC, FUNDING_LOGS_SPAN } from '../../packages/protocol/src/x402-funding.ts';

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};
const TOP = Number(arg('--top', '10'));
const DAYS = Number(arg('--days', '30'));
const DISCOVERY = 'https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources';
const PAGE = 1000;
const NETWORK = 'eip155:8453';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address; // a checksummed literal
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef' as Hex; // a hex literal
/** Base produces a block every 2 seconds. */
const BLOCK_SECONDS = 2;

type Accept = { network?: string; asset?: string; payTo?: string; scheme?: string; amount?: string };
type Resource = { resource?: string; accepts?: Accept[]; quality?: { l30DaysTotalCalls?: number; l30DaysUniquePayers?: number } };

// 1. The list, every page.
const resources: Resource[] = [];
let total = Infinity;
for (let offset = 0; offset < total; offset += PAGE) {
  const response = await fetch(`${DISCOVERY}?limit=${PAGE}&offset=${offset}`);
  if (!response.ok) throw new Error(`${DISCOVERY} answered ${response.status} at offset ${offset}`);
  const page = (await response.json()) as { items?: Resource[]; pagination?: { total?: number } }; // the list's documented shape
  const items = page.items ?? [];
  resources.push(...items);
  total = page.pagination?.total ?? 0;
  if (items.length === 0) break;
}

const callsOf = (one: Resource) => one.quality?.l30DaysTotalCalls ?? 0;
const payersOf = (one: Resource) => one.quality?.l30DaysUniquePayers ?? 0;
const called = resources.filter((one) => callsOf(one) > 0);
const bucket = (calls: number) => (calls === 1 ? '1' : calls < 10 ? '2-9' : calls < 100 ? '10-99' : calls < 1000 ? '100-999' : '1000+');
const byVolume: Record<string, { resources: number; calls: number }> = {};
for (const one of called) {
  const entry = (byVolume[bucket(callsOf(one))] ??= { resources: 0, calls: 0 });
  entry.resources += 1;
  entry.calls += callsOf(one);
}
const hostOf = (one: Resource) => {
  try {
    return new URL(one.resource ?? '').host;
  } catch {
    return '';
  }
};
const callsAll = called.reduce((sum, one) => sum + callsOf(one), 0);
const heavy = called.filter((one) => callsOf(one) >= 1000);
const list = {
  source: DISCOVERY,
  figures_are: "Coinbase's quality figures as the list serves them, 30 days to the time each was updated; not re-derived",
  total_listed: total,
  read: resources.length,
  called_in_30_days: called.length,
  calls_in_30_days: callsAll,
  distinct_hosts_called: new Set(called.map(hostOf)).size,
  by_calls: byVolume,
  calls_equal_payers: called.filter((one) => callsOf(one) === payersOf(one)).length,
  with_3_payers_or_more: called.filter((one) => payersOf(one) >= 3).length,
  at_1000_calls_or_more: {
    resources: heavy.length,
    calls: heavy.reduce((sum, one) => sum + callsOf(one), 0),
    over_100_calls_per_payer: heavy.filter((one) => callsOf(one) / Math.max(payersOf(one), 1) > 100).length,
  },
};

// 2. The top Base payees by those calls, read on chain.
// Task 180: what each payee's resources accept (schemes, networks) and the price they ask it, to test whether
// batching, another network or another price explains the list's figures against the transfers.
const payees = new Map<string, { calls: number; payers_listed: number; resources: string[]; schemes: Set<string>; networks: Set<string>; prices: Map<string, number> }>();
for (const one of called) {
  const seen = new Set<string>();
  for (const accept of one.accepts ?? []) {
    if (accept.network !== NETWORK || accept.asset?.toLowerCase() !== USDC.toLowerCase() || accept.payTo === undefined) continue;
    let payee: string;
    try {
      payee = getAddress(accept.payTo);
    } catch {
      continue;
    }
    if (seen.has(payee)) continue;
    seen.add(payee);
    const entry = payees.get(payee) ?? { calls: 0, payers_listed: 0, resources: [], schemes: new Set<string>(), networks: new Set<string>(), prices: new Map<string, number>() };
    entry.calls += callsOf(one);
    entry.payers_listed += payersOf(one);
    entry.resources.push(one.resource ?? '');
    for (const offer of one.accepts ?? []) {
      entry.schemes.add(offer.scheme ?? 'none');
      entry.networks.add(offer.network ?? 'none');
    }
    if (accept.amount !== undefined) entry.prices.set(accept.amount, (entry.prices.get(accept.amount) ?? 0) + 1);
    payees.set(payee, entry);
  }
}
const top = [...payees.entries()].sort((a, b) => b[1].calls - a[1].calls).slice(0, TOP);

const rpc = process.env['ARP_X402_LOGS_RPC_8453']?.trim() || (FUNDING_LOGS_RPC[NETWORK] as string); // in the table
const client = createPublicClient({ transport: http(rpc, { retryCount: 4, retryDelay: 2_000 }) });
const head = await client.getBlockNumber();
const from = head - BigInt(Math.round((DAYS * 86_400) / BLOCK_SECONDS));
type Log = { topics: Hex[]; data: Hex };
/** The logs to one payee over a range, halved until each call stays under the RPC's cap on results (20,000 at PublicNode). */
async function logsTo(payee: string, start: bigint, end: bigint): Promise<Log[]> {
  try {
    return (await client.request({
      method: 'eth_getLogs',
      params: [{ address: USDC, topics: [TRANSFER_TOPIC, null, pad(payee.toLowerCase() as Hex /* a getAddress result, lowercased */)], fromBlock: `0x${start.toString(16)}`, toBlock: `0x${end.toString(16)}` }],
    })) as Log[]; // eth_getLogs' documented shape
  } catch (error) {
    if (end <= start || !String(error).includes('exceeds max results')) throw error;
    const middle = (start + end) / 2n;
    return [...(await logsTo(payee, start, middle)), ...(await logsTo(payee, middle + 1n, end))];
  }
}
const onChain = [];
for (const [payee, listed] of top) {
  const counts = new Map<string, number>();
  let transfers = 0;
  let volume = 0n;
  for (let start = from; start <= head; start += FUNDING_LOGS_SPAN) {
    const end = start + FUNDING_LOGS_SPAN - 1n > head ? head : start + FUNDING_LOGS_SPAN - 1n;
    for (const log of await logsTo(payee, start, end)) {
      const payer = getAddress(`0x${(log.topics[1] as Hex /* a Transfer log has its sender in topic 1 */).slice(26)}`);
      counts.set(payer, (counts.get(payer) ?? 0) + 1);
      transfers += 1;
      volume += BigInt(log.data);
    }
  }
  const largest = Math.max(0, ...counts.values());
  onChain.push({
    payee,
    listed_calls: listed.calls,
    listed_payers: listed.payers_listed,
    listed_resources: listed.resources.length,
    example_resource: listed.resources[0],
    transfers,
    distinct_payers: counts.size,
    payers_more_than_once: [...counts.values()].filter((n) => n > 1).length,
    largest_payer_share: transfers === 0 ? null : Number((largest / transfers).toFixed(3)),
    usdc_volume: volume.toString(),
    schemes: [...listed.schemes].sort(),
    networks: [...listed.networks].sort(),
    prices_asked: Object.fromEntries([...listed.prices.entries()].sort((a, b) => b[1] - a[1])),
    mean_transfer: transfers === 0 ? null : (volume / BigInt(transfers)).toString(),
    listed_calls_per_transfer: transfers === 0 ? null : Number((listed.calls / transfers).toFixed(1)),
    listed_payers_per_chain_payer: counts.size === 0 ? null : Number((listed.payers_listed / counts.size).toFixed(1)),
  });
}

const at = new Date();
const result = {
  measured_at: at.toISOString(),
  script: 'scripts/measure/x402-observed.ts',
  list,
  on_chain: {
    network: NETWORK,
    asset: USDC,
    rpc,
    blocks: { from: Number(from), to: Number(head) },
    days: DAYS,
    caveat: 'a USDC transfer to a payee is not proof of a call to the listed resource: a payee can serve several resources or take other USDC',
    fields: 'prices_asked and mean_transfer are in USDC base units (6 decimals); prices_asked counts resources by the amount they ask this payee; listed_payers is summed over resources, so a wallet paying two counts twice',
    payees: onChain,
  },
};
mkdirSync('data/measurements', { recursive: true });
const file = `data/measurements/x402-observed-${at.toISOString().slice(0, 13)}${at.toISOString().slice(14, 16)}.json`;
writeFileSync(file, `${JSON.stringify(result, null, 1)}\n`);
console.log(JSON.stringify({ list, on_chain: onChain }, null, 1));
console.log(`wrote ${file}`);
