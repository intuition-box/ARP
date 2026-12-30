/** Build data/catalogue/skill-nodes-13579.json, the hook's local copy of the tree (task 84, ADR `0155`).
 *
 *      bun run scripts/build/build-skill-nodes.ts            # write
 *      bun run scripts/build/build-skill-nodes.ts --check    # exit 1 if the committed file differs
 *
 *  From data/catalogue/oasf-skill-tags-proposal-13579.json, rows not reviewed out: each skill's node (`design`
 *  for an ARP design row, else its OASF caption, normalised), and every node with its OASF ancestors, which is
 *  what task 79 wrote on testnet 13579. A skill name filed at two nodes is left out.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import { skillNodesFile, type OasfNode, type OasfTagRow } from '../../packages/protocol/src/skill-catalogue-files.ts';

const PATH = 'data/catalogue/skill-nodes-13579.json';
const oasf = (JSON.parse(readFileSync('data/catalogue/oasf-1.1.0-skills.json', 'utf8')) as { skills: OasfNode[] }).skills; // the pinned taxonomy
const rows = (JSON.parse(readFileSync('data/catalogue/oasf-skill-tags-proposal-13579.json', 'utf8')) as { skills: OasfTagRow[] }).skills; // the reviewed proposal
const doc = skillNodesFile(oasf, rows, { id: 13579, name: 'testnet' });
const skills = doc.skills;
const text = JSON.stringify(doc, null, 1);
if (process.argv.includes('--check')) {
  if (readFileSync(PATH, 'utf8') !== text) {
    console.error(`${PATH} differs from what the proposal builds: run without --check`);
    process.exit(1);
  }
  console.log(`${PATH} matches (${doc.nodes.length} nodes, ${Object.keys(skills).length} skills)`);
} else {
  writeFileSync(PATH, text);
  console.log(`${PATH}: ${doc.nodes.length} nodes, ${Object.keys(skills).length} skills`);
}
export {};
