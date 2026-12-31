/** Task 230: which networks Coinbase's x402 discovery list names, and how much of it a reading of Base leaves out.
 *  Reads only; holds no key, signs nothing.
 *
 *      bun run scripts/measure/x402-networks.ts
 *
 *  Every page of the list (`X402_LISTED_SOURCE`). Per network as the list spells it (`eip155:8453` and `base` are two
 *  spellings of one chain, kept apart): the resources that accept it, the calls of those resources, its distinct
 *  `payTo` and its commonest assets. A resource that accepts several networks counts its calls under each, so the
 *  per-network calls overlap and are not summed. Then the resources that accept neither spelling of Base, which a read
 *  of Base cannot cover, and their calls. The figures are Coinbase's (`l30DaysTotalCalls`), not ARP's.
 *
 *  Writes `data/measurements/x402-networks-<UTC date>T<HHMM>.json`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { X402_LISTED_SOURCE } from '../../packages/protocol/src/x402-observed.ts';

const BASE = new Set(['eip155:8453', 'base']);
type Item = { accepts?: { network?: unknown; asset?: unknown; payTo?: unknown }[]; quality?: { l30DaysTotalCalls?: number } };

const by = new Map<string, { resources: number; calls: number; payees: Set<string>; assets: Map<string, number> }>();
const outside = new Map<string, { resources: number; calls: number }>();
let items = 0;
let total = 0;
let withBase = 0;
let callsAll = 0;
let callsOutside = 0;
for (let at = 0; at < 200; at += 1) {
  const response = await fetch(`${X402_LISTED_SOURCE}?limit=1000&offset=${at * 1000}`, { signal: AbortSignal.timeout(120_000) });
  if (!response.ok) throw new Error(`page ${at}: ${response.status}`);
  const body = (await response.json()) as { items?: Item[]; pagination?: { total?: number } }; // the list's page shape, read field by field
  const got = body.items ?? [];
  total = body.pagination?.total ?? 0;
  for (const item of got) {
    items += 1;
    const calls = item.quality?.l30DaysTotalCalls ?? 0;
    callsAll += calls;
    const networks = new Set<string>();
    for (const accept of item.accepts ?? []) {
      const network = String(accept.network);
      const entry = by.get(network) ?? { resources: 0, calls: 0, payees: new Set<string>(), assets: new Map<string, number>() };
      by.set(network, entry);
      if (!networks.has(network)) {
        entry.resources += 1;
        entry.calls += calls;
        networks.add(network);
      }
      entry.payees.add(String(accept.payTo).toLowerCase());
      entry.assets.set(String(accept.asset), (entry.assets.get(String(accept.asset)) ?? 0) + 1);
    }
    if ([...networks].some((network) => BASE.has(network))) {
      withBase += 1;
      continue;
    }
    callsOutside += calls;
    for (const network of networks) {
      const entry = outside.get(network) ?? { resources: 0, calls: 0 };
      outside.set(network, entry);
      entry.resources += 1;
      entry.calls += calls;
    }
  }
  if (got.length === 0 || (at + 1) * 1000 >= total) break;
}

const now = new Date();
const out = {
  script: 'scripts/measure/x402-networks.ts',
  measured_at: now.toISOString(),
  source: X402_LISTED_SOURCE,
  figures_are: "Coinbase's l30DaysTotalCalls as the list serves them; a resource accepting several networks counts under each",
  items,
  total_stated: total,
  calls_30d: callsAll,
  networks: [...by]
    .map(([network, entry]) => ({
      network,
      resources: entry.resources,
      calls_30d: entry.calls,
      payees: entry.payees.size,
      assets: [...entry.assets].sort((a, b) => b[1] - a[1]).slice(0, 3),
    }))
    .sort((a, b) => b.calls_30d - a.calls_30d),
  without_base: {
    resources: items - withBase,
    calls_30d: callsOutside,
    by_network: [...outside].map(([network, entry]) => ({ network, ...entry })).sort((a, b) => b.calls - a.calls),
  },
};
mkdirSync('data/measurements', { recursive: true });
const file = `data/measurements/x402-networks-${now.toISOString().slice(0, 10)}T${now.toISOString().slice(11, 16).replace(':', '')}.json`;
writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
console.log(`${file}: ${items} resources, ${out.networks.length} networks, ${out.without_base.resources} without Base (${callsOutside} of ${callsAll} calls)`);
