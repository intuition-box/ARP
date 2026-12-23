import {useQuery} from "@tanstack/react-query";

import {useChainChoice} from "../lib/chain-choice";
import {fetchX402Feed, x402FeedPathFor} from "../services/x402-endpoint";

/**
 * ARP's x402 outcomes feed, from this site (task 154), on the chain the reader chose (ADR `0237`). One request serves
 * every page that reads it: the endpoint's page, the agent page's links and the try-it path. The sponsoring service
 * appends to it as it verifies a line, so it is read again after a minute.
 */
export function useX402Feed(enabled = true, refetchInterval: number | false = false) {
    const {chainId} = useChainChoice();
    return useQuery({
        queryKey: ["x402-feed", chainId],
        queryFn: () => fetchX402Feed(x402FeedPathFor(chainId)),
        enabled,
        staleTime: 60 * 1000,
        refetchInterval,
        retry: 1,
    });
}
