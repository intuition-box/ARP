import {decodeFunctionData, stringToHex, type Hex} from "viem";
import {describe, expect, it} from "vitest";

import {planDomainPath} from "../src/declare/domain-path.js";
import {multiVaultDeclareAbi} from "../src/declare/multivault.js";
import type {PathResult} from "../src/domains.js";
import {IS_A_SUB_DOMAIN_OF} from "../src/sources/intuition/terms.js";
import {atomIdFor, fakeReads} from "./helpers.js";

/** A tree as `parent` links: `pathToRoot` climbs them to `tool`. */
const tree = (parents: Record<string, string>) => ({
    pathToRoot(domain: string): PathResult {
        const path = [domain];
        let cursor = domain;
        while (cursor !== "tool") {
            const parent = parents[cursor];
            if (parent === undefined) return {found: false, reason: "unknown", at: cursor, detail: "no parent"};
            path.push(parent);
            cursor = parent;
        }
        return {found: true, path};
    },
});

const REFERENCE = tree({"pdf manipulation": "document processing", "document processing": "tool", video: "tool"});
const id = (label: string) => atomIdFor(label);
const reads = (existing: string[] = []) =>
    fakeReads({existing: new Set(existing.map((term) => term.toLowerCase())), chainId: 1155, atomCost: 10n, tripleCost: 20n, minDeposit: 1n});

function argsOf(data: Hex): readonly (readonly unknown[])[] {
    // Every call this plan makes is createAtoms or createTriples, whose arguments are all arrays.
    return decodeFunctionData({abi: multiVaultDeclareAbi, data}).args as unknown as readonly (readonly unknown[])[];
}

describe("a domain's path, written on demand (task 204, ADR 0240)", () => {
    it("writes the predicate, the missing ancestor and both edges top down, never the domain's own atom", async () => {
        const plan = await planDomainPath({domain: "pdf manipulation", reference: REFERENCE, local: tree({}), reads: reads([id("tool")])});
        if (plan.status !== "planned") throw new Error(plan.detail);
        expect(plan.calls.map((call) => call.why)).toEqual([
            'the predicate "is a sub-domain of"',
            'the category "document processing"',
            '"document processing" is a sub-domain of "tool"',
            '"pdf manipulation" is a sub-domain of "document processing"',
        ]);
        expect(argsOf(plan.calls[0]!.data)[0]).toEqual([stringToHex("is a sub-domain of")]);
        expect(argsOf(plan.calls[2]!.data)[1]).toEqual([IS_A_SUB_DOMAIN_OF]);
        // cost + minDeposit on each (ADR 0053).
        expect(plan.calls.map((call) => call.value)).toEqual([11n, 11n, 21n, 21n]);
        expect(plan.totalValue).toBe(64n);
        expect(plan.nodes).toEqual(["pdf manipulation", "document processing"]);
        expect(plan.existing).toEqual([]);
    });

    it("stops at the first node this chain's tree reaches, and writes nothing when it reaches the domain", async () => {
        const local = tree({"document processing": "tool"});
        const plan = await planDomainPath({
            domain: "pdf manipulation",
            reference: REFERENCE,
            local,
            reads: reads([id("tool"), id("document processing"), IS_A_SUB_DOMAIN_OF]),
        });
        if (plan.status !== "planned") throw new Error(plan.detail);
        expect(plan.calls.map((call) => call.why)).toEqual(['"pdf manipulation" is a sub-domain of "document processing"']);
        const none = await planDomainPath({domain: "document processing", reference: REFERENCE, local, reads: reads()});
        expect(none).toEqual({status: "planned", calls: [], totalValue: 0n, existing: [], nodes: []});
    });

    it("returns an edge that exists for the caller to back, and does not create it again", async () => {
        const existing = new Set([id("tool"), IS_A_SUB_DOMAIN_OF].map((term) => term.toLowerCase()));
        const r = fakeReads({existing, chainId: 1155, atomCost: 10n, tripleCost: 20n, minDeposit: 1n});
        // The same reader the plan uses, so the edge's id is the one it computes; the set is read live.
        const edge = await r.tripleId(await r.atomId(stringToHex("video")), IS_A_SUB_DOMAIN_OF, await r.atomId(stringToHex("tool")));
        existing.add(edge.toLowerCase());
        const plan = await planDomainPath({domain: "video", reference: REFERENCE, local: tree({}), reads: r});
        if (plan.status !== "planned") throw new Error(plan.detail);
        expect(plan.calls).toEqual([]);
        expect(plan.existing).toEqual([edge]);
    });

    it("refuses a domain the reference tree does not place", async () => {
        const plan = await planDomainPath({domain: "made up", reference: REFERENCE, local: tree({}), reads: reads()});
        expect(plan).toMatchObject({status: "refused", rule: "unknown_domain"});
    });
});
