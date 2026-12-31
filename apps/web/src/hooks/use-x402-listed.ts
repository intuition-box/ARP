import {useQuery} from "@tanstack/react-query";

import {fetchX402ListedTop, x402ListedPending} from "../services/x402-listed";

/** How long to wait before asking again while a payee is read for the first time. */
const PENDING_RETRY_MS = 10_000;
/** At most this many answers in all, about four minutes: the page then shows what it has. */
const MAX_READS = 24;

/** The x402 list's most called endpoints (task 230). Asks again while a row is being read, as `useX402Observed` does. */
export function useX402ListedTop() {
    return useQuery({
        queryKey: ["x402-listed"],
        queryFn: () => fetchX402ListedTop(),
        staleTime: 5 * 60 * 1000,
        retry: 1,
        refetchInterval: (query) =>
            x402ListedPending(query.state.data ?? null) && query.state.dataUpdateCount < MAX_READS
                ? PENDING_RETRY_MS
                : false,
    });
}
