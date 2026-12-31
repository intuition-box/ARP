/**
 * What the public record says about one x402 endpoint (task 177; the sponsor's `observed`, task 176, ADR `0223`): a
 * third party's list and the chain, kept apart. This site forwards `/x402/endpoint` to ARP's sponsoring service, which
 * reads both off the request. Every figure is the service's own, renamed; nothing is recomputed here. Read field by
 * field: a part that is not the shape is said to be unread, never guessed.
 */
export const X402_OBSERVED_PATH = "/x402/endpoint";
/** One payee's read (task 178), forwarded like the endpoint's. */
export const X402_PAYEE_OBSERVED_PATH = "/x402/payee";

/** What the sponsoring service says while it reads a part for the first time. */
export const OBSERVED_BEING_READ = "being read";

/**
 * The list's part. For an endpoint, its resource's calls and payers; for a payee (task 178), how many resources name it
 * and their calls summed, with no payer figure, since one wallet can pay several resources.
 */
export type X402ListedView = {source: string; readAt: string; calls30d: number; payers30d: number | null; resources: number | null; updatedAt: string | null};
export type X402ChainView = {
    network: string;
    asset: string;
    payTo: string;
    windowDays: number;
    transfers: number;
    distinctPayers: number;
    payersMoreThanOnce: number;
    largestPayerShare: number | null;
    volume: string;
    readAt: string;
};

export type X402ObservedView = {
    listed: X402ListedView | {unread: string};
    chain: X402ChainView | {unread: string};
};

const record = (value: unknown): Record<string, unknown> | null =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null; // an object, just checked
const count = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const unreadOf = (value: unknown): {unread: string} => ({unread: text(value) ?? "not read"});

function listedOf(observed: Record<string, unknown>): X402ListedView | {unread: string} {
    const listed = record(observed["listed"]);
    const source = text(listed?.["source"]);
    const readAt = text(listed?.["read_at"]);
    const resource = record(listed?.["resource"]);
    const payee = record(listed?.["payee"]);
    const of = resource ?? payee;
    const calls = count(of?.["calls_30d"]);
    const payers = resource === null ? null : count(resource["payers_30d"]);
    const resources = payee === null || resource !== null ? null : count(payee["resources"]);
    if (source === null || readAt === null || calls === null || (resource !== null ? payers === null : resources === null)) {
        return unreadOf(observed["listed_unread"]);
    }
    return {source, readAt, calls30d: calls, payers30d: payers, resources, updatedAt: text(of?.["updated_at"])};
}

/** A `chain` part and its `chain_unread`, as the endpoint, payee and listed reads carry them. */
export function x402ChainOf(observed: Record<string, unknown>): X402ChainView | {unread: string} {
    const chain = record(observed["chain"]);
    const network = text(chain?.["network"]);
    const asset = text(chain?.["asset"]);
    const payTo = text(chain?.["pay_to"]);
    const windowDays = count(chain?.["window_days"]);
    const transfers = count(chain?.["transfers"]);
    const distinct = count(chain?.["distinct_payers"]);
    const again = count(chain?.["payers_more_than_once"]);
    const volume = text(chain?.["volume"]);
    const readAt = text(chain?.["read_at"]);
    const share = chain?.["largest_payer_share"];
    if (
        network === null || asset === null || payTo === null || windowDays === null || transfers === null || distinct === null ||
        again === null || volume === null || !/^[0-9]+$/.test(volume) || readAt === null || (share !== null && typeof share !== "number")
    ) {
        return unreadOf(observed["chain_unread"]);
    }
    return {
        network,
        asset,
        payTo,
        windowDays,
        transfers,
        distinctPayers: distinct,
        payersMoreThanOnce: again,
        largestPayerShare: typeof share === "number" ? share : null,
        volume,
        readAt,
    };
}

/** The `observed` part of one endpoint's read, or `null` when the answer carries none (a service before task 176). */
export function x402ObservedView(body: unknown): X402ObservedView | null {
    const observed = record(record(body)?.["observed"]);
    if (observed === null) return null;
    return {listed: listedOf(observed), chain: x402ChainOf(observed)};
}

/** Whether a part is still being read for the first time, so that asking again will bring it. */
export function x402ObservedPending(view: X402ObservedView | null): boolean {
    if (view === null) return false;
    return [view.listed, view.chain].some((part) => "unread" in part && part.unread === OBSERVED_BEING_READ);
}

/** What the page asks about: an endpoint by its canonical URL, or a payee by its address. */
export type X402ObservedSubject = {kind: "endpoint"; canonical: string} | {kind: "payee"; address: string};

/** One endpoint's or one payee's read, from this site. Throws on a failed read. */
export async function fetchX402Observed(subject: X402ObservedSubject, fetcher: typeof fetch = fetch): Promise<X402ObservedView | null> {
    const path =
        subject.kind === "endpoint"
            ? `${X402_OBSERVED_PATH}?u=${encodeURIComponent(subject.canonical)}`
            : `${X402_PAYEE_OBSERVED_PATH}?address=${encodeURIComponent(subject.address)}`;
    const response = await fetcher(path, {headers: {accept: "application/json"}});
    if (!response.ok) throw new Error(`the endpoint read answered ${response.status}`);
    // Widening only: the body is narrowed field by field by x402ObservedView.
    return x402ObservedView((await response.json()) as unknown);
}

/** The list's name, from the address ARP read it at: Coinbase's for the one list read today, else its host. */
export function x402ListName(source: string): string {
    let host: string;
    try {
        host = new URL(source).host;
    } catch {
        return "The x402 list";
    }
    return host === "api.cdp.coinbase.com" ? "Coinbase’s x402 list" : host;
}
