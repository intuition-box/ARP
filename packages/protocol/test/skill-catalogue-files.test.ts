import {describe, expect, it} from "vitest";

import {
    skillCatalogueFile,
    skillContentsFile,
    skillFactsFile,
    skillGoneFile,
    skillNodesFile,
    skillPathsFile,
    skillPinsFile,
    skillRequiresFile,
    skillsRecord,
    type SkillContentsRow,
} from "../src/skill-catalogue-files.js";
import type {SkillContents} from "../src/skill-contents.js";

describe("skillCatalogueFile", () => {
    it("keys each row by its label, unencoded, and names its source", () => {
        const file = skillCatalogueFile(
            {recordedAt: "2026-10-29T12:30:21.574Z", skills: [{repo: "a/b", skill: "c d", atom: "0x01", domain: null}]},
            "data/catalogue/skills-1.json",
        );
        expect(file.skills).toEqual({"github.com/a/b?skill=c d": {atom: "0x01", domain: null}});
        expect(file._recordedAt).toBe("2026-10-29T12:30:21.574Z");
        expect(file._note).toContain("from data/catalogue/skills-1.json — do not edit");
    });
});

describe("skillGoneFile", () => {
    it("keeps every refusal, skips a 200 and a server that did not answer, and dates the file", () => {
        const file = skillGoneFile({
            measuredAt: "2026-11-03T21:10:00Z",
            rows: [
                {repo: "a/b", skill: "x y", status: 404, reason: "gone"},
                {repo: "a/b", skill: "ok", status: 200},
                {repo: "a/b", skill: "down", status: 0},
                {repo: "a/b", skill: "twice", status: 409},
            ],
        });
        expect(file.gone).toEqual({
            "github.com/a/b?skill=x%20y": {status: 404, reason: "gone"},
            "github.com/a/b?skill=twice": {status: 409, reason: ""},
        });
        expect(file._measuredOn).toBe("2026-11-03");
    });
});

describe("skillPathsFile", () => {
    it("takes a located path, the first of identical copies, and none for differing copies", () => {
        const {identical, file} = skillPathsFile({
            measuredAt: "t",
            located: [{repo: "a/b", skill: "one&1", path: "one/SKILL.md"}],
            ambiguous: [
                {repo: "a/b", skill: "same", paths: ["x/SKILL.md", "y/SKILL.md"], sameContent: true},
                {repo: "a/b", skill: "differ", paths: ["p/SKILL.md", "q/SKILL.md"], sameContent: false},
                {repo: "a/b", skill: "empty", paths: [], sameContent: true},
            ],
        });
        expect(identical).toBe(1);
        expect(file.paths).toEqual({"github.com/a/b?skill=one&1": "one/SKILL.md", "github.com/a/b?skill=same": "x/SKILL.md"});
    });
});

describe("skillContentsFile", () => {
    const contents = (over: Partial<SkillContents> = {}): SkillContents => ({
        programs: [],
        packages: [],
        settings: [],
        keys: [],
        scripts: [],
        fetchAndRun: [{file: "SKILL.md", line: 3, text: "x".repeat(130), kind: "pipe to a shell"}],
        domains: ["example.com"],
        hidden: [],
        bundled: [],
        read: {files: 2, bytes: 10, skipped: [{path: "font.woff2", why: "binary"}, {path: "big.md", why: "too large"}]},
        cut: [],
        ...over,
    });

    it("keeps read rows with a commit, cuts quoted lines at 120 and lists only text files skipped", () => {
        const rows: SkillContentsRow[] = [
            {label: "github.com/a/b?skill=c", status: "read", commit: "abc", contents: contents()},
            {label: "github.com/a/b?skill=unread", status: "unread"},
            {label: "github.com/a/b?skill=nocommit", status: "read", contents: contents()},
        ];
        const file = skillContentsFile({measuredAt: "t", rows}, "data/measurements/m.json");
        expect(Object.keys(file.skills)).toEqual(["github.com/a/b?skill=c"]);
        const entry = file.skills["github.com/a/b?skill=c"] as { // the entry the row above builds
           directory: string; fetchAndRun: {text: string}[]; skipped: {path: string}[]};
        expect(entry.directory).toBe("");
        expect(entry.fetchAndRun[0]?.text).toHaveLength(120);
        expect(entry.fetchAndRun[0]?.text.endsWith("…")).toBe(true);
        expect(entry.skipped.map((file) => file.path)).toEqual(["big.md"]);
        expect(file._note).toContain("from data/measurements/m.json;");
    });
});

describe("skillNodesFile", () => {
    const oasf = [
        {id: 1, name: "root", caption: "Root Skills", parent: null},
        {id: 2, name: "leaf", caption: "Leaf Work", parent: "root"},
        {id: 3, name: "other", caption: "Other", parent: null},
    ];

    it("files each skill at one node, adds every ancestor, and leaves out a name filed twice", () => {
        const file = skillNodesFile(
            oasf,
            [
                {skill: "zeta", oasfId: 2, arpNode: null},
                {skill: "alpha", oasfId: 2, arpNode: "design"},
                {skill: "twice", oasfId: 2, arpNode: null},
                {skill: "twice", oasfId: 3, arpNode: null},
                {skill: "skipped", oasfId: 3, arpNode: null, reviewed: "skip"},
            ],
            {id: 7, name: "testnet"},
        );
        expect(Object.keys(file.skills)).toEqual(["alpha", "zeta"]);
        expect(file.skills["alpha"]).toBe("design");
        expect(file.nodes[0]).toBe("design");
        expect(file.nodes).toHaveLength(4);
        expect(file.chainId).toBe(7);
        expect(file._note).toContain("ARP's testnet tree");
        expect(file._note).toContain("oasf-skill-tags-proposal-7.json");
    });

    it("throws on an id the pin does not hold", () => {
        expect(() => skillNodesFile(oasf, [{skill: "s", oasfId: 9, arpNode: null}], {id: 7, name: "testnet"})).toThrow("OASF id 9");
    });
});

describe("skillFactsFile", () => {
    const own = (text: string) => [{repo: "o/arp", skill: "arp", file: "skills/arp/SKILL.md", text}];

    it("takes skills.sh first, a later file's description next, and ARP's own SKILL.md last", () => {
        const long = `${"word ".repeat(60)}end`;
        const file = skillFactsFile({
            measuredOn: "2026-10-29",
            installs: [
                {repo: "a/b", skill: "c", installs: 12},
                {repo: "a/b", skill: "d", installs: null},
            ],
            domains: [
                {repo: "a/b", skill: "c", description: "short"},
                {repo: "a/b", skill: "d", description: long},
            ],
            files: [
                {repo: "a/b", skill: "c", status: "read", description: "ignored"},
                {repo: "a/b", skill: "late one", status: "read", description: "from its file"},
                {repo: "a/b", skill: "unread", status: "unread", description: "x"},
                {repo: "a/b", skill: "blank", status: "read", description: null},
            ],
            firstParty: own("---\nname: arp\ndescription:  ARP's own. \n---"),
        });
        expect(file.facts["github.com/a/b?skill=c"]).toEqual({description: "short", installs: 12});
        const cut = file.facts["github.com/a/b?skill=d"]?.description ?? "";
        expect(cut.endsWith("…")).toBe(true);
        expect(cut.length).toBeLessThanOrEqual(201);
        expect(cut).not.toContain("end");
        expect(file.facts["github.com/a/b?skill=late%20one"]).toEqual({description: "from its file", installs: null});
        expect(file.facts["github.com/a/b?skill=unread"]).toBeUndefined();
        expect(file.facts["github.com/a/b?skill=blank"]).toBeUndefined();
        expect(file.facts["github.com/o/arp?skill=arp"]).toEqual({description: "ARP's own.", installs: null});
    });

    it("cuts a word longer than the margin mid-word, and throws on a SKILL.md with no description", () => {
        const file = skillFactsFile({measuredOn: "d", installs: [], domains: [{repo: "a/b", skill: "c", description: "x".repeat(300)}], files: [], firstParty: []});
        expect(file.facts["github.com/a/b?skill=c"]?.description).toBe(`${"x".repeat(200)}…`);
        expect(() => skillFactsFile({measuredOn: "d", installs: [], domains: [], files: [], firstParty: own("name: arp")})).toThrow("has no description: line");
    });
});

describe("skillRequiresFile", () => {
    it("records what a read skill needs, copies a moved label's entries, and lists the unfetchable", () => {
        const file = skillRequiresFile({
            measured: {
                measuredAt: "2026-11-04T10:46:00Z",
                rows: [
                    {repo: "w/arp", skill: "arp", status: "read", cli: ["arp"], runs: ["a", "b", "c", "d", "e", "f"], login: {line: 4, text: "API key"}, description: "whole"},
                    {repo: "a/b", skill: "plain one", status: "read"},
                    {repo: "a/b", skill: "unread", status: "unread", cli: ["x"]},
                ],
            },
            ambiguous: [
                {repo: "a/b", skill: "two&x", paths: ["p", "q"], sameContent: false},
                {repo: "a/b", skill: "same", paths: ["p", "q"], sameContent: true},
            ],
            moved: {"github.com/w/arp?skill=arp": "github.com/i/arp?skill=arp", "github.com/n/x?skill=y": "github.com/m/x?skill=y"},
        });
        expect(file.requires["github.com/w/arp?skill=arp"]).toEqual({cli: ["arp"], runs: ["a", "b", "c", "d", "e"], mentions_login: "API key"});
        expect(file.requires["github.com/i/arp?skill=arp"]).toEqual(file.requires["github.com/w/arp?skill=arp"]);
        expect(file.read).toEqual(["github.com/w/arp?skill=arp", "github.com/a/b?skill=plain%20one", "github.com/i/arp?skill=arp"]);
        expect(file.about).toEqual({"github.com/w/arp?skill=arp": "whole", "github.com/i/arp?skill=arp": "whole"});
        expect(file.not_fetchable).toEqual(["github.com/a/b?skill=two%26x"]);
        expect(file._measuredOn).toBe("2026-11-04");
    });

    it("moves a read label with no requirement and no description", () => {
        const file = skillRequiresFile({
            measured: {measuredAt: "d", rows: [{repo: "w/arp", skill: "arp", status: "read"}]},
            ambiguous: [],
            moved: {"github.com/w/arp?skill=arp": "github.com/i/arp?skill=arp"},
        });
        expect(file.read).toEqual(["github.com/w/arp?skill=arp", "github.com/i/arp?skill=arp"]);
        expect(file.requires).toEqual({});
        expect(file.about).toEqual({});
    });
});

describe("skillPinsFile", () => {
    it("carries the catalogue's chain and listing time", () => {
        const file = skillPinsFile({"a/b": {commit: "abc", committedAt: "t"}}, {chainId: 7, recordedAt: "r"});
        expect(file).toMatchObject({chainId: 7, listedAt: "r", repos: {"a/b": {commit: "abc", committedAt: "t"}}});
    });
});

describe("skillsRecord", () => {
    it("joins each measured skill to the tag ARP holds, and names the ones the table abstains on", () => {
        const record = skillsRecord({
            rows: [
                {repo: "a/b", skill: "solidity-audit", description: "Audit Solidity smart contracts for reentrancy"},
                {repo: "a/b", skill: "z z", description: "zz"},
            ],
            held: [
                {term_id: "0xt", term: {triple: {subject: {term_id: "0xs", label: "github.com/a/b?skill=solidity-audit"}, object: {label: "security"}}}},
                {term_id: "0xnone", term: {triple: null}},
                {term_id: "0xnull", term: null},
            ],
            chainId: 7,
            attestor: "0xA",
            recordedAt: "now",
        });
        expect(record.skills[0]).toEqual({
            repo: "a/b",
            skill: "solidity-audit",
            url: "https://github.com/a/b?skill=solidity-audit",
            atom: "0xs",
            domain: "security",
            tagTriple: "0xt",
            untagged: false,
        });
        expect(record.skills[1]).toMatchObject({url: "https://github.com/a/b?skill=z%20z", atom: null, domain: null, tagTriple: null, untagged: true});
        expect(record.counts).toEqual({skills: 2, tagged: 1, untagged: 1, notTaggedButClassifiable: 0});
        expect(record).toMatchObject({chainId: 7, attestor: "0xA", recordedAt: "now"});
    });
});
