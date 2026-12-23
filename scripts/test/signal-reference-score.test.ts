import {describe, expect, it} from "bun:test";

import {DomainTree} from "../../packages/protocol/src/domains.ts";
import type {SkillLineRecord} from "../../packages/protocol/src/skill-lines-feed.ts";
import {nearDomains, referenceScore, type ReferenceOptions} from "../measure/signal-reference-score.ts";

const line = (writer: string, outcome: "worked" | "failed" | null, extra: Partial<SkillLineRecord> = {}): SkillLineRecord => ({
    writer,
    agent_atom: `0x${writer.slice(2).padStart(64, "0")}`,
    agent: null,
    account: null,
    signed_request: null,
    domain: null,
    outcome,
    reasons: [],
    needs: [],
    with: [],
    declared_at: null,
    arp_test: false,
    ...extra,
});

const NONE: ReferenceOptions = {domain: null, near: new Set(), canProvide: new Set(), includeArpTest: false};

// The worked examples `docs/34` § 5 prints: a change here is a change there.
describe("the reference normalisation", () => {
    it("is 50 and says it did not move below three wallets", () => {
        const result = referenceScore([line("0xa", "worked"), line("0xb", "worked")], NONE);
        expect(result).toMatchObject({score: 50, moved: false, worked: 0, failed: 0, heard: {worked: 2, failed: 0}});
    });

    it("gives 87.5 for three wallets that say worked, and 12.5 for three that say failed", () => {
        expect(referenceScore(["0xa", "0xb", "0xc"].map((w) => line(w, "worked")), NONE).score).toBe(87.5);
        expect(referenceScore(["0xa", "0xb", "0xc"].map((w) => line(w, "failed")), NONE).score).toBe(12.5);
    });

    it("is 50 when as many wallets say each, and symmetric about it", () => {
        const both = ["0xa", "0xb", "0xc"].flatMap((w) => [line(w, "worked"), line(`${w}f`, "failed")]);
        expect(referenceScore(both, NONE).score).toBe(50);
        const four = [...["0xa", "0xb", "0xc", "0xd"].map((w) => line(w, "worked")), ...["0xe", "0xf", "0x1"].map((w) => line(w, "failed"))];
        expect(referenceScore(four, NONE).score).toBe(56.25);
    });

    it("counts a wallet once per outcome however many lines it writes", () => {
        const repeated = [line("0xa", "worked"), line("0xa", "worked"), line("0xa", "worked"), line("0xb", "worked")];
        expect(referenceScore(repeated, NONE)).toMatchObject({score: 50, moved: false});
    });

    it("leaves ARP's test lines out unless asked", () => {
        const tests = ["0xa", "0xb", "0xc"].map((w) => line(w, "worked", {arp_test: true}));
        expect(referenceScore(tests, NONE).score).toBe(50);
        expect(referenceScore(tests, {...NONE, includeArpTest: true}).score).toBe(87.5);
    });

    it("weighs a near domain at 0.5 and another domain at 0", () => {
        const near = ["0xa", "0xb", "0xc"].map((w) => line(w, "worked", {domain: "video editing"}));
        const options = {...NONE, domain: "video", near: new Set(["video editing"])};
        expect(referenceScore(near, options)).toMatchObject({score: 80, worked: 1.5});
        const elsewhere = ["0xa", "0xb", "0xc"].map((w) => line(w, "worked", {domain: "document"}));
        expect(referenceScore(elsewhere, options).score).toBe(50);
    });

    it("holds a missing key against the skill unless the reader can supply one", () => {
        const keys = ["0xa", "0xb", "0xc"].map((w) => line(w, "failed", {reasons: ["missing-key"]}));
        expect(referenceScore(keys, NONE).score).toBe(12.5);
        expect(referenceScore(keys, {...NONE, canProvide: new Set(["key"])})).toMatchObject({score: 50, failures_that_do_not_apply: 3});
    });

    it("ignores a line with no outcome", () => {
        expect(referenceScore(["0xa", "0xb", "0xc"].map((w) => line(w, null)), NONE).score).toBe(50);
    });
});

describe("nearDomains", () => {
    it("takes the nodes below and above, never the root or the domain itself", () => {
        const tree = DomainTree.from("tool", [
            {tripleId: "0x0", child: "computer vision", parent: "tool", positions: 1, shares: 1n},
            {tripleId: "0x1", child: "video", parent: "computer vision", positions: 1, shares: 1n},
            {tripleId: "0x2", child: "video editing", parent: "video", positions: 1, shares: 1n},
        ]);
        expect([...nearDomains(tree, "video")].sort()).toEqual(["computer vision", "video editing"]);
    });
});
