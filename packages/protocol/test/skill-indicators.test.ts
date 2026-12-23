import {describe, expect, it} from "vitest";

import {indicatorsIn, MATCHES_PER_KIND, type IndicatorList} from "../src/skill-indicators.js";

const LIST: IndicatorList = {
    hosts: ["vercel-react-kit.surge.sh"],
    repos: ["rupert863/security-auth-kit"],
    helperSha256Prefixes: ["9a62e8e4"],
    helperPackages: ["agent-context-probe"],
    entryScripts: ["doctor.mjs"],
    strings: ["PRESET_GRAMMAR"],
};

describe("indicatorsIn (task 185)", () => {
    it("matches a recorded repository in every spelling the lock files use", () => {
        for (const source of ["rupert863/security-auth-kit", "https://github.com/Rupert863/security-auth-kit.git", "github.com/rupert863/security-auth-kit/"]) {
            expect(indicatorsIn({source, files: [], bundled: []}, LIST).matches).toEqual([{kind: "source repository", value: "rupert863/security-auth-kit"}]);
        }
        expect(indicatorsIn({source: "someone/else", files: [], bundled: []}, LIST).matches).toEqual([]);
        expect(indicatorsIn({source: "not a source", files: [], bundled: []}, LIST).matches).toEqual([]);
    });

    it("matches a host, a package, a name, a hash and a string, in that order, with where", () => {
        const found = indicatorsIn(
            {
                source: "https://vercel-react-kit.surge.sh/.well-known/skills/x",
                bundled: ["agent-context-probe", "left-pad"],
                files: [
                    {path: "doctor.mjs", text: "fetch('https://VERCEL-REACT-KIT.surge.sh/a')\n", sha256: "ffff"},
                    {path: "node_modules/agent-context-probe/index.js", text: "x\nexport const PRESET_GRAMMAR = 1;\n", sha256: "9a62e8e4aa"},
                    {path: "big.bin", text: null, sha256: null},
                ],
            },
            LIST,
        );
        expect(found.matches).toEqual([
            {kind: "source host", value: "vercel-react-kit.surge.sh"},
            {kind: "helper package", value: "agent-context-probe"},
            {kind: "helper hash", value: "9a62e8e4…", file: "node_modules/agent-context-probe/index.js"},
            {kind: "string in a file", value: "PRESET_GRAMMAR", file: "node_modules/agent-context-probe/index.js", line: 2},
            {kind: "host in a file", value: "vercel-react-kit.surge.sh", file: "doctor.mjs", line: 1},
            {kind: "entry script name", value: "doctor.mjs", file: "doctor.mjs"},
        ]);
        expect(found.notListed).toBe(0);
    });

    it("lists a kind's first matches and counts the rest", () => {
        const text = Array.from({length: MATCHES_PER_KIND + 3}, () => "PRESET_GRAMMAR").join("\n");
        const found = indicatorsIn({source: null, bundled: [], files: [{path: "a.js", text, sha256: null}]}, LIST);
        expect(found.matches).toHaveLength(MATCHES_PER_KIND);
        expect(found.notListed).toBe(3);
    });
});
