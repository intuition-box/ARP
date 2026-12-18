/** Task 171: a seller's published list of its own wallets, read, and each wallet's activity in USDC on Base beside it.
 *  Reads only; holds no key.
 *
 *      bun run scripts/measure/declared-wallets.ts [--list https://apibase.pro/policy/test-wallets.json]
 *
 *  Fetches the list (`{"wallets": [{"address", "label", "listed_since"}]}`, the shape APIbase publishes) and keeps it whole
 *  in the output, so the reading can be checked against the list as it was. For each wallet: transactions sent (its
 *  nonce), its USDC balance, and its first and last USDC transfer in and out on Base, from every `Transfer` log since the
 *  USDC contract's first block, read in {@link SPAN}-block calls with every wallet in one topic filter. Run it with
 *  `ARP_X402_LOGS_RPC_8453=https://base.gateway.tenderly.co`: `https://base-rpc.publicnode.com` serves logs from about
 *  block 58,500,000 (2026-11-17) only, and asks for a token before that. A wallet with no
 *  transfer and no transaction is a label, not a payer (Phoenix, dev.to, 2026-12-09). Writes
 *  `data/measurements/declared-wallets-<UTC date>T<HHMM>.json`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { createPublicClient, erc20Abi, getAddress, http, pad, type Address, type Hex } from 'viem';

import { FUNDING_LOGS_RPC } from '../../packages/protocol/src/x402-funding.ts';

const arg = (name: string, fallback: string) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? fallback : (process.argv[at + 1] ?? fallback);
};
const NETWORK = 'eip155:8453';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address;
/** The first Base block where USDC's address holds code: bisection of `eth_getCode` at https://base.gateway.tenderly.co, 2026-12-18. */
const USDC_FIRST_BLOCK = BigInt(arg('--from', '2797221'));
/** 10,000 blocks a call: the most `https://base.gateway.tenderly.co` serves without a key, and it keeps Base's history. */
const SPAN = BigInt(arg('--span', '10000'));
const CONCURRENCY = Number(arg('--concurrency', '2'));
const listUrl = arg('--list', 'https://apibase.pro/policy/test-wallets.json');
const rpc = process.env['ARP_X402_LOGS_RPC_8453']?.trim() || (FUNDING_LOGS_RPC[NETWORK] as string); // in the table
const client = createPublicClient({ transport: http(rpc, { retryCount: 10, retryDelay: 2_000 }) });
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef' as Hex;

type Listed = { address: string; label: string; listed_since?: string };
const response = await fetch(listUrl);
if (!response.ok) throw new Error(`${listUrl} answered ${response.status}`);
const list = (await response.json()) as { wallets?: Listed[] }; // validated just below
if (!Array.isArray(list.wallets) || list.wallets.length === 0) throw new Error(`${listUrl} lists no wallets`);
const wallets = list.wallets.map((one) => ({ ...one, address: getAddress(one.address) }));
const topics = wallets.map((one) => pad(one.address.toLowerCase() as Hex));

type Seen = { block: number; tx: Hex; counterparty: Address; value: string };
type Activity = { first_in: Seen | null; last_in: Seen | null; first_out: Seen | null; last_out: Seen | null; transfers_in: number; transfers_out: number };
const activity = new Map<string, Activity>(
  wallets.map((one) => [one.address.toLowerCase(), { first_in: null, last_in: null, first_out: null, last_out: null, transfers_in: 0, transfers_out: 0 }]),
);

const head = await client.getBlockNumber();
type Log = { blockNumber: Hex; logIndex: Hex; transactionHash: Hex; topics: Hex[]; data: Hex };
const chunks: { start: bigint; end: bigint; side: 'out' | 'in' }[] = [];
for (let start = USDC_FIRST_BLOCK; start <= head; start += SPAN) {
  const end = start + SPAN - 1n > head ? head : start + SPAN - 1n;
  chunks.push({ start, end, side: 'out' }, { start, end, side: 'in' });
}
const found: { side: 'out' | 'in'; log: Log }[] = [];
let next = 0;
async function worker(): Promise<void> {
  while (next < chunks.length) {
    const { start, end, side } = chunks[next++] as (typeof chunks)[number]; // next < length just checked
    const filter = side === 'out' ? [TRANSFER_TOPIC, topics] : [TRANSFER_TOPIC, null, topics];
    const logs = (await client.request({
      method: 'eth_getLogs',
      params: [{ address: USDC, topics: filter, fromBlock: `0x${start.toString(16)}`, toBlock: `0x${end.toString(16)}` }],
    })) as Log[]; // eth_getLogs' documented shape
    for (const log of logs) found.push({ side, log });
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
found.sort((x, y) => Number(BigInt(x.log.blockNumber) - BigInt(y.log.blockNumber)) || Number(BigInt(x.log.logIndex) - BigInt(y.log.logIndex)));
for (const { side, log } of found) {
  const from = getAddress(`0x${(log.topics[1] as Hex).slice(26)}`);
  const to = getAddress(`0x${(log.topics[2] as Hex).slice(26)}`);
  const entry = activity.get((side === 'out' ? from : to).toLowerCase());
  if (entry === undefined) continue;
  const seen: Seen = { block: Number(BigInt(log.blockNumber)), tx: log.transactionHash, counterparty: side === 'out' ? to : from, value: BigInt(log.data).toString() };
  if (side === 'out') {
    entry.first_out ??= seen;
    entry.last_out = seen;
    entry.transfers_out += 1;
  } else {
    entry.first_in ??= seen;
    entry.last_in = seen;
    entry.transfers_in += 1;
  }
}

const timeOf = new Map<number, string>();
async function at(block: number | undefined): Promise<string | null> {
  if (block === undefined) return null;
  if (!timeOf.has(block)) timeOf.set(block, new Date(Number((await client.getBlock({ blockNumber: BigInt(block) })).timestamp) * 1000).toISOString());
  return timeOf.get(block) ?? null;
}

const rows = [];
for (const one of wallets) {
  const seen = activity.get(one.address.toLowerCase()) as Activity; // every wallet was seeded above
  const nonce = await client.getTransactionCount({ address: one.address });
  const balance = await client.readContract({ address: USDC, abi: erc20Abi, functionName: 'balanceOf', args: [one.address] });
  const firsts = [seen.first_in?.block, seen.first_out?.block].filter((b): b is number => b !== undefined);
  rows.push({
    ...one,
    transactions_sent: nonce,
    usdc_balance: balance.toString(),
    first_usdc_activity: firsts.length === 0 ? null : await at(Math.min(...firsts)),
    first_in: seen.first_in === null ? null : { ...seen.first_in, at: await at(seen.first_in.block) },
    first_out: seen.first_out === null ? null : { ...seen.first_out, at: await at(seen.first_out.block) },
    last_out: seen.last_out === null ? null : { ...seen.last_out, at: await at(seen.last_out.block) },
    transfers_in: seen.transfers_in,
    transfers_out: seen.transfers_out,
    no_activity: nonce === 0 && seen.transfers_in === 0 && seen.transfers_out === 0,
  });
}

const result = {
  measured_at: new Date().toISOString(),
  script: 'scripts/measure/declared-wallets.ts',
  list_url: listUrl,
  list,
  network: NETWORK,
  asset: USDC,
  rpc,
  blocks: { from: Number(USDC_FIRST_BLOCK), to: Number(head), span: Number(SPAN) },
  wallets: rows.length,
  with_no_activity: rows.filter((row) => row.no_activity).length,
  never_sent_usdc: rows.filter((row) => row.transfers_out === 0).length,
  never_received_usdc: rows.filter((row) => row.transfers_in === 0).length,
  rows,
};
const stamp = result.measured_at.slice(0, 16).replace(/[-:]/g, '').replace(/^(\d{8})/, (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`);
mkdirSync('data/measurements', { recursive: true });
const out = `data/measurements/declared-wallets-${stamp}.json`;
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ ...result, list: undefined, rows: rows.map((row) => ({ address: row.address, label: row.label, sent: row.transactions_sent, in: row.transfers_in, out: row.transfers_out, first: row.first_usdc_activity, last_out: row.last_out?.at ?? null })) }, null, 2));
console.log(out);
