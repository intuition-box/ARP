/** Turn the dated contents measurement into the file the skill page bundles (task 96; task 112 for keys and skipped).
 *
 *      bun run scripts/build/build-skill-contents.ts data/measurements/skill-contents-<stamp>.json
 *
 *  Reads one run of `scripts/measure/skill-contents.ts` and writes `apps/web/src/data/skill-contents.json`,
 *  keyed by the skill atom's label like `skill-paths.json`. A skill whose files were not read gets no
 *  entry, so the page says "not read" rather than "none found". Each quoted line is cut to 120
 *  characters for the bundle; the page links every match to its line at the commit instead.
 */
import {readFileSync, writeFileSync} from "node:fs";

import {skillContentsFile, type SkillContentsRow} from "../../packages/protocol/src/skill-catalogue-files.ts";

const path = process.argv[2];
if (path === undefined) {
    console.error("pass the measurement: data/measurements/skill-contents-<stamp>.json");
    process.exit(1);
}

const measured = JSON.parse(readFileSync(path, "utf8")) as {measuredAt: string; rows: SkillContentsRow[]}; // a file the measurement wrote
const out = skillContentsFile(measured, path);
writeFileSync("apps/web/src/data/skill-contents.json", `${JSON.stringify(out)}\n`);
console.log(`${Object.keys(out.skills).length} skills written to apps/web/src/data/skill-contents.json`);
