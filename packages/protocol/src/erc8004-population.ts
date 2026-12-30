/** How many agents an ERC-8004 registry holds — read, never hardcoded (moved from `scripts/helpers/erc8004-population.ts`
 *  by task 224, ADR `0249`; the canonical registry's address and the default RPC stay there).
 *
 *  Five scripts once hardcoded `88_243` to bound a uniform sample, and the registry has since passed 309,000: every
 *  cohort measurement was drawn from the oldest third of the population.
 *
 *  The canonical registry is a proxy with **no counter**: `totalAgents()`, `totalSupply()`, `nextAgentId()`,
 *  `agentCount()`, `getAgentCount()` and `currentTokenId()` all revert (checked 2026-10-20), and `eth_getLogs` over its
 *  history is refused by every free RPC. So the population is found the way ADR `0027` found it: binary search on
 *  `ownerOf`.
 *
 *  Read-only. ~40 `eth_call`s.
 */
import {createPublicClient, http, toFunctionSelector, type Address, type Hex} from "viem";

const OWNER_OF = toFunctionSelector("function ownerOf(uint256) view returns (address)");

/** Whether a token id is minted: `ownerOf` answers with an address. Any refusal, a revert or an outage, reads as no. */
export type TokenExists = (tokenId: number) => Promise<boolean>;

/** {@link TokenExists} over JSON-RPC. */
export function ownerOfExists(rpcUrl: string, registry: Address): TokenExists {
    const client = createPublicClient({transport: http(rpcUrl)});
    return async (tokenId) => {
        const data = (OWNER_OF + tokenId.toString(16).padStart(64, "0")) as Hex; // a selector and one uint256 word
        try {
            const res = await client.call({to: registry, data});
            return res.data !== undefined && res.data !== "0x";
        } catch {
            return false;
        }
    };
}

/**
 * The highest minted token id.
 *
 * Ids are assumed **contiguous from 1**, which is how ADR `0027` read this registry. A burn or a gap makes this an
 * upper bound rather than a count, so it is named for what it measures, and a caller quoting a population figure says
 * "highest minted id" and gives the date. The doubling stops past 2^26.
 */
export async function highestTokenId(exists: TokenExists): Promise<number> {
    if (!(await exists(1))) return 0;
    let low = 1;
    let high = 2;
    while (await exists(high)) {
        low = high;
        high *= 2;
        if (high > 1 << 26) break;
    }
    while (high - low > 1) {
        const mid = Math.floor((low + high) / 2);
        if (await exists(mid)) low = mid;
        else high = mid;
    }
    return low;
}
