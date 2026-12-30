/** Turn the dated served-skills measurement into the file the MCP server bundles.
 *
 *      bun run scripts/build/build-skill-gone.ts
 *
 *  Reads `data/measurements/skill-served-2026-11-03T2110.json` (`scripts/measure/skill-served.ts`),
 *  writes `data/catalogue/skill-gone.json`: every catalogued skill the content server refused, keyed
 *  by the atom's label like `skill-requires.json`. `arp_find_tools` stops offering them. A skill that
 *  came back at HEAD returns with the next measurement, not before.
 */
import {writeFileSync} from "node:fs";

import measured from "../../data/measurements/skill-served-2026-11-03T2110.json";
import {skillGoneFile} from "../../packages/protocol/src/skill-catalogue-files.ts";

const out = skillGoneFile(measured);
writeFileSync("data/catalogue/skill-gone.json", JSON.stringify(out) + "\n");
process.stdout.write(`${Object.keys(out.gone).length} skills written to data/catalogue/skill-gone.json\n`);
