import { decodeEventLog, encodeFunctionData, getAddress, parseAbi, type Address, type Hex } from 'viem';
import type { BuyerRegistrar, SendOutcome } from './service.ts';

/** The two functions a buyer's agent needs, and the log that names the id (task 163, ADR `0214`). */
export const BUYER_REGISTRY_ABI = parseAbi([
  'function register() returns (uint256 agentId)',
  'function transferFrom(address from, address to, uint256 tokenId)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
]);

/** What the registrar needs of a chain: one send to a fixed address, and its receipt's status and logs. */
export type RegistrarChain = {
  send(to: Address, data: Hex): Promise<Hex>;
  /** The receipt, or `null` when it did not come in time. */
  receipt(hash: Hex): Promise<{ status: 'success' | 'reverted'; logs: readonly { address: Address; topics: readonly Hex[]; data: Hex }[] } | null>;
};

/**
 * The service's access to ARP's own registry (ADR `0214`): `register()` and `transferFrom` on one fixed address, the
 * registry `chainId` names. Nothing here takes an address from a request but the buyer the agent is handed to.
 */
export function buyerRegistrar(params: { chainId: number; registry: Address; from: Address; chain: RegistrarChain }): BuyerRegistrar {
  const registry = getAddress(params.registry);
  const from = getAddress(params.from);
  const { chain } = params;
  const sent = async (data: Hex) => {
    const hash = await chain.send(registry, data);
    return { hash, receipt: await chain.receipt(hash) };
  };
  return {
    registry: `eip155:${params.chainId}:${registry}`,
    async register() {
      const { hash, receipt } = await sent(encodeFunctionData({ abi: BUYER_REGISTRY_ABI, functionName: 'register' }));
      if (receipt === null) return { status: 'unconfirmed', hash };
      if (receipt.status !== 'success') return { status: 'reverted', hash };
      for (const log of receipt.logs) {
        if (getAddress(log.address) !== registry) continue;
        try {
          const event = decodeEventLog({ abi: BUYER_REGISTRY_ABI, eventName: 'Registered', topics: log.topics as [Hex, ...Hex[]], data: log.data }); // a log's topics, never empty for an event
          if (getAddress(event.args.owner) === from) return { status: 'success', hash, agentId: event.args.agentId };
        } catch {
          // Another event of the registry's, such as the ERC-721 `Transfer` the mint also emits.
        }
      }
      // Mined, and no `Registered` for this service: the id is unknown, so the spend is left for the operator.
      return { status: 'unconfirmed', hash };
    },
    async transfer(agentId: bigint, to: Address): Promise<SendOutcome> {
      const data = encodeFunctionData({ abi: BUYER_REGISTRY_ABI, functionName: 'transferFrom', args: [from, getAddress(to), agentId] });
      const { hash, receipt } = await sent(data);
      return { hash, status: receipt === null ? 'unconfirmed' : receipt.status };
    },
  };
}
