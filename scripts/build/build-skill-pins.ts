/** Pin every catalogued skill repository to the commit it was listed at.
 *
 *      GITHUB_TOKEN=… bun run scripts/build/build-skill-pins.ts            # adds the missing pins
 *      GITHUB_TOKEN=… bun run scripts/build/build-skill-pins.ts --check    # re-derives every pin, writes nothing
 *
 *  Task 61, deliverable A. Reads `data/catalogue/skills-13579.json` and asks GitHub, per repository, for the newest
 *  commit on the default branch at or before its listing time: `GET /repos/{repo}/commits?until=<time>&per_page=1`.
 *  Writes `data/catalogue/skill-pins-13579.json`. The content server serves that commit and nothing else.
 *
 *  A pin held is never moved (task 232, ADR `0253`): moving it changes what is served and what a receipt's digest is
 *  over. A repository with no pin is pinned at its own listing time, the committer date of the first commit that put
 *  it in the catalogue, read from this repository's history. When that is later than the file's `listedAt`, the pin
 *  carries it as its own `listedAt`.
 *
 *  `--check` asks GitHub again for every pin at its listing time and names each one that differs. A difference means
 *  the upstream history was rewritten, or a commit dated before the listing was pushed after it (the file's
 *  `_limits`). Neither is fixed here: a newer version needs a new listing.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

import catalogue from '../../data/catalogue/skills-13579.json';
import { readSkillPins } from '../../packages/protocol/src/skill-catalogue-reads.ts';
import { skillPinsFile, type SkillPin } from '../../packages/protocol/src/skill-catalogue-files.ts';

const CATALOGUE = 'data/catalogue/skills-13579.json';
const OUT = 'data/catalogue/skill-pins-13579.json';
const check = process.argv.includes('--check');
const token = process.env['GITHUB_TOKEN']?.trim();
const fetcher = (input: string, init?: RequestInit) => fetch(input, init);

// The file this script wrote last; its shape is `skillPinsFile`'s.
const held = (JSON.parse(readFileSync(OUT, 'utf8')) as { repos: Record<string, SkillPin> }).repos;
const repos = [...new Set(catalogue.skills.map((row) => row.repo))].sort();

/** The committer date, in UTC, of the first commit whose catalogue names `repo`. */
function listedAt(repo: string): string {
  const out = execFileSync(
    'git',
    ['log', '--reverse', '--format=%cI', `-S"repo": "${repo}"`, '--', CATALOGUE],
    { encoding: 'utf8' },
  );
  const first = out.split('\n').find((line) => line.trim() !== '');
  if (first === undefined) throw new Error(`${repo} is in ${CATALOGUE} but no commit added it`);
  return new Date(first).toISOString();
}

/** One repository's pin at `until`, or the reason there is none. */
async function pinAt(repo: string, until: string): Promise<SkillPin | string> {
  const { pins, failed } = await readSkillPins([repo], until, fetcher, token);
  return pins[repo] ?? failed[0] ?? `${repo}: no answer`;
}

if (check) {
  const moved: string[] = [];
  for (const repo of repos) {
    const pin = held[repo];
    if (pin === undefined) {
      moved.push(`${repo}: no pin`);
      continue;
    }
    const at = pin.listedAt ?? catalogue.recordedAt;
    const now = await pinAt(repo, at);
    if (typeof now === 'string') moved.push(now);
    else if (now.commit !== pin.commit) moved.push(`${repo}: held ${pin.commit}, GitHub answers ${now.commit} at ${at}`);
  }
  if (moved.length > 0) {
    console.error(`${moved.length} of ${repos.length} pins differ from what GitHub answers now:\n  ${moved.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`${OUT} matches: ${repos.length} repositories`);
} else {
  const pins: Record<string, SkillPin> = {};
  const failed: string[] = [];
  const added: string[] = [];
  for (const repo of repos) {
    const pin = held[repo];
    if (pin !== undefined) {
      pins[repo] = pin;
      continue;
    }
    const listed = listedAt(repo);
    const at = listed > catalogue.recordedAt ? listed : catalogue.recordedAt;
    const fresh = await pinAt(repo, at);
    if (typeof fresh === 'string') {
      failed.push(fresh);
      continue;
    }
    pins[repo] = at === catalogue.recordedAt ? fresh : { ...fresh, listedAt: at };
    added.push(`${repo} at ${at}`);
  }
  if (failed.length > 0) {
    console.error(`no pin for ${failed.length} of ${repos.length} repositories:\n  ${failed.join('\n  ')}`);
    process.exit(1);
  }
  writeFileSync(OUT, `${JSON.stringify(skillPinsFile(pins, catalogue), null, 2)}\n`);
  const list = added.length > 0 ? `:\n  ${added.join('\n  ')}` : '';
  console.log(`wrote ${OUT}: ${repos.length} repositories, ${added.length} added${list}`);
}
