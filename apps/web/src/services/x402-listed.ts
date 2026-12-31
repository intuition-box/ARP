/**
 * The x402 list's most called endpoints (task 230), as ARP's sponsoring service serves them at `/x402/listed`, which
 * this site forwards. Each row quotes the list's own 30-day figures and the service's read of the payee on the chain,
 * kept apart. Nothing is recomputed here. Read field by field: a row that is not the shape is dropped, never guessed.
 */
import {OBSERVED_BEING_READ, x402ChainOf, type X402ChainView} from "./x402-observed";

export const X402_LISTED_PATH = "/x402/listed";

export type X402ListedRow = {
    canonical: string;
    calls30d: number;
    payers30d: number;
    payTo: string;
    chain: X402ChainView | {unread: string};
};

export type X402ListedTopView =
    | {source: string; readAt: string; network: string; rows: X402ListedRow[]}
    | {unread: string};

const record = (value: unknown): Record<string, unknown> | null =>
    typeof value === "object" && value !== null && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null; // an object, just checked
const count = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);

function rowOf(value: unknown): X402ListedRow | null {
    const entry = record(value);
    if (entry === null) return null;
    const canonical = text(entry["url"]);
    const calls = count(entry["calls_30d"]);
    const payers = count(entry["payers_30d"]);
    const payTo = text(entry["pay_to"]);
    if (canonical === null || calls === null || payers === null || payTo === null) return null;
    return {canonical, calls30d: calls, payers30d: payers, payTo, chain: x402ChainOf(entry)};
}

/** The service's answer, or why there is no list. */
export function x402ListedTopView(body: unknown): X402ListedTopView {
    const answer = record(body);
    const listed = record(answer?.["listed"]);
    const source = text(listed?.["source"]);
    const readAt = text(listed?.["read_at"]);
    const network = text(answer?.["network"]);
    const endpoints = answer?.["endpoints"];
    if (source === null || readAt === null || network === null || !Array.isArray(endpoints)) {
        return {unread: text(answer?.["listed_unread"]) ?? "not read"};
    }
    return {
        source,
        readAt,
        network,
        rows: endpoints.map(rowOf).filter((row): row is X402ListedRow => row !== null),
    };
}

/** Whether a row, or the list itself, is still being read for the first time. */
export function x402ListedPending(view: X402ListedTopView | null): boolean {
    if (view === null) return false;
    if ("unread" in view) return view.unread === OBSERVED_BEING_READ;
    return view.rows.some(
        (row) => "unread" in row.chain && row.chain.unread === OBSERVED_BEING_READ,
    );
}

/** The list's most called endpoints, from this site. Throws on a failed read. */
export async function fetchX402ListedTop(
    fetcher: typeof fetch = fetch,
): Promise<X402ListedTopView> {
    const response = await fetcher(X402_LISTED_PATH, {headers: {accept: "application/json"}});
    if (!response.ok) throw new Error(`the listed read answered ${response.status}`);
    // Widening only: the body is narrowed field by field by x402ListedTopView.
    return x402ListedTopView((await response.json()) as unknown);
}
