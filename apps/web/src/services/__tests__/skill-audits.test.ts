import {describe, expect, it} from "vitest";

import {auditRows, auditsPageOf, fetchSkillAudits, parseSkillAudits} from "../skill-audits";

const AUDIT = {provider: "Snyk", slug: "snyk", status: "fail", riskLevel: "CRITICAL", summary: "Risk: CRITICAL", auditedAt: "2026-12-22T20:25:47.448Z", url: "https://skills.sh/a/b/c/security/snyk"};
const PASS = {...AUDIT, provider: "Socket", slug: "socket", status: "pass", riskLevel: undefined, summary: undefined};

describe("skill-audits (task 193)", () => {
    it("reads the API's answer field by field, dropping a row that does not parse", () => {
        const answer = parseSkillAudits({kind: "read", readAt: "2026-12-23T10:00:00Z", audits: [PASS, AUDIT, {...AUDIT, url: "https://evil.test/x"}, {...AUDIT, status: "maybe"}, null]});
        expect(answer.kind === "read" && answer.audits.map((audit) => audit.provider)).toEqual(["Socket", "Snyk"]);
        expect(auditRows(answer).map((audit) => audit.provider)).toEqual(["Snyk", "Socket"]);
        expect(answer.kind === "read" && answer.audits[0]?.riskLevel).toBeNull();
        expect(parseSkillAudits({kind: "none", readAt: "2026-12-23T10:00:00Z"})).toEqual({kind: "none", readAt: "2026-12-23T10:00:00Z"});
        expect(auditRows({kind: "none", readAt: "2026-12-23T10:00:00Z"})).toEqual([]);
        expect(() => parseSkillAudits(null)).toThrow();
        expect(() => parseSkillAudits({kind: "read", readAt: "x"})).toThrow();
        expect(() => parseSkillAudits({kind: "read", readAt: "2026-12-23T10:00:00Z"})).toThrow();
        expect(auditsPageOf("a/b/c")).toBe("https://skills.sh/a/b/c");
        expect(auditsPageOf("a/b/c d")).toBe("https://skills.sh/a/b/c%20d");
    });

    it("asks the API for one id, and throws on a failure", async () => {
        const asked: string[] = [];
        const ok = (async (url: string | URL | Request) => {
            asked.push(String(url));
            return Response.json({kind: "none", readAt: "2026-12-23T10:00:00Z"});
        }) as typeof fetch; // the one call shape the service makes
        expect((await fetchSkillAudits("https://api.test/", "a/b/c", ok)).kind).toBe("none");
        expect(asked).toEqual(["https://api.test/skill-audits?id=a%2Fb%2Fc"]);
        const down = (async () => new Response("", {status: 502})) as typeof fetch; // as above
        await expect(fetchSkillAudits("https://api.test", "a/b/c", down)).rejects.toThrow("502");
    });
});
