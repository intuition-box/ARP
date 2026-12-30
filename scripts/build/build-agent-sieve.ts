/** Turn the directory's sieve reading into the file the web app and the MCP server bundle (task 87).
 *
 *      bun run scripts/build/build-agent-sieve.ts data/measurements/agent-sieve-directory-<stamp>.jsonl
 *
 *  Reads one run of `scripts/measure/agent-sieve.ts --population directory` and writes
 *  `data/catalogue/agent-sieve-13579.json`: every agent in ARP's directory on testnet 13579 with its
 *  rung, whether a failure left it undecided, and the URL that proves it. `/agents` and
 *  `arp_find_agents` order by it, with its date. It replaces task 82's `agents-reachable.json`: the
 *  "reachable" agents are the ones at rung 3 or above.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { agentSieveCatalogue, latestSieveRows } from '../../packages/protocol/src/agent-sieve-reading.ts';

const path = process.argv[2];
if (path === undefined) {
  console.error('pass the directory sieve file: data/measurements/agent-sieve-directory-<stamp>.jsonl');
  process.exit(1);
}

const rows = latestSieveRows(readFileSync(path, 'utf8'));
const out = agentSieveCatalogue(rows, { source: path, directoryChainId: 13579, directoryChainName: 'testnet' });
writeFileSync('data/catalogue/agent-sieve-13579.json', `${JSON.stringify(out, null, 2)}\n`);
const count = (rung: number) => out.agents.filter((agent) => agent.rung === rung).length;
console.log(`${rows.length} agents: ${[0, 1, 2, 3, 4, 5].map((rung) => `${rung}:${count(rung)}`).join(' ')}`);
