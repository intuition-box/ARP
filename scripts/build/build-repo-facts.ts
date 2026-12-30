/** Build `apps/web/src/data/repo-facts.json` — the signals a reader uses to judge a repository.
 *
 *      bun run scripts/build/build-repo-facts.ts
 *
 *  Reads a committed measurement, writes one file. No network, no chain, nothing to sign.
 *
 *  ## What is here and what each one is worth
 *
 *  ```
 *  archived     the owner's own declaration that it is over. Binary and authoritative.
 *  pushed       days since the last push. Decays on its own, which no popularity count does.
 *  stars        human interest in READING it. Free to give, and they never fall.
 *  ```
 *
 *  Only the first two are strong enough to be a verdict, which is why `record-maintained.ts` writes
 *  `archived` and a 404 to the chain and leaves the rest off it (`docs/20`). Stars are here because
 *  a reader asked for a confidence marker and stars are one — a weak one, and the file says so
 *  rather than the screen.
 *
 *  Measured 2026-10-29 and the two disagree, which is the useful part: `obra/superpowers` carries
 *  307,944 stars and `101-skills/superpowers` carries 0, while both were pushed within two months.
 *
 *  ## Keyed by the repository atom's label
 *
 *  `github.com/owner/repo`, so a page looks a signal up with the string the chain already gave it:
 *  directly for a repository's own atom, and through its `source` edge for a skill's.
 */
import { writeFileSync } from 'node:fs';

import liveness from '../../data/measurements/repo-liveness-2026-10-29T2000.json';
import { repoFactsFile } from '../../packages/protocol/src/bundled-readings.ts';

const out = repoFactsFile(liveness, '2026-10-29');

const path = 'apps/web/src/data/repo-facts.json';
writeFileSync(path, `${JSON.stringify(out, null, 0)}\n`);
console.log(`${Object.keys(out.facts).length} repositories`);
console.log(`written to ${path}`);
