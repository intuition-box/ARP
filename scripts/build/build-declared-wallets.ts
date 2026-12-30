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

import { refreshDeclaredWalletLists, type DeclaredWalletSource } from '../../packages/protocol/src/x402-declared.ts';

const PATH = 'data/catalogue/x402-declared-wallets.json';
const file = JSON.parse(readFileSync(PATH, 'utf8')) as { note: string; lists: DeclaredWalletSource[] }; // this repo's own file
const lists = await refreshDeclaredWalletLists(file.lists, new Date().toISOString().slice(0, 10));
writeFileSync(PATH, `${JSON.stringify({ note: file.note, lists }, null, 2)}\n`);
console.log(lists.map((list) => `${list.seller}: ${list.wallets.length} wallets, version ${list.version ?? 'none'}, read ${list.read_at}`).join('\n'));
