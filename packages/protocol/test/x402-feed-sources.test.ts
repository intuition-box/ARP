import {createServer, type Server} from "node:http";
import type {AddressInfo} from "node:net";

import {getAddress, toFunctionSelector, type Address} from "viem";
import {afterAll, beforeAll, describe, expect, it} from "vitest";

import {agentRegistryReads, erc8004AgentKeys, sponsorLineRequests, x402OffersOfEndpoint, type AgentRegistryReads} from "../src/x402-feed-sources.js";

const OWNER = getAddress("0x28D99C806850024a753E9604554D5279f1baF284");
const WALLET = getAddress("0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42");
const ZERO = "0x0000000000000000000000000000000000000000" as Address; // the registry's "no wallet"
const USDC = getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913");

/** A node's revert with no data: `isContractRevert` reads its message. */
const revert = () => new Error("execution reverted");

const registry = (over: Partial<AgentRegistryReads> = {}): AgentRegistryReads & {asked: bigint[]} => {
    const asked: bigint[] = [];
    return {
        asked,
        ownerOf: async (id) => {
            asked.push(id);
            return OWNER;
        },
        getAgentWallet: async () => WALLET,
        ...over,
    };
};

describe("erc8004AgentKeys", () => {
    it("reads the owner and the agentWallet of an agent labelled for its chain", async () => {
        const reads = registry();
        expect(await erc8004AgentKeys(13579, reads)({atomId: "0x01", label: "Agent 13579:12"})).toEqual({owner: OWNER, agentWallet: WALLET});
        expect(reads.asked).toEqual([12n]);
    });

    it("has no keys for another chain's agent, an unlabelled subject, or a label that is not an agent", async () => {
        const reads = registry();
        const keys = erc8004AgentKeys(13579, reads);
        expect(await keys({atomId: "0x01", label: "Agent 1155:12"})).toBeNull();
        expect(await keys({atomId: "0x01", label: null})).toBeNull();
        expect(await keys({atomId: "0x01", label: "caip10:eip155:1155:0x28D9"})).toBeNull();
        expect(reads.asked).toEqual([]);
    });

    it("reads a revert as none: no owner is no keys, no wallet or the zero address is a null agentWallet", async () => {
        expect(await erc8004AgentKeys(13579, registry({ownerOf: () => Promise.reject(revert())}))({atomId: "0x01", label: "Agent 13579:3"})).toBeNull();
        expect(await erc8004AgentKeys(13579, registry({getAgentWallet: () => Promise.reject(revert())}))({atomId: "0x01", label: "Agent 13579:3"})).toEqual({owner: OWNER, agentWallet: null});
        expect(await erc8004AgentKeys(13579, registry({getAgentWallet: async () => ZERO}))({atomId: "0x01", label: "Agent 13579:3"})).toEqual({owner: OWNER, agentWallet: null});
    });

    it("throws an outage rather than reading it as none", async () => {
        await expect(erc8004AgentKeys(13579, registry({ownerOf: () => Promise.reject(new Error("fetch failed"))}))({atomId: "0x01", label: "Agent 13579:3"})).rejects.toThrow("fetch failed");
    });
});

describe("agentRegistryReads", () => {
    const REGISTRY = getAddress("0x8004a169fb4a3325136eb29fa0ceb6d2e539a432");
    const OWNER_OF = toFunctionSelector("ownerOf(uint256)");
    const AGENT_WALLET = toFunctionSelector("getAgentWallet(uint256)");
    const word = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}`;
    let server: Server;
    let url = "";
    const calls: {to: string; data: string}[] = [];
    beforeAll(async () => {
        server = createServer((request, response) => {
            let body = "";
            request.on("data", (chunk: Buffer) => (body += chunk.toString()));
            request.on("end", () => {
                const call = JSON.parse(body) as {id: number; method: string; params: [{to: string; data: string}]}; // JSON-RPC's shape
                const {to, data} = call.params[0];
                calls.push({to, data});
                const id = BigInt(`0x${data.slice(10)}`);
                response.setHeader("content-type", "application/json");
                if (id === 7n) {
                    response.end(JSON.stringify({jsonrpc: "2.0", id: call.id, error: {code: -32000, message: "execution reverted"}}));
                    return;
                }
                response.end(JSON.stringify({jsonrpc: "2.0", id: call.id, result: word(data.startsWith(OWNER_OF) ? OWNER : WALLET)}));
            });
        });
        await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; // listening on a TCP port
    });
    afterAll(() => server.close());

    it("calls ownerOf and getAgentWallet on the registry and decodes each address", async () => {
        const reads = agentRegistryReads(url, REGISTRY.toLowerCase() as Address); // the lowercase spelling, to see it checksummed
        expect(await reads.ownerOf(12n)).toBe(OWNER);
        expect(await reads.getAgentWallet(12n)).toBe(WALLET);
        expect(calls.map((one) => one.to.toLowerCase())).toEqual([REGISTRY.toLowerCase(), REGISTRY.toLowerCase()]);
        expect(calls.map((one) => one.data.slice(0, 10))).toEqual([OWNER_OF, AGENT_WALLET]);
    });

    it("gives erc8004AgentKeys a revert it reads as none", async () => {
        expect(await erc8004AgentKeys(13579, agentRegistryReads(url, REGISTRY))({atomId: "0x01", label: "Agent 13579:7"})).toBeNull();
        expect(await erc8004AgentKeys(13579, agentRegistryReads(url, REGISTRY))({atomId: "0x01", label: "Agent 13579:12"})).toEqual({owner: OWNER, agentWallet: WALLET});
    });
});

describe("sponsorLineRequests", () => {
    const answering = (status: number, body: unknown = {}) => {
        const urls: string[] = [];
        const fetcher = async (url: string) => {
            urls.push(url);
            return new Response(JSON.stringify(body), {status});
        };
        return {urls, fetcher};
    };

    it("asks GET /line-request by payment and by a refused level's id, under the origin given", async () => {
        const {urls, fetcher} = answering(200, {signature: "0xab"});
        const requests = sponsorLineRequests("https://sponsor.example/ ", fetcher);
        expect(requests.source).toBe("https://sponsor.example/line-request");
        expect(await requests.read("eip155:8453/tx/0x1 2")).toEqual({signature: "0xab"});
        expect(await requests.readRefused?.("0xff")).toEqual({signature: "0xab"});
        expect(urls).toEqual([
            "https://sponsor.example/line-request?payment=eip155%3A8453%2Ftx%2F0x1%202",
            "https://sponsor.example/line-request?line=0xff",
        ]);
    });

    it("reads a 404 as none kept, and throws any other refusal", async () => {
        expect(await sponsorLineRequests("https://sponsor.example", answering(404).fetcher).read("x")).toBeNull();
        await expect(sponsorLineRequests("https://sponsor.example", answering(503).fetcher).read("x")).rejects.toThrow("answered 503");
    });
});

describe("x402OffersOfEndpoint", () => {
    const v1 = {x402Version: 1, accepts: [{scheme: "exact", network: "base", asset: USDC, payTo: WALLET, maxAmountRequired: "20000"}]};

    it("keeps a 402's offers, dated, from one unpaid GET that follows no redirect", async () => {
        const inits: (RequestInit | undefined)[] = [];
        const read = x402OffersOfEndpoint(async (_url, init) => {
            inits.push(init);
            return new Response(JSON.stringify(v1), {status: 402});
        }, () => 1_766_000_000_500);
        const reading = await read("https://seller.example/x");
        expect(reading?.at).toBe(1_766_000_000);
        expect(reading?.offers).toEqual([expect.objectContaining({scheme: "exact", network: "eip155:8453", payTo: WALLET, amount: "20000"})]);
        expect(inits[0]?.redirect).toBe("manual");
    });

    it("gives null for an answer that is not a 402, and asks nothing of a URL that is not https", async () => {
        let asked = 0;
        const read = x402OffersOfEndpoint(async () => {
            asked += 1;
            return new Response("ok", {status: 200});
        });
        expect(await read("https://seller.example/x")).toBeNull();
        await expect(read("http://127.0.0.1/x")).rejects.toThrow("not an https URL");
        expect(asked).toBe(1);
    });
});
