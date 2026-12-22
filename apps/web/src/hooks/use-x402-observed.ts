import {useQuery} from "@tanstack/react-query";

import {fetchX402Observed, x402ObservedPending} from "../services/x402-observed";

/** How long to wait before asking again while the sponsoring service reads a part for the first time. */
const PENDING_RETRY_MS = 5_000;

/**
 * What the public record says about one endpoint (task 177). The sponsoring service reads the chain when it is first
 * asked, off the request, so while a part says it is being read the hook asks again every few seconds, and stops once
 * nothing is.
 */
export function useX402Observed(canonical: string) {
    return useQuery({
        queryKey: ["x402-observed", canonical],
        queryFn: () => fetchX402Observed(canonical),
        staleTime: 60 * 1000,
        retry: 1,
        refetchInterval: (query) => (x402ObservedPending(query.state.data ?? null) ? PENDING_RETRY_MS : false),
    });
}
