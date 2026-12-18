/** Refresh ARP's dated copy of each seller's published wallet list (task 171). Reads only; holds no key.
 *
 *      bun run scripts/build/build-declared-wallets.ts
 *
 *  For every list in `data/catalogue/x402-declared-wallets.json`, fetches its `source` and rewrites its `wallets`,
 *  `version` and `read_at` (today, UTC). `seller` and `hosts` are ARP's, set by hand when a list is added. A list whose
 *  source does not answer, or answers with something `parseDeclaredWalletList` refuses, stops the run before anything
 *  is written, so the file never holds half a refresh.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { parseDeclaredWalletList, type DeclaredWalletList } from '../../packages/protocol/src/x402-declared.ts';

const PATH = 'data/catalogue/x402-declared-wallets.json';
const file = JSON.parse(readFileSync(PATH, 'utf8')) as { note: string; lists: { seller: string; hosts: string[]; source: string }[] }; // this repo's own file
const today = new Date().toISOString().slice(0, 10);
const lists: DeclaredWalletList[] = [];
for (const entry of file.lists) {
  const response = await fetch(entry.source);
  if (!response.ok) throw new Error(`${entry.source} answered ${response.status}`);
  const body = (await response.json()) as { version?: unknown; wallets?: unknown }; // parsed and checked just below
  const list = parseDeclaredWalletList({ seller: entry.seller, hosts: entry.hosts, source: entry.source, version: body.version ?? null, read_at: today, wallets: body.wallets });
  if (list === null) throw new Error(`${entry.source} is not a wallet list this build reads`);
  lists.push(list);
}
writeFileSync(PATH, `${JSON.stringify({ note: file.note, lists }, null, 2)}\n`);
console.log(lists.map((list) => `${list.seller}: ${list.wallets.length} wallets, version ${list.version ?? 'none'}, read ${list.read_at}`).join('\n'));
