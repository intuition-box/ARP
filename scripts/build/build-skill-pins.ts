/** Pin every catalogued skill repository to the commit it was listed at.
 *
 *      GITHUB_TOKEN=… bun run scripts/build/build-skill-pins.ts            # writes the file
 *      GITHUB_TOKEN=… bun run scripts/build/build-skill-pins.ts --check    # compares, writes nothing
 *
 *  Task 61, deliverable A. Reads `data/catalogue/skills-13579.json` and asks GitHub, per repository,
 *  for the newest commit on the default branch at or before the catalogue's `recordedAt`:
 *  `GET /repos/{repo}/commits?until=<recordedAt>&per_page=1`. Writes
 *  `data/catalogue/skill-pins-13579.json`. The content server serves that commit and nothing else.
 *
 *  A pin is not refreshed by re-running this: `recordedAt` does not move, so the answer does not
 *  either, unless the repository's history was rewritten — which `--check` exists to notice. A newer
 *  upstream commit is a new version, listed by a new record, never by editing this file.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import catalogue from '../../data/catalogue/skills-13579.json';
import { readSkillPins } from '../../packages/protocol/src/skill-catalogue-reads.ts';
import { skillPinsFile } from '../../packages/protocol/src/skill-catalogue-files.ts';

const OUT = 'data/catalogue/skill-pins-13579.json';
const check = process.argv.includes('--check');

const repos = [...new Set(catalogue.skills.map((row) => row.repo))].sort();
const { pins, failed } = await readSkillPins(
  repos,
  catalogue.recordedAt,
  (input, init) => fetch(input, init),
  process.env['GITHUB_TOKEN']?.trim(),
);

if (failed.length > 0) {
  console.error(
    `no pin for ${failed.length} of ${repos.length} repositories:\n  ${failed.join('\n  ')}`,
  );
  process.exit(1);
}

const text = `${JSON.stringify(skillPinsFile(pins, catalogue), null, 2)}\n`;

if (check) {
  const held = readFileSync(OUT, 'utf8');
  if (held !== text) {
    console.error(`${OUT} differs from what GitHub answers now: a pinned history was rewritten`);
    process.exit(1);
  }
  console.log(`${OUT} matches: ${repos.length} repositories`);
} else {
  writeFileSync(OUT, text);
  console.log(`wrote ${OUT}: ${repos.length} repositories pinned at or before ${catalogue.recordedAt}`);
}
