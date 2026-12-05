import {useQuery} from "@tanstack/react-query";

import {isAddress, readUsdcBalance} from "../services/x402-start";

/** The address's USDC on Base, read again every 15 seconds while the x402 path is open (task 154). */
export function useUsdcBalance(address: string) {
    const valid = isAddress(address);
    return useQuery({
        queryKey: ["usdc-base", address.trim().toLowerCase()],
        queryFn: () => readUsdcBalance(address),
        enabled: valid,
        refetchInterval: 15_000,
        retry: 1,
    });
}
