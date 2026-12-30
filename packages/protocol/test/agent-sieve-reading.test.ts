import {describe, expect, it} from "vitest";

import {agentSieveCatalogue, latestSieveRows, type SieveRow} from "../src/agent-sieve-reading.js";

const row = (over: Partial<SieveRow>): SieveRow => ({
    chainId: 8453,
    registry: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432",
    tokenId: "1",
    name: "Anchor",
    at: "2026-11-09T20:00:00.000Z",
    rung: 1,
    rungName: "described",
    couldNotSay: false,
    anyLive: false,
    owner: null,
    document: {status: "read", url: "inline", httpStatus: 200},
    proof: null,
    endpoints: [],
    emails: [],
    feedback: null,
    used: null,
    ...over,
});

describe("latestSieveRows", () => {
    it("keeps the last row per agent and skips blank lines", () => {
        const text = [row({tokenId: "1", rung: 0}), row({tokenId: "2"}), row({tokenId: "1", rung: 4})].map((one) => JSON.stringify(one)).join("\n\n");
        expect(latestSieveRows(`${text}\n`).map((one) => [one.tokenId, one.rung])).toEqual([["1", 4], ["2", 1]]);
    });
});

describe("agentSieveCatalogue", () => {
    it("orders by rung then name, keeps live confirmed protocols once, and dates the walk", () => {
        const catalogue = agentSieveCatalogue(
            [
                row({tokenId: "1", name: "Zed", rung: 1, at: "2026-11-09T21:00:00.000Z"}),
                row({tokenId: "2", name: null, rung: 1}),
                row({
                    tokenId: "3",
                    name: "Bolt",
                    rung: 4,
                    at: "2026-11-09T19:00:00.000Z",
                    proof: {url: "https://bolt.example/mcp", code: "speaks", curl: "curl …"},
                    endpoints: [
                        {name: "a", protocol: "mcp", url: "https://bolt.example/mcp", status: "confirmed", code: "speaks"},
                        {name: "b", protocol: "mcp", url: "https://bolt.example/mcp2", status: "confirmed", code: "answers"},
                        {name: "c", protocol: "a2a", url: "https://bolt.example/a2a", status: "confirmed", code: "dead"},
                        {name: "d", protocol: "http", url: "https://bolt.example/x", status: "declared", code: "answers"},
                        {name: "e", protocol: null, url: "https://bolt.example/y", status: "confirmed", code: "answers"},
                    ],
                }),
            ],
            {source: "data/measurements/walk.jsonl", directoryChainId: 13579, directoryChainName: "testnet"},
        );
        expect(catalogue.agents.map((agent) => agent.tokenId)).toEqual(["3", "2", "1"]);
        expect(catalogue.agents[0]).toMatchObject({proofUrl: "https://bolt.example/mcp", kinds: ["mcp"]});
        expect(catalogue.agents[1]?.proofUrl).toBeNull();
        expect(catalogue).toMatchObject({directoryChainId: 13579, source: "data/measurements/walk.jsonl", checkedFrom: "2026-11-09T19:00:00.000Z", checkedTo: "2026-11-09T21:00:00.000Z"});
        expect(catalogue._note).toContain("testnet 13579");
    });

    it("has no dates for an empty walk", () => {
        expect(agentSieveCatalogue([], {source: "x", directoryChainId: 13579, directoryChainName: "testnet"})).toMatchObject({checkedFrom: null, checkedTo: null, agents: []});
    });
});
