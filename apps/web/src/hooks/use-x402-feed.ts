import {useQuery} from "@tanstack/react-query";

import {useChainChoice} from "../lib/chain-choice";
import {fetchX402Feed, x402FeedPathFor} from "../services/x402-endpoint";

/**
 * ARP's x402 outcomes feed, from this site (task 154), on the chain the reader chose. One request serves every page
 * that reads it: the endpoint's page, the agent page's links and the try-it path. The sponsoring service appends to it
 * as it verifies a line, so it is read again after a minute.
 *
 * `onChain` is `false` where no feed is built (`x402FeedPathFor`): the query never runs, so a page checks it before
 * `isPending`, which stays `true` on a query that is not enabled.
 */
export function useX402Feed(enabled = true, refetchInterval: number | false = false) {
    const {chainId} = useChainChoice();
    const onChain = x402FeedPathFor(chainId) !== null;
    const query = useQuery({
        queryKey: ["x402-feed", chainId],
        queryFn: () => fetchX402Feed(),
        enabled: enabled && onChain,
        staleTime: 60 * 1000,
        refetchInterval,
        retry: 1,
    });
    // Not a spread: react-query tracks which fields a component reads, and a spread reads them all.
    return Object.assign(query, {onChain});
}
