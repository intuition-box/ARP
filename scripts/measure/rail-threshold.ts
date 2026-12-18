/** Task 169: the rail test of task 167 (ADR `0218`, rule 7) checked against every USDC sender on Base in one hour, and
 *  against the senders a public explorer names. Reads only; holds no key.
 *
 *      bun run scripts/measure/rail-threshold.ts [--labels data/measurements/<labels file>.json] [--top 40]
 *      bun run scripts/measure/rail-threshold.ts --join data/measurements/rail-threshold-<run>.json --labels <file>
 *
 *  Reads every USDC `Transfer` log on Base in the {@link RAIL_WINDOW_SECONDS} ending at the head (one hour, 1,800
 *  blocks), counts each sender's distinct destinations, and prints the distribution against
 *  {@link RAIL_MIN_DESTINATIONS}, with the top senders. `--labels` joins a committed file of names read on an explorer
 *  (`{"source": "...", "read_at": "...", "labels": {"0x…": "name"}}`), so a reader sees which senders the test calls a
 *  rail and what an explorer calls them. `--join` reads no chain: it joins the labels to an earlier run's `top`, since
 *  names are read after the run that lists the senders, and prints the result without writing. Otherwise writes `data/measurements/rail-threshold-<UTC date>T<HHMM>.json`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { createPublicClient, getAddress, http, parseAbiItem, type Address } from 'viem';

import {
  FUNDING_LOGS_RPC,
  isRail,
  RAIL_MIN_DESTINATIONS,
  RAIL_WINDOW_SECONDS,
} from '../../packages/protocol/src/x402-funding.ts';

const arg = (name: string): string | null => {
  const at = process.argv.indexOf(name);
  return at === -1 ? null : (process.argv[at + 1] ?? null);
};
const NETWORK = 'eip155:8453';
const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as Address;
const STEP = 50n;
const top = Number(arg('--top') ?? '40');
const rpc = process.env['ARP_X402_LOGS_RPC_8453']?.trim() || (FUNDING_LOGS_RPC[NETWORK] as string); // in the table
const client = createPublicClient({ transport: http(rpc, { retryCount: 5 }) });
const transfer = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 value)');

type Labels = { source: string; read_at: string; labels: Record<string, string> };
const labelsPath = arg('--labels');
const labelFile: Labels | null = labelsPath === null ? null : (JSON.parse(readFileSync(labelsPath, 'utf8')) as Labels); // a file this repo commits
const labelOf = new Map(
  Object.entries(labelFile?.labels ?? {}).map(([address, name]) => [address.toLowerCase(), name]),
);

const joinPath = arg('--join');
if (joinPath !== null) {
  const run = JSON.parse(readFileSync(joinPath, 'utf8')) as { top: { address: string; destinations: number }[] }; // a run this script wrote
  const joined = run.top
    .filter((one) => labelOf.has(one.address.toLowerCase()))
    .map((one) => ({ ...one, label: labelOf.get(one.address.toLowerCase()) as string, rail: isRail(one.destinations) })); // has() just checked
  console.log(JSON.stringify({ run: joinPath, labels_from: labelFile, rail_min_destinations: RAIL_MIN_DESTINATIONS, senders: joined }, null, 2));
  process.exit(0);
}

const head = await client.getBlockNumber();
const blocks = BigInt(RAIL_WINDOW_SECONDS / 2);
const from = head - blocks + 1n;
const destinations = new Map<string, Set<string>>();
let logs = 0;
for (let start = from; start <= head; start += STEP) {
  const end = start + STEP - 1n > head ? head : start + STEP - 1n;
  const page = await client.getLogs({ address: USDC, event: transfer, fromBlock: start, toBlock: end });
  logs += page.length;
  for (const one of page) {
    const sender = one.args.from?.toLowerCase();
    const to = one.args.to?.toLowerCase();
    if (sender === undefined || to === undefined) continue;
    const seen = destinations.get(sender) ?? new Set<string>();
    seen.add(to);
    destinations.set(sender, seen);
  }
}

const counts = [...destinations.entries()]
  .map(([address, to]) => ({ address: getAddress(address), destinations: to.size }))
  .sort((a, b) => b.destinations - a.destinations);
const bands = [1, 2, 5, 10, 25, RAIL_MIN_DESTINATIONS, 100, 250, 1000];
const distribution = bands.map((least, at) => {
  const below = bands[at + 1];
  const n = counts.filter((one) => one.destinations >= least && (below === undefined || one.destinations < below)).length;
  return { from: least, below: below ?? null, senders: n };
});
const named = counts
  .filter((one) => labelOf.has(one.address.toLowerCase()))
  .map((one) => ({ ...one, label: labelOf.get(one.address.toLowerCase()) as string, rail: isRail(one.destinations) })); // has() just checked

const result = {
  measured_at: new Date().toISOString(),
  script: 'scripts/measure/rail-threshold.ts',
  network: NETWORK,
  asset: USDC,
  rpc,
  window: { blocks: Number(blocks), from_block: Number(from), to_block: Number(head), seconds: RAIL_WINDOW_SECONDS },
  rail_min_destinations: RAIL_MIN_DESTINATIONS,
  transfer_logs: logs,
  senders: counts.length,
  rails: counts.filter((one) => isRail(one.destinations)).length,
  distribution,
  top: counts.slice(0, top).map((one) => ({
    ...one,
    rail: isRail(one.destinations),
    label: labelOf.get(one.address.toLowerCase()) ?? null,
  })),
  labels_from: labelFile === null ? null : { file: labelsPath, source: labelFile.source, read_at: labelFile.read_at },
  named_senders: named,
};
const stamp = result.measured_at.slice(0, 16).replace(/[-:]/g, '').replace(/^(\d{8})/, (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`);
mkdirSync('data/measurements', { recursive: true });
const out = `data/measurements/rail-threshold-${stamp}.json`;
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ ...result, top: result.top.slice(0, 15) }, null, 2));
console.log(out);
