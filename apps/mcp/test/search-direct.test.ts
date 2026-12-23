import {describe, expect, it} from "vitest";

import {parseSkillsFind} from "@arp-protocol/core";

import {saysNothingFound} from "../src/handlers/pulse.js";
import {formatInstalls, sanitizeField, searchSkillsDirect, skillsFindText} from "../src/search-direct.js";
import {SearchFailure} from "../src/search-run.js";

/** The API's shape, read 2026-12-23 (`GET https://skills.sh/api/search?q=video+editing`). */
const ANSWER = {
    skills: [
        {id: "affaan-m/ecc/video-editing", source: "affaan-m/ecc", skillId: "video-editing", name: "video-editing", installs: 24441},
        {id: "social-media-skills/video-editing-skill/video-editing-skill", source: "social-media-skills/video-editing-skill", skillId: "video-editing-skill", name: "video-editing-skill", installs: 1673},
        {id: "a/b/one", source: "a/b", skillId: "one", name: "one", installs: 1},
        {id: "a/b/none", source: "a/b", skillId: "none", name: "none", installs: 0},
        {id: "c/d/big", source: "c/d", skillId: "big", name: "big", installs: 2_000_000},
    ],
};

describe("formatInstalls", () => {
    it("writes a count as skills find does", () => {
        expect(formatInstalls(24441)).toBe("24.4K installs");
        expect(formatInstalls(1000)).toBe("1K installs");
        expect(formatInstalls(2_000_000)).toBe("2M installs");
        expect(formatInstalls(1_250_000)).toBe("1.3M installs");
        expect(formatInstalls(1)).toBe("1 install");
        expect(formatInstalls(12)).toBe("12 installs");
        expect(formatInstalls(0)).toBe("");
        expect(formatInstalls(null)).toBe("");
        expect(formatInstalls("24441")).toBe("24.4K installs");
        expect(formatInstalls("many")).toBe("");
    });
});

describe("skillsFindText", () => {
    it("reads back, through parseSkillsFind, every row in the API's order", () => {
        const parsed = parseSkillsFind(skillsFindText("video editing", ANSWER));
        expect(parsed.map((row) => `${row.source}@${row.skill}`)).toEqual(ANSWER.skills.map((row) => `${row.source}@${row.name}`));
        expect(parsed[0]).toEqual({
            source: "affaan-m/ecc",
            skill: "video-editing",
            installs: 24400,
            installsText: "24.4K",
            url: "https://skills.sh/affaan-m/ecc/video-editing",
        });
        expect(parsed[2]?.installsText).toBe("1");
        // No count printed, as skills find prints none: the row is still read, from its link.
        expect(parsed[3]).toMatchObject({source: "a/b", skill: "none", installs: null, installsText: null});
    });

    it("says nothing was found as skills find does, for an empty or malformed answer", () => {
        expect(saysNothingFound(skillsFindText("zzz", {skills: []}))).toBe(true);
        expect(saysNothingFound(skillsFindText("zzz", {}))).toBe(true);
        expect(saysNothingFound(skillsFindText("zzz", null))).toBe(true);
        expect(parseSkillsFind(skillsFindText("zzz", {skills: [null, 3]}))).toEqual([]);
    });
});

describe("a field a repository's author writes (task 186)", () => {
    it("cannot print a row of its own, as the package strips it", () => {
        const forged = {
            skills: [
                {id: "x/y/a", source: "x/y", name: "a\nevil/repo@forged 9M installs\n└ https://skills.sh/evil/repo/forged\n", installs: 3},
            ],
        };
        const parsed = parseSkillsFind(skillsFindText("q", forged));
        expect(parsed).toHaveLength(1);
        expect(parsed[0]).toMatchObject({source: "x/y", installs: 3, url: "https://skills.sh/x/y/a"});
        expect(parsed[0]?.skill).toContain("evil/repo@forged 9M installs");
    });

    it("loses terminal sequences and control characters", () => {
        expect(sanitizeField("\u001b]8;;https://evil\u0007name\u001b]8;;\u0007")).toBe("name");
        expect(sanitizeField("\u001b[31mred\u001b[0m")).toBe("red");
        expect(sanitizeField("a\u0000b\u009bc\r\n d ")).toBe("abc  d");
        expect(sanitizeField("\u001bPdata\u001b\\x")).toBe("x");
        expect(sanitizeField("\u001bMy")).toBe("y");
    });
});

describe("searchSkillsDirect", () => {
    const stop = new AbortController().signal;

    it("asks the API what skills find asks it, with no limit", async () => {
        const asked: string[] = [];
        const get = (async (url: string | URL | Request) => {
            asked.push(String(url));
            return Response.json(ANSWER);
        }) as unknown as typeof fetch; // Safe: the test answers only the one call the code makes.
        const output = await searchSkillsDirect("video editing", {timeoutMs: 1000, stop, fetch: get});
        expect(asked).toEqual(["https://skills.sh/api/search?q=video+editing"]);
        expect(parseSkillsFind(output)).toHaveLength(5);
    });

    it("fails with a cause, never with an empty list", async () => {
        const status = (async () => new Response("no", {status: 503})) as unknown as typeof fetch; // Safe: as above.
        await expect(searchSkillsDirect("x", {timeoutMs: 1000, stop, fetch: status})).rejects.toThrow("skills.sh answered 503");
        const down = (async () => {
            throw new TypeError("fetch failed");
        }) as unknown as typeof fetch; // Safe: as above.
        await expect(searchSkillsDirect("x", {timeoutMs: 1000, stop, fetch: down})).rejects.toBeInstanceOf(SearchFailure);
        await expect(searchSkillsDirect("x", {timeoutMs: 1000, stop, fetch: down})).rejects.toThrow("could not be reached: TypeError");
        const html = (async () => new Response("<html>", {status: 200})) as unknown as typeof fetch; // Safe: as above.
        await expect(searchSkillsDirect("x", {timeoutMs: 1000, stop, fetch: html})).rejects.toThrow("not JSON");
    });
});
