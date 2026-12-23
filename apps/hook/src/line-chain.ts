/**
 * Where a line is read and written, by `ARP_TARGET` (task 199, ADR `0236`): the hook, `arp check` and the CLI's line
 * paths read it here, so one constant decides the default. Pure: two JSON records and no dependency, so the published
 * hook can import it by path (ADR `0145`).
 *
 * The default stays testnet 13579 until the launch (the user, 2026-12-23): no 1155 sponsor is hosted yet, and a
 * release carries whatever is on `dev`. Switching it is {@link DEFAULT_TARGET}, one word.
 */
import mainnet from '../../../data/deployments/1155.json';
import testnet from '../../../data/deployments/13579.json';

export type TargetName = 'mainnet' | 'testnet';

/** The chain a client writes on when `ARP_TARGET` is unset. */
export const DEFAULT_TARGET: TargetName = 'testnet';

export type LineChain = {
  target: TargetName;
  chainId: number;
  /** How a sentence names the chain, e.g. in "What agents wrote … (Intuition testnet 13579)". */
  where: string;
  graphqlUrl: string;
  /** The `in context of` atom a line's domain is written with, from this chain's record. */
  inContextOf: string;
  /** The sponsoring service's wallets, which pay for a line and say nothing by it (ADR `0144`). */
  payers: readonly string[];
  /** The hosted sponsoring service for this chain, or null where none is hosted yet (1155 today). */
  sponsorUrl: string | null;
};

type ArpRecord = {
  deployer?: string;
  sponsor?: string;
  sponsorUrl?: string | null;
  endpointBinding?: { inContextOf?: string };
  lines?: { inContextOf?: string };
};

function chainOf(target: TargetName): LineChain {
  const record = target === 'mainnet' ? mainnet : testnet;
  const arp = record.arp as ArpRecord; // a JSON record this repo writes; the fields read are optional
  const inContextOf = arp.lines?.inContextOf ?? arp.endpointBinding?.inContextOf ?? `0x${'0'.repeat(64)}`;
  const payers = [arp.deployer, arp.sponsor].filter((wallet): wallet is string => typeof wallet === 'string');
  return {
    target,
    chainId: record.chain.chainId,
    where: target === 'mainnet' ? `Intuition mainnet ${record.chain.chainId}` : `Intuition testnet ${record.chain.chainId}`,
    graphqlUrl: record.chain.graphqlUrl,
    inContextOf,
    payers: [...new Set(payers)],
    sponsorUrl: typeof arp.sponsorUrl === 'string' && arp.sponsorUrl !== '' ? arp.sponsorUrl : null,
  };
}

/** The target `ARP_TARGET` names, the default when it is unset or empty; anything else is refused. */
export function targetFrom(env: Readonly<Record<string, string | undefined>>): TargetName {
  const named = (env['ARP_TARGET'] ?? '').trim();
  if (named === '') return DEFAULT_TARGET;
  if (named === 'mainnet' || named === 'testnet') return named;
  throw new Error(`ARP_TARGET must be one of mainnet, testnet, not "${named}"`);
}

/** Where a line is read and written for this environment. */
export function lineChainFor(env: Readonly<Record<string, string | undefined>>): LineChain {
  return chainOf(targetFrom(env));
}
