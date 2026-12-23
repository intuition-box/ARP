/**
 * Whether a skill's atom id recorded on testnet 13579 is the id mainnet 1155 gives the same listing (task 197, ADR
 * `0234`). Reads `calculateAtomId` on each chain's MultiVault for the data `/list-tool` writes; sends nothing.
 *
 *      bun run scripts/measure/catalogue-ids-across-chains.ts [count]     # default 25 rows, spread over the catalogue
 */
import { createPublicClient, http, parseAbi, type Hex } from 'viem';

import deployment1155 from '../../data/deployments/1155.json';
import deployment13579 from '../../data/deployments/13579.json';
import catalogue from '../../data/catalogue/skills-13579.json';
import { atomDataForUri } from '../../packages/protocol/src/declare/multivault.ts';
import { toolAtomUri } from '../../packages/protocol/src/declare/tool-thing.ts';

const abi = parseAbi(['function calculateAtomId(bytes data) pure returns (bytes32)']);
const chains = [deployment13579, deployment1155].map((record) => ({
  id: record.chain.chainId,
  multiVault: record.intuition.multiVault as Hex, // a deployment record's address
  client: createPublicClient({ transport: http(record.chain.rpcUrl) }),
}));

const rows = (catalogue.skills as { url: string; atom?: string }[]).filter((row) => typeof row.atom === 'string');
const count = Math.min(Number(process.argv[2] ?? 25), rows.length);
const step = Math.max(1, Math.floor(rows.length / count));
const sample = rows.filter((_, index) => index % step === 0).slice(0, count);

let same = 0;
const differ: string[] = [];
for (const row of sample) {
  const data = atomDataForUri(toolAtomUri(row.url));
  const ids = await Promise.all(chains.map((chain) => chain.client.readContract({ address: chain.multiVault, abi, functionName: 'calculateAtomId', args: [data] })));
  if (ids.every((id) => id.toLowerCase() === row.atom?.toLowerCase())) same += 1;
  else differ.push(`${row.url} recorded ${row.atom} read ${ids.join(' ')}`);
}
console.log(JSON.stringify({ measuredAt: new Date().toISOString(), chains: chains.map((c) => c.id), catalogueRows: rows.length, sampled: sample.length, sameOnBoth: same, differ }, null, 2));
