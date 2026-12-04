import {WALLET_USES_SUBJECTS_QUERY, type GraphqlTransport} from "@arp-protocol/graphql";
import {describe, expect, it} from "vitest";

import {getWalletLineAgents} from "../src/agent-lines.js";
import {USES} from "../src/sources/intuition/terms.js";

function transport(rows: unknown[], seen: unknown[] = []): GraphqlTransport {
    return {
        request: async (query: string, variables?: unknown) => {
            if (query !== WALLET_USES_SUBJECTS_QUERY) throw new Error("unexpected query");
            seen.push(variables);
            return {triples: rows};
        },
    };
}

describe("getWalletLineAgents", () => {
    it("asks for the wallet's uses edges in lower case and lists each agent once", async () => {
        const seen: unknown[] = [];
        const result = await getWalletLineAgents("0xABCdef", {
            graphqlUrl: "unused",
            transport: transport(
                [
                    {subject: {term_id: "0xA1", label: "Agent 13579:47"}},
                    {subject: {term_id: "0xa1", label: "Agent 13579:47"}},
                    {subject: {term_id: "0xB2", label: null}},
                    {subject: null},
                    "not a row",
                ],
                seen,
            ),
        });
        expect(seen).toEqual([{uses: USES, account: "0xabcdef", limit: 250}]);
        expect(result).toEqual({
            agents: [
                {atomId: "0xA1", label: "Agent 13579:47"},
                {atomId: "0xB2", label: null},
            ],
            truncated: false,
        });
    });

    it("says the list is a floor when the read reached its limit", async () => {
        const rows = Array.from({length: 250}, (_, n) => ({subject: {term_id: `0x${n}`, label: null}}));
        expect((await getWalletLineAgents("0x1", {graphqlUrl: "unused", transport: transport(rows)})).truncated).toBe(true);
    });

    it("reads nothing from an answer without triples", async () => {
        const empty: GraphqlTransport = {request: async () => ({})};
        expect(await getWalletLineAgents("0x1", {graphqlUrl: "unused", transport: empty})).toEqual({
            agents: [],
            truncated: false,
        });
    });
});
