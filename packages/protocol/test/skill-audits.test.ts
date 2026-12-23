import {describe, expect, it} from "vitest";

import {
    auditIdOf,
    auditLine,
    auditsFact,
    auditsSentence,
    flaggedAudits,
    parseSkillAudits,
    readSkillAudits,
    type SkillAuditRead,
} from "../src/skill-audits.js";

// skills.sh's answer for vercel-labs/skills/find-skills on 2026-12-23, its Gen Agent Trust Hub summary cut.
const FIND_SKILLS = {
    id: "vercel-labs/skills/find-skills",
    source: "vercel-labs/skills",
    slug: "find-skills",
    audits: [
        {provider: "Gen Agent Trust Hub", slug: "agent-trust-hub", status: "pass", summary: "This skill includes security considerations.", auditedAt: "2026-12-22T20:26:07.906Z", riskLevel: "SAFE", categories: ["COMMAND_EXECUTION"]},
        {provider: "Socket", slug: "socket", status: "pass", summary: "No alerts", auditedAt: "2026-12-16T20:25:53.476Z"},
        {provider: "Snyk", slug: "snyk", status: "fail", summary: "Risk: CRITICAL · 3 issues", auditedAt: "2026-12-22T20:25:47.448905+00:00", riskLevel: "CRITICAL"},
        {provider: "Runlayer", slug: "runlayer", status: "pass", summary: "1 file scanned · No issues", auditedAt: "2026-03-14T07:45:27.566Z", riskLevel: "NONE"},
        {provider: "ZeroLeaks", slug: "zeroleaks", status: "pass", summary: "Score: 93/100 · 2 sections analyzed", auditedAt: "2026-04-16T07:47:59.444Z", riskLevel: "NONE"},
    ],
};
const ID = "vercel-labs/skills/find-skills";
const SNYK = "https://skills.sh/vercel-labs/skills/find-skills/security/snyk";
const now = () => new Date("2026-12-23T10:00:00Z");

const answering = (status: number, body: unknown) => {
    const asked: string[] = [];
    const fetcher = (async (url: string | URL | Request) => {
        asked.push(String(url));
        return new Response(JSON.stringify(body), {status});
    }) as typeof fetch; // a stub of the one call this module makes
    return {asked, fetcher};
};

describe("skills.sh's security audits (task 193)", () => {
    it("names a skill the way skills.sh's route does", () => {
        expect(auditIdOf("vercel-labs/skills", "find-skills")).toBe(ID);
        expect(auditIdOf("https://github.com/vercel-labs/skills/", "find-skills")).toBe(ID);
        expect(auditIdOf("mintlify.com", "mintlify")).toBe("mintlify.com/mintlify");
        expect(auditIdOf("a/b/c", "x")).toBeNull();
        expect(auditIdOf("a/..", "x")).toBeNull();
        expect(auditIdOf("a/b", "x?y")).toBeNull();
        expect(auditIdOf("a/b", "..")).toBeNull();
    });

    it("reads every partner's verdict, dated and linked to its page", () => {
        const audits = parseSkillAudits(FIND_SKILLS, ID);
        expect(audits).toHaveLength(5);
        expect(audits[2]).toEqual({
            provider: "Snyk",
            slug: "snyk",
            status: "fail",
            riskLevel: "CRITICAL",
            summary: "Risk: CRITICAL · 3 issues",
            auditedAt: "2026-12-22T20:25:47.448Z",
            url: SNYK,
        });
        expect(audits[1]?.riskLevel).toBeNull();
    });

    it("leaves out a row that does not parse, and cleans a partner's words", () => {
        const audits = parseSkillAudits(
            {
                audits: [
                    null,
                    {provider: "X", slug: "x", status: "maybe", auditedAt: "2026-01-01"},
                    {provider: "X", slug: "../x", status: "pass", auditedAt: "2026-01-01"},
                    {provider: "X", slug: "x", status: "pass", auditedAt: "never"},
                    {provider: "", slug: "x", status: "pass", auditedAt: "2026-01-01"},
                    {provider: "Y\u001b[31m\nZ", slug: "Y", status: "WARN", summary: "a".repeat(300), auditedAt: "2026-01-01", riskLevel: "high"},
                ],
            },
            ID,
        );
        expect(audits).toHaveLength(1);
        expect(audits[0]?.provider).toBe("Y [31m Z");
        expect(audits[0]?.status).toBe("warn");
        expect(audits[0]?.riskLevel).toBe("HIGH");
        expect(audits[0]?.summary).toHaveLength(200);
        expect(parseSkillAudits(null, ID)).toEqual([]);
        expect(parseSkillAudits({audits: "no"}, ID)).toEqual([]);
    });

    it("asks skills.sh's route, and reads a 404 as none published", async () => {
        const ok = answering(200, FIND_SKILLS);
        const read = await readSkillAudits("vercel-labs/skills", "find-skills", {fetch: ok.fetcher, timeoutMs: 1000, now});
        expect(ok.asked).toEqual([`https://skills.sh/api/v1/skills/audit/${ID}`]);
        expect(read.kind === "read" && read.audits.length).toBe(5);
        const none = answering(404, {error: "not found"});
        expect(await readSkillAudits("a/b", "c", {fetch: none.fetcher, timeoutMs: 1000, now})).toEqual({kind: "none", readAt: "2026-12-23T10:00:00.000Z"});
    });

    it("never throws: a refusal, a dead network or a bad id is a read that failed", async () => {
        const refused = answering(401, {});
        expect(await readSkillAudits("a/b", "c", {fetch: refused.fetcher, timeoutMs: 1000})).toEqual({kind: "failed", detail: "skills.sh answered 401"});
        const dead = (async () => {
            throw new TypeError("fetch failed");
        }) as typeof fetch; // a stub that fails as fetch does
        expect(await readSkillAudits("a/b", "c", {fetch: dead, timeoutMs: 1000, signal: new AbortController().signal})).toEqual({
            kind: "failed",
            detail: "skills.sh did not answer (TypeError)",
        });
        expect(await readSkillAudits("a/b/c", "d", {timeoutMs: 1000})).toEqual({kind: "failed", detail: "not a skills.sh id"});
    });

    it("says what did not pass, fail before warn, and how many passed", () => {
        const audits = parseSkillAudits(FIND_SKILLS, ID);
        const read: SkillAuditRead = {kind: "read", audits, readAt: "2026-12-23T10:00:00.000Z"};
        expect(auditLine(audits[2]!)).toBe(`Snyk: fail, CRITICAL (2026-12-22) ${SNYK}`);
        expect(auditsSentence(read, ID)).toBe(
            [`Security audits of ${ID} on skills.sh (their verdicts, read 2026-12-23):`, `  Snyk: fail, CRITICAL (2026-12-22) ${SNYK}`, "  4 others pass."].join("\n"),
        );
        const warned = [{...audits[1]!, status: "warn" as const}, audits[2]!];
        expect(flaggedAudits(warned).map((audit) => audit.provider)).toEqual(["Snyk", "Socket"]);
        expect(auditsSentence({...read, audits: warned}, "x")).not.toContain("pass.");
        expect(auditsSentence({...read, audits: [audits[1]!]}, "x")).toContain("all 1 pass (Socket).");
        expect(auditsSentence({...read, audits: [audits[1]!, audits[2]!]}, "x")).toContain("1 other pass.");
        expect(auditsSentence({kind: "none", readAt: read.readAt}, "x")).toBe("Security audits of x on skills.sh: none published yet.");
        expect(auditsSentence({kind: "failed", detail: "skills.sh answered 503"}, "x")).toBe("Security audits of x on skills.sh: not read (skills.sh answered 503).");
    });

    it("carries the same read as a JSON fact", () => {
        const audits = parseSkillAudits(FIND_SKILLS, ID);
        expect(auditsFact({kind: "read", audits, readAt: "2026-12-23T10:00:00.000Z"})).toEqual({
            per: "skills.sh",
            on: "2026-12-23",
            did_not_pass: [{by: "Snyk", status: "fail", risk: "CRITICAL", audited_on: "2026-12-22", check: SNYK}],
            passed: ["Gen Agent Trust Hub", "Socket", "Runlayer", "ZeroLeaks"],
        });
        expect(auditsFact({kind: "read", audits: [audits[1]!, {...audits[2]!, riskLevel: null}], readAt: "2026-12-23T10:00:00.000Z"})).toEqual({
            per: "skills.sh",
            on: "2026-12-23",
            did_not_pass: [{by: "Snyk", status: "fail", audited_on: "2026-12-22", check: SNYK}],
            passed: ["Socket"],
        });
        expect(auditsFact({kind: "read", audits: [audits[1]!], readAt: "2026-12-23T10:00:00.000Z"})).toEqual({per: "skills.sh", on: "2026-12-23", passed: ["Socket"]});
        expect(auditsFact({kind: "none", readAt: "2026-12-23T10:00:00.000Z"})).toEqual({per: "skills.sh", on: "2026-12-23", none_published: true});
        expect(auditsFact({kind: "failed", detail: "d"})).toEqual({per: "skills.sh", not_read: "d"});
    });
});
