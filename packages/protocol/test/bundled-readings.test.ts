import {describe, expect, it} from "vitest";

import {outsideSignalsFile, pulseReadingsFile, repoFactsFile, type PulseReadingRow, type TrustIndexReading} from "../src/bundled-readings.js";
import {TRUST_INDEX_LICENCE} from "../src/outside-signals.js";

describe("repoFactsFile", () => {
    it("keys each repository by its atom's label and dates the file", () => {
        const file = repoFactsFile({rows: [{slug: "a/b", stars: 3, days: 10, archived: false, gone: false, description: null}]}, "2026-10-29");
        expect(file.facts).toEqual({"github.com/a/b": {stars: 3, days: 10, archived: false, gone: false, description: null}});
        expect(file._measuredOn).toBe("2026-10-29");
    });
});

describe("pulseReadingsFile", () => {
    // Only the fields the builder reads or drops: a SkillPulse has many more.
    const row = (over: Record<string, unknown>) =>
        ({
            label: "github.com/A/B?skill=C",
            source: "a/b",
            skill: "c",
            installs: 5,
            installsText: "5",
            url: "https://skills.sh/a/b/c",
            status: "read",
            listingReadAt: "t",
            path: "SKILL.md",
            requires: {cli: ["x"], description: "long"},
            ...over,
        }) as unknown as PulseReadingRow;

    it("keeps read rows under the lower-cased label, without the search's own fields or the description", () => {
        const file = pulseReadingsFile({measuredAt: "m", rows: [row({}), row({label: "github.com/a/b?skill=gone", status: "absent"})]}, "data/measurements/p.json");
        expect(file.skills).toEqual({"github.com/a/b?skill=c": {path: "SKILL.md", requires: {cli: ["x"], description: null}}});
        expect(file._note).toContain("from data/measurements/p.json;");
        expect(file.by).toBe("scripts/measure/pulse-readings.ts");
    });
});

describe("outsideSignalsFile", () => {
    const trust: TrustIndexReading = {
        measuredAt: "2026-11-10T08:00:00Z",
        revision: "rev",
        scan: "2026-11-09",
        licence: TRUST_INDEX_LICENCE,
        asked: {hosts: ["x.example"]},
        urls: {},
        hosts: {},
    };
    const paths = {liveness: "l.json", issues: "i.json", trust: "t.json"};
    const issue = (number: number) => ({number, state: "open" as const, opened: "2026-11-01"});

    it("joins status and issues per repository, keeps named skills only, and dates each source", () => {
        const file = outsideSignalsFile({
            liveness: {
                measuredAt: "2026-11-10T01:00:00Z",
                rows: [
                    {slug: "A/Gone", archived: false, gone: true},
                    {slug: "a/old", archived: true, gone: false},
                    {slug: "a/live", archived: false, gone: false},
                ],
            },
            issues: {
                measuredAt: "2026-11-10T02:00:00Z",
                rows: [
                    {repo: "a/live", status: "read", total: 9, open: 2, read: [1, 2, 3, 4, 5, 6].map(issue), skillsNamed: {"github.com/a/live?skill=s": [6, 2, 1, 4, 5, 3, 99], "github.com/a/live?skill=none": []}},
                    {repo: "a/plain", status: "read", total: 0, open: 0, read: [], skillsNamed: {}},
                    {repo: "a/unread", status: "unread"},
                ],
            },
            trust,
            paths,
        });
        expect(file.repos["github.com/a/gone"]).toEqual({status: "gone", issues: null});
        expect(file.repos["github.com/a/old"]?.status).toBe("archived");
        expect(file.repos["github.com/a/live"]).toMatchObject({status: "active", perSkill: true, issues: {total: 9, open: 2}});
        expect(file.repos["github.com/a/live"]?.issues?.recent).toHaveLength(5);
        expect(file.repos["github.com/a/plain"]).toEqual({status: null, issues: {total: 0, open: 0, recent: []}});
        expect(file.repos["github.com/a/unread"]).toBeUndefined();
        expect(Object.keys(file.skills)).toEqual(["github.com/a/live?skill=s"]);
        expect(file.skills["github.com/a/live?skill=s"]).toEqual({named: 7, recent: [6, 2, 1, 4, 5].map(issue)});
        expect(file.sources.github).toMatchObject({read: "2026-11-10", issuesRead: "2026-11-10"});
        expect(file.sources.trustIndex).toMatchObject({read: "2026-11-10", scan: "2026-11-09", revision: "rev"});
        expect(file._note).toContain("from l.json, i.json and t.json;");
        expect(file.x402.hostsAsked).toEqual(["x.example"]);
    });

    it("drops a named issue the reading does not hold", () => {
        const file = outsideSignalsFile({
            liveness: {measuredAt: "d", rows: []},
            issues: {measuredAt: "d", rows: [{repo: "a/b", status: "read", total: 1, open: 1, read: [issue(1)], skillsNamed: {"github.com/a/b?skill=s": [7]}}]},
            trust,
            paths,
        });
        expect(file.skills["github.com/a/b?skill=s"]).toEqual({named: 1, recent: []});
    });

    it("refuses a Trust Index read under another licence", () => {
        expect(() => outsideSignalsFile({liveness: {measuredAt: "d", rows: []}, issues: {measuredAt: "d", rows: []}, trust: {...trust, licence: "CC BY-NC"}, paths})).toThrow(
            "t.json was read under CC BY-NC",
        );
    });
});
