/** How many agents the canonical ERC-8004 registry holds — read, never hardcoded.
 *
 *  Its own module because **five** scripts hardcoded `88_243` to bound a uniform sample — counted
 *  with `git grep -l`, not from memory — and the registry has since passed 309,000: every cohort
 *  measurement in this repo was drawn from the oldest third of the population, which is a sampling
 *  bias and not a stale figure. Agents minted before the ~44,000-a-day rate are not a random sample
 *  of today's cohort.
 *
 *  The registry is a proxy with **no counter**: `totalAgents()`, `totalSupply()`, `nextAgentId()`,
 *  `agentCount()`, `getAgentCount()` and `currentTokenId()` all revert (checked 2026-10-20), and
 *  `eth_getLogs` over its history is refused by every free RPC. So the population is found the way
 *  ADR `0027` found it: binary search on `ownerOf`.
 *
 *  Read-only. ~40 `eth_call`s, which is nothing beside the hundreds any caller already makes.
 */
import type { Address } from 'viem';

import { highestTokenId as highest, ownerOfExists } from '../../packages/protocol/src/erc8004-population.ts';

export const CANONICAL_REGISTRY: Address = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432';

/**
 * The highest minted token id of the canonical registry on Base, or of `registry` on `rpcUrl`
 * (`packages/protocol/src/erc8004-population.ts`, task 224, ADR `0249`).
 */
export async function highestTokenId(options?: { rpcUrl?: string; registry?: Address }): Promise<number> {
  const rpcUrl = options?.rpcUrl ?? process.env.BASE_RPC_URL ?? 'https://base-rpc.publicnode.com';
  return highest(ownerOfExists(rpcUrl, options?.registry ?? CANONICAL_REGISTRY));
}
