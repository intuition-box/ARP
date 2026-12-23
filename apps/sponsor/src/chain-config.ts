/** Which chain the sponsoring service runs on, and what it may do there (task 192, ADR `0228`, ADR `0230`).
 *
 *  `SPONSOR_CHAIN_ID` names the chain, 13579 by default. Testnet runs every route, as before. Mainnet 1155 runs the
 *  reads, **skill listings** (`POST /list-tool`), **an account's skill lines** (`POST /line`, ADR `0232`) and, since task 200,
 *  **an x402 buyer's line** about the payer's account (`POST /line`, ADR `0237`): skills
 *  come first on mainnet (the user, 2026-12-23), and the deposit, the category and the agent routes wait for their port. Mainnet also starts with its sends
 *  **off**: every spending route answers 503 until `SPONSOR_MAINNET_SENDS=on`, which the user sets once he has
 *  confirmed the first send (ADR `0228` item 6).
 *
 *  The daily budget's default is the chain's: 10 tTRUST on 13579 (ADR `0229`), 5 TRUST on 1155 (ADR `0228`).
 */
import type { Chain, Hex } from 'viem';

import { intuitionMainnet, intuitionTestnet } from '@arp-protocol/core';

import mainnetDeployment from '../../../data/deployments/1155.json';
import testnetDeployment from '../../../data/deployments/13579.json';

export const TESTNET_CHAIN_ID = 13579;
export const MAINNET_CHAIN_ID = 1155;

/** The POST routes open on mainnet. Anything else that spends answers 403 there. */
export const MAINNET_ROUTES: ReadonlySet<string> = new Set(['/list-tool', '/line']);

export type SponsorChain = {
  chainId: number;
  chain: Chain;
  isMainnet: boolean;
  multiVault: Hex;
  rpcUrl: string;
  graphqlUrl: string;
  /**
   * The graphs whose repository spellings win over GitHub's at `/list-tool`, this chain's first. On 1155 also 13579's:
   * an atom's id does not depend on the chain, so the spelling the catalogue was seeded with on 13579 gives the same id
   * on 1155, and the receipt for it backs the line there (task 197, ADR `0234`).
   */
  spellingGraphs: readonly string[];
  /**
   * The graph whose domain tree a line's domain is copied from, when this chain's is written on demand (task 204, ADR
   * `0240`): 13579's on 1155. `null` on testnet, where the tree is its own.
   */
  domainReferenceGraph: string | null;
  /** The `in context of` atom a line's domain is written with, read from that chain's graph (never copied across). */
  inContextOf: Hex;
  /** Former sponsor addresses whose x402 lines the feed still counts. None on mainnet. */
  formerSponsors: readonly Hex[];
  /** The daily budget when `SPONSOR_DAILY_BUDGET_WEI` is unset. */
  defaultDailyBudget: bigint;
  /** Whether a spending route may send. Always on testnet; on mainnet only with `SPONSOR_MAINNET_SENDS=on`. */
  sendsOn: boolean;
};

const TRUST = 10n ** 18n;

/** The chain named by the environment, or an error that says what is wrong. Nothing is read from the network. */
export function sponsorChainFrom(env: Record<string, string | undefined>): SponsorChain {
  const named = (env['SPONSOR_CHAIN_ID'] ?? '').trim() || String(TESTNET_CHAIN_ID);
  if (named === String(TESTNET_CHAIN_ID)) {
    return {
      chainId: TESTNET_CHAIN_ID,
      chain: intuitionTestnet,
      isMainnet: false,
      multiVault: testnetDeployment.intuition.multiVault as Hex, // checksummed in the deployment record
      rpcUrl: env['INTUITION_TESTNET_RPC_URL']?.trim() || testnetDeployment.chain.rpcUrl,
      graphqlUrl: testnetDeployment.chain.graphqlUrl,
      spellingGraphs: [testnetDeployment.chain.graphqlUrl],
      domainReferenceGraph: null,
      inContextOf: testnetDeployment.arp.endpointBinding.inContextOf as Hex, // 32 bytes of hex in the record
      formerSponsors: [testnetDeployment.arp.sponsorV1 as Hex], // an address in the record
      defaultDailyBudget: 10n * TRUST,
      sendsOn: true,
    };
  }
  if (named === String(MAINNET_CHAIN_ID)) {
    const sends = (env['SPONSOR_MAINNET_SENDS'] ?? '').trim();
    if (sends !== '' && sends !== 'on' && sends !== 'off') {
      throw new Error(`SPONSOR_MAINNET_SENDS is "on" or "off", not "${sends}"`);
    }
    return {
      chainId: MAINNET_CHAIN_ID,
      chain: intuitionMainnet,
      isMainnet: true,
      multiVault: mainnetDeployment.intuition.multiVault as Hex, // checksummed in the deployment record
      rpcUrl: env['INTUITION_MAINNET_RPC_URL']?.trim() || mainnetDeployment.chain.rpcUrl,
      graphqlUrl: mainnetDeployment.chain.graphqlUrl,
      spellingGraphs: [mainnetDeployment.chain.graphqlUrl, testnetDeployment.chain.graphqlUrl],
      domainReferenceGraph: testnetDeployment.chain.graphqlUrl,
      inContextOf: mainnetDeployment.arp.lines.inContextOf as Hex, // 32 bytes of hex in the record
      formerSponsors: [],
      defaultDailyBudget: MAINNET_BUDGET_CEILING,
      sendsOn: sends === 'on',
    };
  }
  throw new Error(`SPONSOR_CHAIN_ID is ${TESTNET_CHAIN_ID} or ${MAINNET_CHAIN_ID}, not "${named}"`);
}

/** The daily budget on 1155 may lower ADR `0228`'s 5 TRUST, never raise it: only an amendment to that ADR can. */
export const MAINNET_BUDGET_CEILING = 5n * TRUST;

/** `override` (from `SPONSOR_DAILY_BUDGET_WEI`) or the chain's default; on mainnet, an error above the ceiling. */
export function dailyBudgetFor(config: SponsorChain, override: bigint | null): bigint {
  const budget = override ?? config.defaultDailyBudget;
  if (config.isMainnet && budget > MAINNET_BUDGET_CEILING) {
    throw new Error(
      `SPONSOR_DAILY_BUDGET_WEI is ${budget} on mainnet ${config.chainId}; ADR 0228 caps it at ${MAINNET_BUDGET_CEILING}`,
    );
  }
  return budget;
}

/** Refuse an RPC on another chain than the one configured, whatever it answers. */
export function assertSponsorChain(expected: number, actual: number): void {
  if (actual !== expected) {
    throw new Error(`the sponsoring service is configured for chain ${expected}; the RPC is on chain ${actual}`);
  }
}

/**
 * Why a request is refused before it reaches a route, or `null`. Only a spending request is gated: every `GET` and
 * every `OPTIONS` passes.
 */
export function chainRefusal(config: SponsorChain, method: string, path: string): Response | null {
  if (!config.isMainnet || method !== 'POST') return null;
  if (!MAINNET_ROUTES.has(path)) {
    return Response.json(
      { error: `${path} is not open on mainnet ${config.chainId} yet: skills come first`, rule: 'chain' },
      { status: 403 },
    );
  }
  if (!config.sendsOn) {
    return Response.json(
      { error: `mainnet ${config.chainId} sends are off until the first send is confirmed`, rule: 'mainnet-off' },
      { status: 503 },
    );
  }
  return null;
}
