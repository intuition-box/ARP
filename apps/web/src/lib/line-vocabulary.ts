import type {LineVocabulary} from "../services/landing-field";
import type {ChainDeployment} from "./deployments";

/**
 * ARP's line words and the wallets that pay for lines and say nothing by it (ADR `0144`), on the
 * chain the page reads. The word atoms' ids do not depend on the chain, but the `in context of`
 * atom a line is written with and the paying wallets do (ADR `0235`), so both come from that
 * chain's deployment record.
 */
export function lineVocabularyFor(deployment: ChainDeployment): LineVocabulary {
    return {
        rpcUrl: deployment.rpcUrl,
        chainId: deployment.chainId,
        multiVault: deployment.multiVault,
        inContextOf: deployment.inContextOf,
        payers: deployment.linePayers,
    };
}
