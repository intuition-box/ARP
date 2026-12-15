/** Task 167, ADR `0218`: the funding figures of the main x402 feed's records, checkable by hand, and the rail test run
 *  once on a labelled exchange wallet and on the busiest USDC sender of a recent window. Reads only; holds no key.
 *
 *      bun run scripts/measure/x402-funding-live.ts [--feed apps/web/public/feeds/x402-outcomes.json] [--exchange 0x…]
 *
 *  For each record: the settlement, the payer's inflows in the 30 days before it, the one the rules call its funding
 *  (the last at or before the payment), and its funder's fan-out in the hour before (rule 7). Then the rail test on
 *  `--exchange`, a comma-separated list (default the five addresses tagged "Coinbase 14", "25", "35", "36" and "42" on
 *  basescan.org's `accounts/label/coinbase` page, read 2026-12-15) and on the address that sent USDC to the most distinct addresses
 *  in the last 1,200 blocks. Writes `data/measurements/x402-funding-<UTC date>T<HHMM>.json` and prints it.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { getAddress, type Address } from 'viem';

import {
  FUNDING_LOGS_RPC,
  FUNDING_LOGS_SPAN,
  FUNDING_LOOKBACK_SECONDS,
  isRail,
  RAIL_MIN_DESTINATIONS,
  RAIL_WINDOW_SECONDS,
  readFundingInputs,
  x402FundingReads,
} from '../../packages/protocol/src/x402-funding.ts';
import type { X402Feed } from '../../packages/protocol/src/x402-feed.ts';

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};
const feedPath = arg('--feed', 'apps/web/public/feeds/x402-outcomes.json');
const COINBASE_TAGGED: Record<string, string> = {
  '0x20FE51A9229EEf2cF8Ad9E89d91CAb9312cF3b7A': 'Coinbase 14',
  '0x6dcBCe46a8B494c885D0e7b6817d2b519dF64467': 'Coinbase 25',
  '0x1985EA6E9c68E1C272d8209f3B478AC2Fdb25c87': 'Coinbase 35',
  '0xB4807865A786E9E9E26E6A9610F2078e7fc507fB': 'Coinbase 36',
  '0x40EbC1Ac8d4Fedd2E144b75fe9C0420BE82750c6': 'Coinbase 42',
};
const exchanges = arg('--exchange', Object.keys(COINBASE_TAGGED).join(','))
  .split(',')
  .map((one) => getAddress(one.trim()));
const NETWORK = 'eip155:8453';
const rpc = process.env['ARP_X402_LOGS_RPC_8453']?.trim() || (FUNDING_LOGS_RPC[NETWORK] as string); // in the table
const reads = x402FundingReads(rpc);
const feed = JSON.parse(readFileSync(feedPath, 'utf8')) as X402Feed; // this repo's own feed file
const head = await reads.getBlockNumber();
const records = feed.records.filter(
  (record) => record.network === NETWORK && record.payee_check !== 'unchecked',
);
const asset = (records[0]?.asset ?? '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913') as Address;
const windowBlocks = BigInt(RAIL_WINDOW_SECONDS / 2);

const inputs = await readFundingInputs({
  network: NETWORK,
  asset,
  records,
  payees: [...new Set(records.map((record) => getAddress(record.pay_to)))],
  reads,
  head,
  span: FUNDING_LOGS_SPAN,
});

/** Distinct destinations of `who`'s transfers in the rail window ending at `block`. */
async function fanOut(
  who: Address,
  block: bigint,
): Promise<{ transfers: number; destinations: number }> {
  const out = await reads.getTransfers({
    asset,
    from: who,
    fromBlock: block - windowBlocks,
    toBlock: block,
  });
  return {
    transfers: out.length,
    destinations: new Set(out.map((one) => one.to.toLowerCase())).size,
  };
}

const payments = [];
for (const payment of inputs.payments) {
  const inflows = (inputs.transfers.get(payment.payer.toLowerCase())?.inflows ?? []).filter(
    (inflow) =>
      inflow.at >= payment.at - FUNDING_LOOKBACK_SECONDS &&
      (inflow.block < payment.block ||
        (inflow.block === payment.block && inflow.logIndex <= payment.logIndex)),
  );
  const funding = inflows.at(-1) ?? null;
  payments.push({
    settlement_tx: payment.tx,
    block: payment.block.toString(),
    payer: payment.payer,
    pay_to: payment.payTo,
    amount: payment.amount.toString(),
    inflows_in_lookback: inflows.map((inflow) => ({
      tx: inflow.tx,
      block: inflow.block.toString(),
      from: inflow.from,
      value: inflow.value.toString(),
    })),
    funding:
      funding === null
        ? null
        : {
            tx: funding.tx,
            from: funding.from,
            value: funding.value.toString(),
            seconds_before: payment.at - funding.at,
          },
    funder_fan_out: funding === null ? null : await fanOut(funding.from, funding.block),
    funder_is_rail: funding === null ? null : inputs.rails.has(funding.from.toLowerCase()),
  });
}

// The busiest sender: who sent USDC to the most distinct addresses over the last 1,200 blocks, in spans of 300.
const senders = new Map<string, Set<string>>();
for (let low = head - 1200n; low < head; low += 300n) {
  for (const one of await reads.getTransfers({ asset, fromBlock: low, toBlock: low + 299n })) {
    const set = senders.get(one.from) ?? new Set<string>();
    set.add(one.to.toLowerCase());
    senders.set(one.from, set);
  }
}
const busiest = [...senders].sort((a, b) => b[1].size - a[1].size)[0];
const exchangeRuns = [];
for (const exchange of exchanges) {
  const fan = await fanOut(exchange, head);
  const day = await reads.getTransfers({
    asset,
    from: exchange,
    fromBlock: head - 43_200n,
    toBlock: head,
  });
  exchangeRuns.push({
    address: exchange,
    source: `basescan.org/accounts/label/coinbase, tag "${COINBASE_TAGGED[exchange] ?? 'given with --exchange'}", read 2026-12-15`,
    window_ending_at_head: fan,
    rail: isRail(fan.destinations),
    usdc_transfers_out_last_43200_blocks: day.length,
  });
}
const busiestFan = busiest === undefined ? null : await fanOut(getAddress(busiest[0]), head);

const result = {
  measured_at: new Date().toISOString(),
  script: 'scripts/measure/x402-funding-live.ts',
  rpc,
  network: NETWORK,
  head: head.toString(),
  feed: { path: feedPath, generated_at: feed.generated_at, records_counted: records.length },
  rule: {
    lookback_seconds: FUNDING_LOOKBACK_SECONDS,
    rail_window_seconds: RAIL_WINDOW_SECONDS,
    rail_min_destinations: RAIL_MIN_DESTINATIONS,
  },
  payments,
  funding_by_endpoint: Object.fromEntries(
    Object.entries(feed.by_endpoint).map(([at, summary]) => [at, summary.funding]),
  ),
  rail_test: {
    exchanges: exchangeRuns,
    busiest_sender_last_1200_blocks:
      busiest === undefined || busiestFan === null
        ? null
        : {
            address: getAddress(busiest[0]),
            destinations_in_1200_blocks: busiest[1].size,
            window_ending_at_head: busiestFan,
            rail: isRail(busiestFan.destinations),
          },
  },
};
const stamp = new Date()
  .toISOString()
  .replace(/:\d\d\.\d+Z$/, '')
  .replace(/:/g, '');
mkdirSync('data/measurements', { recursive: true });
const out = `data/measurements/x402-funding-${stamp}.json`;
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
console.log(out);
