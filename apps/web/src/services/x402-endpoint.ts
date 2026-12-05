import {normaliseToolUrl} from "@arp-protocol/core";

/**
 * One x402 endpoint, as ARP's x402 outcomes feed holds it (task 154, ADR `0206`): `/feeds/x402-outcomes.json`,
 * kept by ARP's sponsoring service, which appends each x402 line it verified as it writes it. Every figure here is
 * the feed's own: nothing is recomputed in the browser, so the page and the feed never disagree.
 *
 * Read field by field: a record that is not the shape is dropped, never guessed.
 */
export const X402_FEED_PATH = "/feeds/x402-outcomes.json";

export type X402EndpointCounts = {
    records: number;
    worked: number;
    failed: number;
    noDelivery: number;
    buyerSide: number;
    payers: number;
    unchecked: number;
};

export type X402EndpointRecord = {
    endpoint: string | null;
    outcome: "worked" | "failed";
    reason: string | null;
    network: string;
    tx: string;
    /** The block explorer's page for the transaction, on a network this page knows one for. */
    txHref: string | null;
    payer: string;
    payTo: string;
    amount: string;
    asset: string;
    paidAt: string;
    writer: string;
    lineId: string;
    writtenAt: string;
    payeeCheck: "probe" | "live" | "unchecked";
    payeeCheckedAt: string | null;
};

export type X402EndpointView = {
    canonical: string;
    generatedAt: string;
    /** The sponsoring service's addresses the records come from, or `null` when the feed names none. */
    verifiedBy: string[] | null;
    /** `null` when the feed holds no record of this endpoint. */
    counts: X402EndpointCounts | null;
    /** Latest payment first. */
    records: X402EndpointRecord[];
    /** The latest payee check, its source and date, among the records that have one. */
    payeeCheck: {source: "probe" | "live"; at: string} | null;
};

const EXPLORERS: Record<string, string> = {
    "eip155:8453": "https://basescan.org/tx/",
    "eip155:84532": "https://sepolia.basescan.org/tx/",
};

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text = (value: unknown): string | null => (typeof value === "string" ? value : null);
const count = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

/** The URL as the feed keys it, or `null` when it is not an http(s) URL. */
export function x402CanonicalOf(url: string | null): string | null {
    if (url === null || url.trim().length === 0) return null;
    try {
        return normaliseToolUrl(url);
    } catch {
        return null;
    }
}

/** This site's page for an endpoint's records. */
export function x402EndpointPath(canonical: string): string {
    return `/x402?u=${encodeURIComponent(canonical)}`;
}

function recordOf(value: unknown): {canonical: string; record: X402EndpointRecord} | null {
    if (!isRecord(value)) return null;
    const canonical = text(value.endpoint_canonical);
    const outcome = value.outcome;
    const tx = text(value.settlement_tx);
    const network = text(value.network);
    const fields = [value.payer, value.pay_to, value.amount, value.asset, value.paid_at, value.writer, value.line_id, value.written_at];
    if (canonical === null || (outcome !== "worked" && outcome !== "failed") || tx === null || network === null) return null;
    if (!fields.every((field) => typeof field === "string")) return null;
    const check = value.payee_check === "probe" || value.payee_check === "live" ? value.payee_check : "unchecked";
    const record: X402EndpointRecord = {
        endpoint: text(value.endpoint),
        outcome,
        reason: text(value.reason),
        network,
        tx,
        txHref: /^0x[0-9a-fA-F]{64}$/.test(tx) && EXPLORERS[network] !== undefined ? `${EXPLORERS[network]}${tx}` : null,
        // Each checked to be a string just above.
        payer: value.payer as string,
        payTo: value.pay_to as string,
        amount: value.amount as string,
        asset: value.asset as string,
        paidAt: value.paid_at as string,
        writer: value.writer as string,
        lineId: value.line_id as string,
        writtenAt: value.written_at as string,
        payeeCheck: check,
        payeeCheckedAt: check === "unchecked" ? null : text(value.payee_checked_at),
    };
    return {canonical, record};
}

/** The canonical endpoints the feed holds a summary for, to link a line to its endpoint's page. */
export function x402EndpointsOf(body: unknown): ReadonlySet<string> {
    if (!isRecord(body) || !isRecord(body.by_endpoint)) return new Set();
    return new Set(Object.keys(body.by_endpoint));
}

/** One endpoint's view of the feed. Throws when the body is not a feed. */
export function x402EndpointView(body: unknown, canonical: string): X402EndpointView {
    if (!isRecord(body) || !Array.isArray(body.records) || !isRecord(body.by_endpoint) || text(body.generated_at) === null) {
        throw new Error("the feed answered something that is not an x402 outcomes feed");
    }
    const summary = body.by_endpoint[canonical];
    const counts = isRecord(summary)
        ? {
              records: count(summary.records),
              worked: count(summary.worked),
              failed: count(summary.failed),
              noDelivery: count(summary.no_delivery),
              buyerSide: count(summary.buyer_side),
              payers: count(summary.payers),
              unchecked: count(summary.unchecked),
          }
        : null;
    const records = body.records
        .map(recordOf)
        .flatMap((found) => (found !== null && found.canonical === canonical ? [found.record] : []))
        .sort((a, b) => (a.paidAt < b.paidAt ? 1 : a.paidAt > b.paidAt ? -1 : 0));
    const checked = records
        .filter((record) => record.payeeCheck !== "unchecked" && record.payeeCheckedAt !== null)
        .sort((a, b) => ((a.payeeCheckedAt ?? "") < (b.payeeCheckedAt ?? "") ? 1 : -1))[0];
    const verified = Array.isArray(body.verified_by) ? body.verified_by.filter((one): one is string => typeof one === "string") : null;
    return {
        canonical,
        generatedAt: body.generated_at as string, // checked above
        verifiedBy: verified,
        counts,
        records,
        payeeCheck:
            checked === undefined || checked.payeeCheck === "unchecked" || checked.payeeCheckedAt === null
                ? null
                : {source: checked.payeeCheck, at: checked.payeeCheckedAt},
    };
}

/** USDC and its six decimals are what the feed's networks pay in today; any other asset prints its smallest unit. */
const USDC = new Set(["0x833589fcd6edb6e08f4c7c32d4f71b54bda02913", "0x036cbd53842c5426634e7929541ec2318f3dcf7e"]);

export function x402Amount(amount: string, asset: string): string {
    if (!USDC.has(asset.toLowerCase()) || !/^[0-9]+$/.test(amount)) return `${amount} units`;
    const padded = amount.padStart(7, "0");
    const whole = padded.slice(0, -6).replace(/^0+(?=\d)/, "");
    const fraction = padded.slice(-6).replace(/0+$/, "");
    return `${whole}${fraction === "" ? "" : `.${fraction}`} USDC`;
}

/** The feed, from this site. Throws on a failed read. */
export async function fetchX402Feed(fetcher: typeof fetch = fetch): Promise<unknown> {
    const response = await fetcher(X402_FEED_PATH, {headers: {accept: "application/json"}});
    if (!response.ok) throw new Error(`the feed answered ${response.status}`);
    // Widening only: the body is narrowed by x402EndpointsOf and latestPaidBy, never trusted as a shape.
    return (await response.json()) as unknown;
}
