import {useQuery} from "@tanstack/react-query";

import {fetchX402Observed, x402ObservedPending, type X402ObservedSubject} from "../services/x402-observed";

/** How long to wait before asking again while the sponsoring service reads a part for the first time. */
const PENDING_RETRY_MS = 5_000;
/** At most this many answers in all, about two minutes: the page then shows what it has. */
const MAX_READS = 24;

/**
 * What the public record says about one endpoint (task 177) or one payee (task 178). The sponsoring service reads the chain when it is first
 * asked, off the request, so while a part says it is being read the hook asks again every few seconds, and stops once
 * nothing is or it has asked {@link MAX_READS} times.
 */
export function useX402Observed(subject: X402ObservedSubject) {
    return useQuery({
        queryKey: ["x402-observed", subject.kind, subject.kind === "endpoint" ? subject.canonical : subject.address],
        queryFn: () => fetchX402Observed(subject),
        staleTime: 60 * 1000,
        retry: 1,
        refetchInterval: (query) =>
            x402ObservedPending(query.state.data ?? null) && query.state.dataUpdateCount < MAX_READS ? PENDING_RETRY_MS : false,
    });
}
