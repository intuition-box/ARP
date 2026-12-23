import {useQuery} from "@tanstack/react-query";
import {getAgentLines, getWalletLineAgents, resolveAgentRefForAtom, resolveIdentityAtomStrict} from "@arp-protocol/core";

import {useChainChoice} from "../lib/chain-choice";
import {identityRegistryFor} from "../lib/deployments";
import {lineVocabularyFor} from "../lib/line-vocabulary";
import {readVocabularyIds} from "../services/landing-field";
import {loadLineCheck, type LineCheckReads, type LineCheckSubject} from "../services/line-check";
import {hiddenAtomIds} from "../services/test-identities";

const READS: LineCheckReads = {
    getAgentLines,
    hiddenAtomIds,
    vocabularyIds: readVocabularyIds,
    agentAtom: (agent, graphqlUrl) => resolveIdentityAtomStrict({agent, graphqlUrl}),
    walletAgents: getWalletLineAgents,
    agentRefForAtom: (atomId, graphqlUrl) => resolveAgentRefForAtom(atomId, {graphqlUrl}),
};

/** The check for one agent or wallet, on the chain the reader chose. Off until there is a subject. */
export function useLineCheck(subject: LineCheckSubject | null, reads: LineCheckReads = READS) {
    const chain = useChainChoice();
    const key = subject === null ? "none" : subject.kind === "agent" ? `${subject.chainId}:${subject.tokenId}` : subject.address.toLowerCase();
    return useQuery({
        queryKey: ["intuition", chain.chainId, "line-check", key] as const,
        queryFn: () => {
            // `enabled` keeps this from running without a subject.
            if (subject === null) throw new Error("nothing to check");
            const registry = subject.kind === "agent" ? identityRegistryFor(subject.chainId) : undefined;
            return loadLineCheck(subject, chain, lineVocabularyFor(chain.deployment), registry, reads);
        },
        enabled: subject !== null,
        staleTime: 60_000,
        retry: 0,
    });
}
