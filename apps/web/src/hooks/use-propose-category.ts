import {useMutation} from "@tanstack/react-query";

import {
    proposeCategory,
    type CategoryRequest,
    type ProposeCategoryResult,
} from "../services/propose-category";
import {useChainChoice} from "../lib/chain-choice";
import {sponsorUrlFor} from "../services/sponsor-url";

/**
 * File a tool under an existing category and hold the answer (task 59, ADR `0146`). Testnet 13579
 * only: the mainnet service does not open its category route yet (`MAINNET_ROUTES`), so on 1155 it
 * is not offered (ADR `0235`).
 */
export function useProposeCategory(): {
    available: boolean;
    submit: (request: CategoryRequest) => void;
    pending: boolean;
    result: ProposeCategoryResult | null;
} {
    const {isMainnet} = useChainChoice();
    const endpoint = isMainnet ? undefined : sponsorUrlFor(13579);
    const mutation = useMutation({
        mutationFn: (request: CategoryRequest) =>
            proposeCategory(request, {
                endpoint,
                fetch: globalThis.fetch.bind(globalThis),
            }),
    });
    return {
        available: endpoint !== undefined,
        submit: (request) => {
            // A new submit clears the last answer, so a repeated outcome is announced again.
            mutation.reset();
            mutation.mutate(request);
        },
        pending: mutation.isPending,
        result: mutation.data ?? null,
    };
}
