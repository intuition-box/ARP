import {formatEther, type Hex} from "viem";

import {deploymentFor} from "./deployments";
import {intuitionMainnet} from "./intuition-mainnet";
import {intuitionTestnet} from "./chains";

/**
 * An amount and a transaction link for a chain known only by its id — an event from the agent's
 * feed, which may be on either chain whatever the page's toggle says. Constants only, so nothing
 * here builds a client to answer a question about a URL.
 */
export function symbolFor(chainId: number): string {
    return chainId === intuitionMainnet.id ? "TRUST" : "tTRUST";
}

/** Wei to TRUST, trimmed, with the chain's unit. Never a float of the wei. */
export function amountOf(wei: string, chainId: number): string {
    const whole = formatEther(BigInt(wei)).replace(/0+$/, "").replace(/\.$/, "");
    return `${whole} ${symbolFor(chainId)}`;
}

export function explorerTxUrl(chainId: number, hash: Hex): string {
    // An unknown chain reads as testnet, as `symbolFor` does: the activity log's entries before `chainId` was kept.
    const record = deploymentFor(chainId) ?? deploymentFor(intuitionTestnet.id);
    return `${record?.explorerUrl ?? ""}/tx/${hash}`;
}
