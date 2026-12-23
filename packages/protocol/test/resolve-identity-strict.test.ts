import type {GraphqlTransport} from "@arp-protocol/graphql";
import {describe, expect, it} from "vitest";
import {INTUITION_URL} from "./helpers.js";

import {resolveIdentityAtomStrict} from "../src/declare/resolve-subject.js";
import {intuitionSource} from "../src/sources/intuition/index.js";

const REGISTRY = "0xc165a2adc0000000000000000000000000000001";
const AGENT = {chainId: 13579, tokenId: "7", registry: REGISTRY} as const;
const A = `0x${"5b".repeat(32)}`;
const B = `0x${"5c".repeat(32)}`;

/** The `same as` read answers with these subjects, in this order; nothing else is asked. */
function source(subjects: string[], label = "agent") {
    const transport: GraphqlTransport = {
        request: async () => ({
            triples: subjects.map((term_id) => ({subject: {term_id, label, data: null}})),
        }),
    };
    return intuitionSource({graphqlUrl: INTUITION_URL, transport});
}

describe("resolveIdentityAtomStrict", () => {
    it("finds the one atom that claims the identity", async () => {
        expect(await resolveIdentityAtomStrict({agent: AGENT, source: source([A])})).toEqual({
            status: "found",
            atom: A,
        });
    });

    it("answers none when no atom claims it", async () => {
        expect(await resolveIdentityAtomStrict({agent: AGENT, source: source([])})).toEqual({
            status: "none",
        });
    });

    it("refuses to pick when a second atom also claims it through `same as`", async () => {
        const verdict = await resolveIdentityAtomStrict({agent: AGENT, source: source([A, B])});
        expect(verdict.status).toBe("ambiguous");
        expect(verdict.status === "ambiguous" && verdict.reason).toContain(B);
    });

    it.each([
        "caip10:eip155:1155:0xAbCdEf0123456789aBcDeF0123456789AbCdEf01",
        "CAIP10:eip155:13579:0xabcdef0123456789abcdef0123456789abcdef01",
        " caip10:anything",
    ])("refuses an identity atom labelled as an account: %s", async (label) => {
        const verdict = await resolveIdentityAtomStrict({agent: AGENT, source: source([A], label)});
        expect(verdict.status).toBe("ambiguous");
        expect(verdict.status === "ambiguous" && verdict.reason).toContain("labelled as an account");
    });

    it("refuses on the metadata name when the source gives no atom label", async () => {
        const verdict = await resolveIdentityAtomStrict({
            agent: AGENT,
            source: {
                ...source([A]),
                resolveAgent: async () => ({
                    chainId: 13579,
                    tokenId: "7",
                    registry: REGISTRY,
                    caip19: `eip155:13579/erc721:${REGISTRY}/7`,
                    sourceHandle: A,
                    registrationFile: null,
                    owner: null,
                    metadata: {
                        name: "caip10:eip155:1155:0xabcdef0123456789abcdef0123456789abcdef01",
                        description: null,
                        image: null,
                        url: null,
                        isFallback: false,
                    },
                    provenance: {kind: "claim", sourceId: "intuition", origin: A},
                }),
            },
        });
        expect(verdict.status).toBe("ambiguous");
    });
});
