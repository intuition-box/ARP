/**
 * What ARP's x402 outcomes feed says about an endpoint or a payee, at the moment an agent is about to pay (task 157,
 * ADR `0209`).
 *
 * ```
 * before the call   every http(s) URL in the call's arguments, reduced as a line reduces it   → one sentence per
 *                   (`x402EndpointKey`), matched against the feed's `endpoint_canonical`         endpoint the feed holds
 * a 402 came back   each `payTo` it asks for, matched against the records' `pay_to`, and       → one sentence per payee
 *                   against the payee the index last checked for this endpoint                  the feed holds, and one
 *                                                                                               when the payee differs
 * ```
 *
 * The figures for an endpoint are the feed's own `by_endpoint` entry, so the hook, the feed and the `/x402?u=` page
 * never disagree. The payee facts are counted from `records`: `by_payee` (schema 6) is not read, so schema 5 and 6
 * both work. ARP's own test records are not left out here, as the page does not leave them out.
 *
 * **Pure and dependency-free**, so the hook imports it by path (ADR `0145`). It reads nothing: the caller hands it
 * the feed's parsed JSON. Every sentence states what the feed holds; none says an endpoint or a payee is good, bad
 * or fraudulent.
 */
import {normaliseToolUrl} from "./declare/tool-url.js";
import {redactEndpointUrl} from "./endpoint-redaction.js";

/**
 * The feed schemas this reader knows: 5 (task 150), 6, which adds fields this reader does not need (task 156), and 7,
 * which counts refused attempts, `refused` in `by_endpoint` (task 158, ADR `0210`).
 */
export const X402_PAY_SCHEMAS: ReadonlySet<string> = new Set(["arp.x402-outcomes/5", "arp.x402-outcomes/6", "arp.x402-outcomes/7"]);

/** At most this many endpoints or payees get a sentence, so one call never floods the context. */
export const MAX_SENTENCES = 3;

export type X402PayRecord = {
    endpointCanonical: string;
    outcome: string;
    payer: string;
    payTo: string;
    payeeCheck: "probe" | "live" | "unchecked";
    payeeCheckedAt: string | null;
};

export type X402PayCounts = {
    records: number;
    worked: number;
    failed: number;
    noDelivery: number;
    buyerSide: number;
    payers: number;
    unchecked: number;
    /** Only when the feed counts it. */
    refused: number | null;
};

export type X402PayView = {
    generatedAt: string;
    records: X402PayRecord[];
    byEndpoint: Map<string, X402PayCounts>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const count = (value: unknown): number => (typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0);

/**
 * The key the feed files a URL under, `endpoint_canonical`: the URL with its values removed (`redactEndpointUrl`,
 * ADR `0186`), then in a tool atom's form (`normaliseToolUrl`). `null` for a URL with no such form (a credential,
 * not http).
 */
export function x402EndpointKey(url: string): string | null {
    try {
        return normaliseToolUrl(redactEndpointUrl(url));
    } catch {
        return null;
    }
}

const URL_IN_TEXT = /https?:\/\/[^\s"'`<>|;\\)\]}]+/g;

/**
 * Every distinct http(s) URL a call's arguments hold, in order: a string, or the strings of an object or array up to
 * four levels down, at most 20. A trailing `.`, `,` or `:` is a sentence's, not the URL's.
 */
export function urlsIn(value: unknown): string[] {
    const found = new Set<string>();
    const visit = (item: unknown, depth: number) => {
        if (found.size >= 20) return;
        if (typeof item === "string") {
            for (const match of item.slice(0, 64_000).match(URL_IN_TEXT) ?? []) {
                if (found.size < 20) found.add(match.replace(/[.,:]+$/, ""));
            }
            return;
        }
        if (depth >= 4) return;
        const items = Array.isArray(item) ? item : isRecord(item) ? Object.values(item) : [];
        for (const one of items) visit(one, depth + 1);
    };
    visit(value, 0);
    return [...found];
}

/** The keys of those URLs that have one, distinct, in order. */
export function endpointKeysIn(value: unknown): string[] {
    return [...new Set(urlsIn(value).map(x402EndpointKey).filter((key): key is string => key !== null))];
}

function recordOf(value: unknown): X402PayRecord | null {
    if (!isRecord(value)) return null;
    const {endpoint_canonical: canonical, outcome, payer, pay_to: payTo, payee_check: check, payee_checked_at: at} = value;
    if (typeof canonical !== "string" || typeof outcome !== "string" || typeof payer !== "string" || typeof payTo !== "string") return null;
    const payeeCheck = check === "probe" || check === "live" ? check : "unchecked";
    return {
        endpointCanonical: canonical,
        outcome,
        payer,
        payTo,
        payeeCheck,
        payeeCheckedAt: payeeCheck !== "unchecked" && typeof at === "string" ? at : null,
    };
}

function countsOf(value: unknown): X402PayCounts | null {
    if (!isRecord(value)) return null;
    return {
        records: count(value["records"]),
        worked: count(value["worked"]),
        failed: count(value["failed"]),
        noDelivery: count(value["no_delivery"]),
        buyerSide: count(value["buyer_side"]),
        payers: count(value["payers"]),
        unchecked: count(value["unchecked"]),
        refused: typeof value["refused"] === "number" ? count(value["refused"]) : null,
    };
}

/** The feed as this reader needs it, or `null` when it is not a feed of a known schema. A malformed record is dropped. */
export function x402PayViewOf(json: unknown): X402PayView | null {
    if (!isRecord(json) || typeof json["schema"] !== "string" || !X402_PAY_SCHEMAS.has(json["schema"])) return null;
    if (!Array.isArray(json["records"]) || !isRecord(json["by_endpoint"])) return null;
    const records = json["records"].map(recordOf).filter((one): one is X402PayRecord => one !== null);
    const byEndpoint = new Map<string, X402PayCounts>();
    for (const [key, value] of Object.entries(json["by_endpoint"])) {
        const counts = countsOf(value);
        if (counts !== null) byEndpoint.set(key, counts);
    }
    return {generatedAt: typeof json["generated_at"] === "string" ? json["generated_at"] : "an unknown date", records, byEndpoint};
}

/** The payee the index last checked for an endpoint, and when, or `null` when no reading confirmed one. */
export function lastCheckedPayee(view: X402PayView, canonical: string): {payTo: string; at: string; source: "probe" | "live"} | null {
    let latest: {payTo: string; at: string; source: "probe" | "live"} | null = null;
    for (const record of view.records) {
        if (record.endpointCanonical !== canonical || record.payeeCheck === "unchecked" || record.payeeCheckedAt === null) continue;
        if (latest === null || latest.at < record.payeeCheckedAt) latest = {payTo: record.payTo, at: record.payeeCheckedAt, source: record.payeeCheck};
    }
    return latest;
}

const day = (iso: string) => iso.slice(0, 10);

/** The site's page for an endpoint's records. */
export function x402EndpointPage(site: string, canonical: string): string {
    return `${site.replace(/\/+$/, "")}/x402?u=${encodeURIComponent(canonical)}`;
}

/** One sentence on what the feed holds for an endpoint, or `null` when it holds no record of it. */
export function endpointSentence(view: X402PayView, canonical: string, site: string): string | null {
    const counts = view.byEndpoint.get(canonical);
    if (counts === undefined || counts.records + counts.unchecked + (counts.refused ?? 0) === 0) return null;
    const parts = [
        `${counts.worked} worked`,
        `${counts.failed} failed`,
        `${counts.noDelivery} no-delivery`,
        `${counts.buyerSide} buyer-side`,
        ...(counts.refused === null || counts.refused === 0 ? [] : [`${counts.refused} refused (the agent's word, no payment behind it)`]),
        `${counts.payers} distinct paying ${counts.payers === 1 ? "address" : "addresses"}`,
    ];
    const unchecked = counts.unchecked === 0 ? "" : `; ${counts.unchecked} more whose payee no reading confirmed`;
    const payee = lastCheckedPayee(view, canonical);
    const checked =
        payee === null
            ? " No reading of its 402 confirmed a payee."
            : ` The index last checked its payee as ${payee.payTo} on ${day(payee.at)} (${payee.source === "probe" ? "ARP's probe" : "a live read of its 402"}).`;
    return (
        `ARP's x402 feed (built ${view.generatedAt}) holds ${counts.records} paid ${counts.records === 1 ? "record" : "records"} ` +
        `for ${canonical}: ${parts.join(", ")}${unchecked}.${checked} Records: ${x402EndpointPage(site, canonical)}`
    );
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** One sentence on what the feed holds for payments to an address, or `null` when it holds none. */
export function payeeSentence(view: X402PayView, payTo: string): string | null {
    const paid = view.records.filter((record) => same(record.payTo, payTo));
    if (paid.length === 0) return null;
    const endpoints = new Set(paid.map((record) => record.endpointCanonical)).size;
    const payers = new Set(paid.map((record) => record.payer.toLowerCase())).size;
    const worked = paid.filter((record) => record.outcome === "worked").length;
    const failed = paid.filter((record) => record.outcome === "failed").length;
    return (
        `ARP's x402 feed (built ${view.generatedAt}) holds ${paid.length} paid ${paid.length === 1 ? "record" : "records"} to ${payTo}, ` +
        `across ${endpoints} ${endpoints === 1 ? "endpoint" : "endpoints"}: ${worked} worked, ${failed} failed, ` +
        `${payers} distinct paying ${payers === 1 ? "address" : "addresses"}.`
    );
}

/**
 * The sentence for a `402` whose payees do not include the one the index last checked for this endpoint, or `null`.
 * It states the difference and nothing more: an endpoint can change its payee for its own reasons.
 */
export function payeeChangeSentence(view: X402PayView, canonical: string, payTos: readonly string[]): string | null {
    const payee = lastCheckedPayee(view, canonical);
    if (payee === null || payTos.length === 0 || payTos.some((payTo) => same(payTo, payee.payTo))) return null;
    return `The index last saw payee ${payee.payTo} for ${canonical} on ${day(payee.at)}; this 402 asks for ${payTos.join(" or ")}.`;
}

/** The sentences for the endpoints of a call about to run, at most {@link MAX_SENTENCES}. Empty when none is held. */
export function beforeCallSentences(view: X402PayView, keys: readonly string[], site: string): string[] {
    return keys
        .map((key) => endpointSentence(view, key, site))
        .filter((line): line is string => line !== null)
        .slice(0, MAX_SENTENCES);
}

/** The sentences for a `402`: the change of payee first, then each payee the feed holds, at most {@link MAX_SENTENCES} payees. */
export function after402Sentences(view: X402PayView, canonical: string | null, payTos: readonly string[]): string[] {
    const distinct = [...new Map(payTos.map((payTo) => [payTo.toLowerCase(), payTo])).values()].slice(0, MAX_SENTENCES);
    const change = canonical === null ? null : payeeChangeSentence(view, canonical, distinct);
    const facts = distinct.map((payTo) => payeeSentence(view, payTo)).filter((line): line is string => line !== null);
    return change === null ? facts : [change, ...facts];
}
