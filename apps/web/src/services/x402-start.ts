/**
 * The two live readings of the x402 path (`/start/x402`, task 154): how much USDC an address holds on Base, read from
 * Base's public RPC, and the feed's latest record paid from it. Both are reads; nothing here signs or sends.
 *
 * Only the address the visitor typed leaves the browser, to Base's RPC: it is public on that chain already.
 */
import {x402CanonicalOf, x402EndpointPath} from "./x402-endpoint";

export const BASE_RPC = "https://mainnet.base.org";
export const BASE_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function isAddress(value: string): boolean {
    return ADDRESS.test(value.trim());
}

/** `balanceOf(address)`'s calldata. */
export function balanceOfData(address: string): string {
    return `0x70a08231${address.trim().slice(2).toLowerCase().padStart(64, "0")}`;
}

/** USDC's smallest unit as a number of USDC, six decimals, for display. */
export function usdcOf(units: bigint): string {
    const whole = units / 1_000_000n;
    const fraction = (units % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
    return `${whole}${fraction === "" ? "" : `.${fraction}`}`;
}

/** The address's USDC on Base, in the smallest unit. Throws when the RPC does not answer one. */
export async function readUsdcBalance(address: string, fetcher: typeof fetch = fetch): Promise<bigint> {
    const response = await fetcher(BASE_RPC, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({jsonrpc: "2.0", id: 1, method: "eth_call", params: [{to: BASE_USDC, data: balanceOfData(address)}, "latest"]}),
    });
    if (!response.ok) throw new Error(`Base answered ${response.status}`);
    const body = (await response.json()) as {result?: unknown}; // read field by field
    if (typeof body.result !== "string" || !/^0x[0-9a-fA-F]*$/.test(body.result)) throw new Error("Base answered no balance");
    return body.result === "0x" ? 0n : BigInt(body.result);
}

export type PaidRecord = {endpoint: string; outcome: string; paidAt: string; href: string};

/** The latest record of the feed paid from `address`, with its endpoint's page, or `null` when there is none. */
export function latestPaidBy(feed: unknown, address: string): PaidRecord | null {
    if (typeof feed !== "object" || feed === null) return null;
    const records = (feed as {records?: unknown}).records; // read field by field below
    if (!Array.isArray(records)) return null;
    const mine = records
        .filter((record): record is Record<string, unknown> => typeof record === "object" && record !== null)
        .filter((record) => typeof record.payer === "string" && record.payer.toLowerCase() === address.trim().toLowerCase())
        .filter((record) => typeof record.endpoint_canonical === "string" && typeof record.paid_at === "string")
        .sort((a, b) => ((a.paid_at as string) < (b.paid_at as string) ? 1 : -1)); // strings, filtered above
    const latest = mine[0];
    if (latest === undefined) return null;
    const canonical = x402CanonicalOf(latest.endpoint_canonical as string); // a string, filtered above
    if (canonical === null) return null;
    return {
        endpoint: canonical,
        outcome: latest.outcome === "failed" ? `failed${typeof latest.reason === "string" ? ` · ${latest.reason}` : ""}` : "worked",
        paidAt: latest.paid_at as string, // a string, filtered above
        href: x402EndpointPath(canonical),
    };
}
