/** Build `apps/web/src/data/skill-paths.json`: where each skill's SKILL.md sits inside its repository.
 *
 *      bun run scripts/build/build-skill-paths.ts
 *
 *  Reads one committed measurement, writes one file. No network.
 *
 *  The path is not a function of `(repo, skill)`: `scripts/measure/skill-layouts.ts` found 19
 *  layouts across the 31 repositories, and 8 of them use more than one. So the skill page cannot
 *  build the URL of a SKILL.md, it has to look it up, and this is the table it looks it up in.
 *
 *  Two kinds of entry are kept, the same two `packages/protocol/src/content-path.ts` serves:
 *  a skill with exactly one file, and a skill whose several files are byte-identical (the first is
 *  taken, which asserts nothing since the bytes are the same). A skill whose files differ, and a
 *  skill whose file is not in the repository, get no entry, and the page says it has none rather
 *  than reading somebody else's file under its name.
 */
import {writeFileSync} from "node:fs";

import layouts from "../../data/measurements/skill-layouts-2026-10-29T2200.json";
import {skillPathsFile} from "../../packages/protocol/src/skill-catalogue-files.ts";

const {identical, file: out} = skillPathsFile(layouts);

const path = "apps/web/src/data/skill-paths.json";
writeFileSync(path, `${JSON.stringify(out)}\n`);
console.log(`${layouts.located.length} located, ${identical} with identical copies, ${Object.keys(out.paths).length} in all`);
console.log(`written to ${path}`);
