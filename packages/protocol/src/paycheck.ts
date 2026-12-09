/**
 * Lumière PayCheck's grade of an x402 endpoint, read privately at pay time (task 164, ADR `0216`).
 *
 * PayCheck is a third party: it monitors x402 endpoints, pays some of them, and grades each one. Its range API answers
 * a 3-character prefix of a URL's SHA-256 with every graded endpoint in that range; the match is made here, so PayCheck
 * never learns the URL, the wallet or the amount.
 *
 * ```
 * the URL a call names   → PayCheck's canonical form (`paycheckCanonical`) → SHA-256 (`paycheckKey`)
 *                        → its first 3 hex characters, the only thing sent (`paycheckPrefix`)
 * the range's answer     → the entry with the full hash (`paycheckEntryFor`), or none: not monitored
 * a 402, when there is   → the rules PayCheck's own client applies locally (`paycheckFindings`)
 * one line for the agent → `paycheckSentence`: PayCheck's, named, never merged into ARP's counts
 * ```
 *
 * The range's responses are **not signed**; PayCheck's per-test receipts are, on its own pages, which the line links.
 * Every sentence states what PayCheck says and attributes it; none is ARP's verdict (ADR `0209`).
 *
 * **Pure and dependency-free**, so the hook imports it by path (ADR `0145`). It reads nothing: the caller hands it the
 * parsed range. The rules follow PayCheck's published client (`https://lumierepaycheck.org/sdk/paycheck-private.js`,
 * read 2026-12-06), which is reimplemented here, never shipped.
 */

export const PAYCHECK_ORIGIN = "https://lumierepaycheck.org";

/** How many hex characters of the hash are sent. PayCheck accepts 2 to 4 and recommends 3. */
export const PAYCHECK_PREFIX_LENGTH = 3;

/** How far above the highest price PayCheck has seen still counts as that price, as its client's default. */
export const PAYCHECK_PRICE_TOLERANCE = 0.02;

/** The notice the person reads once, at install or at the first session after the update (the user's wording, naming Lumière PayCheck at its request: task 165). */
export const PAYCHECK_NOTICE =
    "ARP now also shows grades from Lumière PayCheck (lumierepaycheck.org) before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to it. Turn it off with ARP_PAYCHECK=off.";

export type PaycheckQuote = {network: string; payTo: string; amount: string};

export type PaycheckEntry = {
    hash: string;
    grade: string;
    verdict: string;
    score: number | null;
    delivery: string;
    payToMode: string;
    quotes: PaycheckQuote[];
    declaredPayTo: string[] | null;
};

/** What a `402` asked for, as the hook read it. Every field optional: a rule needing one that is absent is skipped. */
export type PaycheckAsk = {network?: string; payTo?: string; amount?: string};

export type PaycheckFinding =
    | {rule: "avoid"; grade: string}
    | {rule: "network"; network: string}
    | {rule: "payee"}
    | {rule: "price"; amount: string; highest: string};

/** The payee comparison's result, when a `402` named one. */
export type PaycheckPayee = "matches" | "differs" | "per-request" | "none-seen" | null;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * PayCheck's canonical form of a URL, the string both sides hash: lowercase scheme and host, no default port, no
 * credentials, no query and no fragment, no trailing slash except the root, `www.` kept. `null` for a URL that is
 * not http(s). Built on WHATWG `URL`, as PayCheck's client is, so both sides agree on every escape.
 *
 * This is **not** ARP's `endpoint_canonical` (`x402EndpointKey`), which keeps a query's names: only this lookup uses it.
 */
export function paycheckCanonical(raw: string): string | null {
    let url: URL;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    let path = url.pathname || "/";
    if (path.length > 1 && path.endsWith("/")) path = path.replace(/\/+$/, "") || "/";
    return `${url.protocol}//${url.host.toLowerCase()}${path}`;
}

/** The SHA-256 of a canonical URL, lowercase hex. */
export async function paycheckHash(canonical: string): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The canonical form and its hash, or `null` for a URL with no canonical form. */
export async function paycheckKey(raw: string): Promise<{canonical: string; hash: string} | null> {
    const canonical = paycheckCanonical(raw);
    return canonical === null ? null : {canonical, hash: await paycheckHash(canonical)};
}

/** The only thing sent to PayCheck: the hash's first {@link PAYCHECK_PREFIX_LENGTH} characters. */
export function paycheckPrefix(hash: string): string {
    return hash.slice(0, PAYCHECK_PREFIX_LENGTH);
}

/** The range request for a prefix. */
export function paycheckRangeUrl(prefix: string, origin: string = PAYCHECK_ORIGIN): string {
    return `${origin.replace(/\/+$/, "")}/v1/range/${prefix}`;
}

/** PayCheck's page for an endpoint, where its signed receipts are. Opening it tells PayCheck the canonical URL. */
export function paycheckPage(canonical: string, origin: string = PAYCHECK_ORIGIN): string {
    return `${origin.replace(/\/+$/, "")}/e?url=${encodeURIComponent(canonical)}`;
}

const HASH = /^[0-9a-f]{64}$/;

function quoteOf(value: unknown): PaycheckQuote | null {
    if (!isRecord(value)) return null;
    const {network, payTo, amount} = value;
    if (typeof network !== "string" || typeof payTo !== "string") return null;
    return {network, payTo, amount: typeof amount === "string" ? amount : typeof amount === "number" ? String(amount) : ""};
}

function entryOf(value: unknown): PaycheckEntry | null {
    if (!isRecord(value)) return null;
    const {hash, grade, verdict, score, delivery, payToMode, quotes, declaredPayTo} = value;
    if (typeof hash !== "string" || !HASH.test(hash) || typeof grade !== "string" || typeof verdict !== "string") return null;
    return {
        hash,
        grade,
        verdict,
        score: typeof score === "number" ? score : null,
        delivery: typeof delivery === "string" ? delivery : "unverified",
        payToMode: typeof payToMode === "string" ? payToMode : "fixed",
        quotes: Array.isArray(quotes) ? quotes.map(quoteOf).filter((one): one is PaycheckQuote => one !== null) : [],
        declaredPayTo: Array.isArray(declaredPayTo) ? declaredPayTo.filter((one): one is string => typeof one === "string") : null,
    };
}

/**
 * The entries of a range response for a prefix, or `null` when it is not one (no `entries` array, or a `prefix` that
 * is not the one asked). A malformed entry is dropped; PayCheck adds fields and never renames them, so extra ones pass.
 */
export function paycheckRangeOf(json: unknown, prefix: string): PaycheckEntry[] | null {
    if (!isRecord(json) || !Array.isArray(json["entries"])) return null;
    if (typeof json["prefix"] === "string" && json["prefix"] !== prefix) return null;
    return json["entries"].map(entryOf).filter((one): one is PaycheckEntry => one !== null && one.hash.startsWith(prefix));
}

/** The entry with the full hash, or `null`: PayCheck does not monitor the endpoint. */
export function paycheckEntryFor(entries: readonly PaycheckEntry[], hash: string): PaycheckEntry | null {
    return entries.find((entry) => entry.hash === hash) ?? null;
}

/** x402 v1 words for the networks PayCheck's older quotes still use, as CAIP-2. */
const NETWORK_WORDS: Readonly<Record<string, string>> = {base: "eip155:8453", "base-sepolia": "eip155:84532"};

/** A network as CAIP-2: a v1 word mapped, anything else as written. */
export function paycheckNetwork(network: string): string {
    return NETWORK_WORDS[network.trim().toLowerCase()] ?? network.trim();
}

/** An address for comparison: an EVM one lowercased, any other (Solana's base58) exact. */
const addressKey = (address: string) => (/^0x[0-9a-fA-F]+$/.test(address) ? address.toLowerCase() : address);

const atomic = (amount: string): bigint | null => (/^[0-9]{1,78}$/.test(amount) ? BigInt(amount) : null);

/** The highest positive price PayCheck has seen among quotes, or `null`. */
function highest(quotes: readonly PaycheckQuote[]): bigint | null {
    let top: bigint | null = null;
    for (const quote of quotes) {
        const value = atomic(quote.amount);
        if (value !== null && value > 0n && (top === null || value > top)) top = value;
    }
    return top;
}

/** The quotes on the network asked for, or every quote when none was named. */
function onNetwork(entry: PaycheckEntry, ask: PaycheckAsk): PaycheckQuote[] {
    if (ask.network === undefined) return entry.quotes;
    const asked = paycheckNetwork(ask.network);
    return entry.quotes.filter((quote) => paycheckNetwork(quote.network) === asked);
}

/** Whether the payee asked for is one PayCheck has seen on that network or the seller declares. */
export function paycheckPayee(entry: PaycheckEntry, ask: PaycheckAsk = {}): PaycheckPayee {
    if (ask.payTo === undefined || ask.payTo === "") return null;
    if (entry.payToMode === "per_request") return "per-request";
    const known = new Set([...onNetwork(entry, ask).map((quote) => addressKey(quote.payTo)), ...(entry.declaredPayTo ?? []).map(addressKey)]);
    if (known.size === 0) return "none-seen";
    return known.has(addressKey(ask.payTo)) ? "matches" : "differs";
}

/**
 * The rules PayCheck's client applies without seeing the payment, in its order: an `avoid` verdict; a network the
 * endpoint was never seen on; a payee neither seen on that network nor declared (skipped when the seller uses a new
 * address per request, or when PayCheck holds none); an amount above the highest price seen on that network, beyond
 * {@link PAYCHECK_PRICE_TOLERANCE}. The price is compared in integers: tolerance 2% is `amount * 100 > top * 102`.
 */
export function paycheckFindings(entry: PaycheckEntry, ask: PaycheckAsk = {}): PaycheckFinding[] {
    const findings: PaycheckFinding[] = [];
    if (entry.verdict === "avoid") findings.push({rule: "avoid", grade: entry.grade});
    const same = onNetwork(entry, ask);
    if (ask.network !== undefined && entry.quotes.length > 0 && same.length === 0) {
        findings.push({rule: "network", network: paycheckNetwork(ask.network)});
    }
    if (paycheckPayee(entry, ask) === "differs") findings.push({rule: "payee"});
    const amount = ask.amount === undefined ? null : atomic(ask.amount);
    const top = highest(same);
    if (amount !== null && top !== null && amount * 100n > top * BigInt(Math.round(100 * (1 + PAYCHECK_PRICE_TOLERANCE)))) {
        findings.push({rule: "price", amount: amount.toString(), highest: top.toString()});
    }
    return findings;
}

/** Verdicts that get no line: too few checks to grade, or no payment asked. */
const SILENT_VERDICTS: ReadonlySet<string> = new Set(["insufficient_data", "free"]);

/** A rule's sentence. `avoid` has none: the verdict is already in the line's head. */
function findingSentence(finding: Exclude<PaycheckFinding, {rule: "avoid"}>): string {
    switch (finding.rule) {
        case "network":
            return `PayCheck: the network asked for, ${finding.network}, is not one PayCheck has seen this endpoint use.`;
        case "payee":
            return "PayCheck: the payee asked for is not among the wallets PayCheck has seen or the seller has declared for this endpoint.";
        case "price":
            return `PayCheck: the amount asked for, ${finding.amount}, is above the highest price PayCheck has seen for this endpoint on that network, ${finding.highest} (atomic units).`;
    }
}

const PAYEE_WORDS: Readonly<Record<Exclude<PaycheckPayee, null | "differs">, string>> = {
    matches: "payee matches",
    "per-request": "the seller uses a new payee per request",
    "none-seen": "no payee seen to compare",
};

/**
 * PayCheck's line for an endpoint, or `null` when it gets none (`insufficient_data`, `free`). The grade, the verdict
 * and always the `delivery` value beside it, so `caution` (most often: healthy but not yet paid-tested) does not read as
 * a warning; after a `402`, the payee comparison and one sentence per rule that fired; always the page link.
 */
export function paycheckSentence(entry: PaycheckEntry, canonical: string, ask?: PaycheckAsk, origin: string = PAYCHECK_ORIGIN): string | null {
    if (SILENT_VERDICTS.has(entry.verdict)) return null;
    const payee = ask === undefined ? null : paycheckPayee(entry, ask);
    const parts = [`grade ${entry.grade}`, entry.verdict, `delivery ${entry.delivery}`];
    if (payee !== null && payee !== "differs") parts.push(PAYEE_WORDS[payee]);
    const findings = ask === undefined ? [] : paycheckFindings(entry, ask).filter((finding): finding is Exclude<PaycheckFinding, {rule: "avoid"}> => finding.rule !== "avoid");
    const head = `PayCheck (independent paid tests, lumierepaycheck.org) on ${canonical}: ${parts.join(", ")}.`;
    return [head, ...findings.map(findingSentence), paycheckPage(canonical, origin)].join(" ");
}

/** The file in `~/.arp` that says the notice was given, so it is given once. */
export const PAYCHECK_NOTICE_FILE = "paycheck-notice.json";

/** That file's text: when, and where, the notice was given. */
export function paycheckNoticeText(via: "init" | "session", at: Date): string {
    return `${JSON.stringify({notice: "paycheck", via, at: at.toISOString()})}\n`;
}
