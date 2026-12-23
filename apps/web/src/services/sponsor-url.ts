/**
 * Where the web app reaches ARP's sponsor (task 53c). `VITE_ARP_SPONSOR_URL` when set; otherwise,
 * in `vite dev` only, its local default, as the activity feed does (`agent-feed-live.ts`). A
 * deployed build never posts to its visitor's localhost unless someone asked it to.
 *
 * That is testnet 13579's service. One service runs per chain (`apps/sponsor/src/chain-config.ts`),
 * so mainnet 1155's is `VITE_ARP_SPONSOR_URL_MAINNET`, with no local default: unset, nothing is
 * posted for mainnet and the page offers what it offers without a sponsor (ADR `0235`).
 */
const configured: string | undefined = import.meta.env.VITE_ARP_SPONSOR_URL;
const configuredMainnet: string | undefined = import.meta.env.VITE_ARP_SPONSOR_URL_MAINNET;

export const SPONSOR_URL: string | undefined =
    configured !== undefined && configured.length > 0
        ? configured
        : import.meta.env.DEV
          ? "http://127.0.0.1:3200"
          : undefined;

const MAINNET_SPONSOR_URL: string | undefined =
    configuredMainnet !== undefined && configuredMainnet.length > 0 ? configuredMainnet : undefined;

/** The sponsoring service for an Intuition chain, or `undefined` where none is configured. */
export function sponsorUrlFor(chainId: number): string | undefined {
    if (chainId === 13579) return SPONSOR_URL;
    if (chainId === 1155) return MAINNET_SPONSOR_URL;
    return undefined;
}
