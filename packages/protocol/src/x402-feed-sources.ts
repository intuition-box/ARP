/**
 * What the x402 feed reads besides the Intuition graph (task 222, ADR `0249`): an agent's keys in an ERC-8004 registry,
 * the requests ARP's sponsoring service kept, and an endpoint's `402`. `buildX402Feed` takes each as a function, and
 * these build them from a URL or a client. They moved here from `scripts/build/build-x402-feed.ts` so the sponsoring
 * service can build the same feed, and so they are tested. No chain is named here.
 */
import type {FetchLike} from "@arp-protocol/graphql";
import {createPublicClient, getAddress, http, parseAbi, type Address} from "viem";

import {isContractRevert} from "./chain-errors.js";
import type {X402AgentKeys, X402SignedRequests} from "./x402-feed.js";
import type {X402OffersReading} from "./x402-offers.js";
import {x402SchemedOffersOf} from "./x402-terms.js";

const ZERO = "0x0000000000000000000000000000000000000000";

/** The two reads of an ERC-8004 identity registry the feed needs. A revert is the registry's "none". */
export type AgentRegistryReads = {
    ownerOf(agentId: bigint): Promise<Address>;
    getAgentWallet(agentId: bigint): Promise<Address>;
};

/** Both reads over JSON-RPC. */
export function agentRegistryReads(rpcUrl: string, registry: Address): AgentRegistryReads {
    const client = createPublicClient({transport: http(rpcUrl)});
    const abi = parseAbi(["function ownerOf(uint256) view returns (address)", "function getAgentWallet(uint256) view returns (address)"]);
    const address = getAddress(registry);
    return {
        ownerOf: (id) => client.readContract({address, abi, functionName: "ownerOf", args: [id]}),
        getAgentWallet: (id) => client.readContract({address, abi, functionName: "getAgentWallet", args: [id]}),
    };
}

/** A revert is the registry's "none"; anything else is an outage, and stops the build. */
const noneOnRevert = (error: unknown): null => {
    if (isContractRevert(error)) return null;
    throw error;
};

/**
 * The keys of an agent labelled `Agent <chainId>:<id>`, read from one registry. A label is anyone's to write, so the feed
 * uses an `agentWallet` only when the line's writer holds that agent (`x402-feed.ts`). An agent of another chain, or an
 * id the registry does not know, has no keys.
 */
export function erc8004AgentKeys(chainId: number, reads: AgentRegistryReads): X402AgentKeys {
    const label = new RegExp(`^Agent ${chainId}:([0-9]{1,20})$`);
    return async (identity) => {
        const match = identity.label === null ? null : label.exec(identity.label);
        if (match === null) return null;
        const id = BigInt(match[1] as string); // matched digits
        const owner = await reads.ownerOf(id).catch(noneOnRevert);
        if (owner === null) return null;
        const wallet = await reads.getAgentWallet(id).catch(noneOnRevert);
        return {owner, agentWallet: wallet === null || wallet === ZERO ? null : wallet};
    };
}

/**
 * The requests ARP's sponsoring service kept for each x402 line, read at its `GET /line-request` (task 121, ADR `0188`):
 * by payment label, and by the level's id for a refused attempt (ADR `0210`). A `404` is "kept none"; any other refusal
 * is an outage and throws, so a record never loses its request to one.
 */
export function sponsorLineRequests(sponsorUrl: string, fetcher: FetchLike = fetch): X402SignedRequests {
    const origin = sponsorUrl.trim().replace(/\/+$/, "");
    const read = async (query: string): Promise<unknown> => {
        const response = await fetcher(`${origin}/line-request?${query}`, {signal: AbortSignal.timeout(20_000)});
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`${origin}/line-request answered ${response.status}`);
        return response.json();
    };
    return {
        source: `${origin}/line-request`,
        read: (payment) => read(`payment=${encodeURIComponent(payment)}`),
        readRefused: (lineId) => read(`line=${encodeURIComponent(lineId)}`),
    };
}

/**
 * One unpaid `GET` of an endpoint, its `402`'s offers kept and nothing else (ADR `0219`). No redirect is followed, and
 * only an https URL is asked: the feed keeps no loopback or private endpoint in the first place. `null` when the answer
 * is not a `402` this reads.
 */
export function x402OffersOfEndpoint(
    fetcher: FetchLike = fetch,
    now: () => number = Date.now,
): (endpoint: string) => Promise<X402OffersReading | null> {
    return async (endpoint) => {
        if (!endpoint.startsWith("https://")) throw new Error("not asked: not an https URL");
        const response = await fetcher(endpoint, {redirect: "manual", headers: {accept: "application/json, */*"}, signal: AbortSignal.timeout(15_000)});
        const offers = x402SchemedOffersOf(response.status, (name) => response.headers.get(name), await response.text());
        return offers === null ? null : {at: Math.floor(now() / 1000), offers};
    };
}
