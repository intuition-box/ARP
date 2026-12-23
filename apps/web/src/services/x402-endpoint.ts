import {normaliseToolUrl} from "@arp-protocol/core";
import {getAddress, isAddress} from "viem";

/**
 * One x402 endpoint, as ARP's x402 outcomes feed holds it (task 154, ADR `0206`): `/feeds/x402-outcomes.json`,
 * kept by ARP's sponsoring service, which appends each x402 line it verified as it writes it. Every figure here is
 * the feed's own: nothing is recomputed in the browser, so the page and the feed never disagree.
 *
 * And one payee, the address the payments went to (task 156, ADR `0208`): the feed's `by_payee`, counted on one
 * network, `by_payee_network`.
 *
 * And the refused attempts (task 158, ADR `0210`): the feed's `refused_records`, an agent's word that its x402 payment
 * was refused before it settled, backed by no payment, counted in `refused`.
 *
 * And where the payers' money came from (task 167, ADR `0218`): each summary's `funding`, read by the feed from the
 * paying chain one hop back, shown as figures and never as a verdict.
 *
 * And what each endpoint offers to be paid through, by recipient (task 170, ADR `0219`): each endpoint's `offers`, read
 * by the feed from the endpoint's own `402`, beside what the counted records paid each recipient.
 *
 * Read field by field: a record that is not the shape is dropped, never guessed.
 */
export const X402_FEED_PATH = "/feeds/x402-outcomes.json";

/** Mainnet 1155's feed (ADR `0237`): its own service's lines, never testnet's records under a mainnet label. */
export const X402_MAINNET_FEED_PATH = "/feeds/x402-outcomes-1155.json";

/**
 * Where the feed of an Intuition chain is served. Each chain's sponsoring service keeps its own, and this site forwards
 * each address to it (`nginx.conf`), with a snapshot built from that chain (`build-x402-feed.ts`, `--mainnet` for 1155).
 */
export function x402FeedPathFor(chainId: number): string {
    return chainId === 1155 ? X402_MAINNET_FEED_PATH : X402_FEED_PATH;
}

export type X402EndpointCounts = {
    records: number;
    worked: number;
    failed: number;
    noDelivery: number;
    buyerSide: number;
    payers: number;
    unchecked: number;
    /** Refused attempts (ADR `0210`), in nothing above: no payment backs them. `0` in a feed before schema 7. */
    refused: number;
};

/** A refused attempt (ADR `0210`): what the agent signed it was refused against, when it saw it, and no payment. */
export type X402RefusedEntry = {
    canonical: string;
    /** `null` when the agent saw no terms; then so are the three after it. */
    network: string | null;
    payTo: string | null;
    asset: string | null;
    price: string | null;
    writer: string;
    lineId: string;
    writtenAt: string;
    payeeCheck: "probe" | "live" | "unchecked";
};

export type X402EndpointRecord = {
    endpoint: string | null;
    /** The endpoint as the feed keys it, `endpoint_canonical`. */
    canonical: string;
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

/** One funder of the payers, as the feed names it (ADR `0218`). */
export type X402FunderEntry = {address: string; payers: number; payee: boolean; rail: boolean};

/** Where the payers' money came from (ADR `0218`): the feed's figures, renamed, nothing recomputed. */
export type X402FundingFigures = {
    network: string;
    asset: string;
    lookbackDays: number;
    payers: number;
    payersWithoutInflow: number;
    funders: number;
    payeeFundedPayers: number;
    railFundedPayers: number;
    /** 0 to 1, or `null` when nothing was paid. */
    payeeFundedVolumeShare: number | null;
    refunds: number;
    fundedWithin60Min: number;
    repeatedFundingAmounts: number;
    topFunders: X402FunderEntry[];
};

/** The figures, or why the feed has none; `null` for a feed written before task 167. */
export type X402FundingState = {figures: X402FundingFigures} | {unread: string} | null;

/** One way the endpoint can be paid, by recipient (ADR `0219`): the feed's entry, renamed, nothing recomputed. */
export type X402OfferEntry = {
    network: string;
    asset: string;
    recipient: string;
    schemes: string[];
    /** `null` when today's reading does not name this recipient. */
    price: string | null;
    offered: boolean;
    /** Some counted record in the feed paid this recipient on this network. */
    keyed: boolean;
    payers: number;
    volume: string;
};

/** The entries and when the reading was made, or why there is none; `null` for a feed written before task 170. */
export type X402OffersState = {entries: X402OfferEntry[]; readAt: string | null} | {unread: string} | null;

/** The endpoint's payers against the wallet list its seller publishes (task 171): the feed's figures, renamed. */
export type X402DeclaredFigures = {
    seller: string;
    source: string;
    readAt: string;
    wallets: number;
    payers: number;
    payersDeclared: number;
    /** Share of the counted volume paid from wallets on the list, 0 to 1, or `null` when nothing was paid. */
    volumeShare: number | null;
    /** Payers on the list by the seller's label, most first. */
    byLabel: {label: string; payers: number}[];
};

/** `null` when the feed knows no list for this endpoint, or predates task 171. */
export type X402DeclaredState = X402DeclaredFigures | null;

export type X402EndpointView = {
    canonical: string;
    generatedAt: string;
    /** The sponsoring service's addresses the records come from, or `null` when the feed names none. */
    verifiedBy: string[] | null;
    /** `null` when the feed holds no record of this endpoint. */
    counts: X402EndpointCounts | null;
    /** Latest payment first. */
    records: X402EndpointRecord[];
    /** Latest written first (ADR `0210`). */
    refused: X402RefusedEntry[];
    /** The latest payee check, its source and date, among the records that have one. */
    payeeCheck: {source: "probe" | "live"; at: string} | null;
    /** Where the payers' money came from (ADR `0218`). */
    funding: X402FundingState;
    /** What the endpoint offers to be paid through, by recipient (ADR `0219`). */
    offers: X402OffersState;
    /** Its payers on its seller's own wallet list (task 171). */
    declared: X402DeclaredState;
};

export type X402PayeeView = Omit<X402EndpointView, "canonical" | "offers" | "declared"> & {
    payee: string;
    /** CAIP-2: the one network the payee's figures are counted on. */
    network: string;
    /** The canonical endpoints whose own reading named this payee, each with the endpoint's own counts. */
    endpoints: {canonical: string; counts: X402EndpointCounts | null}[];
};

const EXPLORERS: Record<string, string> = {
    "eip155:8453": "https://basescan.org",
    "eip155:84532": "https://sepolia.basescan.org",
};

/** The networks the feed reads, by name. */
export const X402_NETWORK_NAMES: Record<string, string> = {"eip155:8453": "Base", "eip155:84532": "Base Sepolia"};

/** The network `by_payee` counts when the feed does not say: a schema 5 feed, before task 156 (ADR `0208`). */
const DEFAULT_PAYEE_NETWORK = "eip155:8453";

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

/** `https://api.example.com/v1/x?a=` → host and the rest, the rest being the title unless it is only `/`. */
export function x402EndpointParts(canonical: string): {host: string; path: string} {
    try {
        const url = new URL(canonical);
        const path = `${url.pathname}${url.search}`;
        return {host: url.host, path: path === "/" ? url.host : path};
    } catch {
        return {host: canonical, path: canonical};
    }
}

/** The address as `by_payee` keys it, checksummed, or `null` when it is not one (task 156, ADR `0208`). */
export function x402PayeeOf(given: string | null): string | null {
    const trimmed = given?.trim() ?? "";
    return isAddress(trimmed, {strict: false}) ? getAddress(trimmed) : null;
}

/** This site's page for the records paid to one address. */
export function x402PayeePath(payee: string): string {
    return `/x402?payee=${payee}`;
}

/** The block explorer's page for an address on `network`, or `null` on a network this page knows none for. */
export function x402AddressHref(network: string, address: string): string | null {
    return EXPLORERS[network] === undefined ? null : `${EXPLORERS[network]}/address/${address}`;
}

function recordOf(value: unknown): X402EndpointRecord | null {
    if (!isRecord(value)) return null;
    const canonical = text(value.endpoint_canonical);
    const outcome = value.outcome;
    const tx = text(value.settlement_tx);
    const network = text(value.network);
    const fields = [value.payer, value.pay_to, value.amount, value.asset, value.paid_at, value.writer, value.line_id, value.written_at];
    if (canonical === null || (outcome !== "worked" && outcome !== "failed") || tx === null || network === null) return null;
    if (!fields.every((field) => typeof field === "string")) return null;
    const check = value.payee_check === "probe" || value.payee_check === "live" ? value.payee_check : "unchecked";
    return {
        endpoint: text(value.endpoint),
        canonical,
        outcome,
        reason: text(value.reason),
        network,
        tx,
        txHref: /^0x[0-9a-fA-F]{64}$/.test(tx) && EXPLORERS[network] !== undefined ? `${EXPLORERS[network]}/tx/${tx}` : null,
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
}

function refusedOf(value: unknown): X402RefusedEntry | null {
    if (!isRecord(value) || value.payment !== null || value.reason !== "payment-refused") return null;
    const canonical = text(value.endpoint_canonical);
    const writer = text(value.writer);
    const lineId = text(value.line_id);
    const writtenAt = text(value.written_at);
    if (canonical === null || writer === null || lineId === null || writtenAt === null) return null;
    const network = text(value.network);
    return {
        canonical,
        network,
        payTo: network === null ? null : text(value.pay_to),
        asset: network === null ? null : text(value.asset),
        price: network === null ? null : text(value.price),
        writer,
        lineId,
        writtenAt,
        payeeCheck: value.payee_check === "probe" || value.payee_check === "live" ? value.payee_check : "unchecked",
    };
}

/** The refused attempts `keep` selects, latest written first. A feed before schema 7 has none. */
function refusedIn(feed: Feed, keep: (entry: X402RefusedEntry) => boolean): X402RefusedEntry[] {
    const all = Array.isArray(feed.refused_records) ? feed.refused_records : [];
    return all
        .map(refusedOf)
        .flatMap((entry) => (entry !== null && keep(entry) ? [entry] : []))
        .sort((a, b) => (a.writtenAt < b.writtenAt ? 1 : a.writtenAt > b.writtenAt ? -1 : 0));
}

/** The canonical endpoints the feed holds a summary for, to link a line to its endpoint's page. */
export function x402EndpointsOf(body: unknown): ReadonlySet<string> {
    if (!isRecord(body) || !isRecord(body.by_endpoint)) return new Set();
    return new Set(Object.keys(body.by_endpoint));
}

/** The network `by_payee` counts and the payees it holds, to link a record's payee to its page. */
export function x402PayeesOf(body: unknown): {network: string; payees: ReadonlySet<string>} {
    const network = isRecord(body) ? (text(body.by_payee_network) ?? DEFAULT_PAYEE_NETWORK) : DEFAULT_PAYEE_NETWORK;
    const payees = isRecord(body) && isRecord(body.by_payee) ? Object.keys(body.by_payee) : [];
    return {network, payees: new Set(payees)};
}

type Feed = Record<string, unknown> & {records: unknown[]; by_endpoint: Record<string, unknown>; generated_at: string};

function feedOf(body: unknown): Feed {
    if (!isRecord(body) || !Array.isArray(body.records) || !isRecord(body.by_endpoint) || text(body.generated_at) === null) {
        throw new Error("the feed answered something that is not an x402 outcomes feed");
    }
    return body as Feed; // each field checked just above
}

function countsOf(summary: unknown): X402EndpointCounts | null {
    return isRecord(summary)
        ? {
              records: count(summary.records),
              worked: count(summary.worked),
              failed: count(summary.failed),
              noDelivery: count(summary.no_delivery),
              buyerSide: count(summary.buyer_side),
              payers: count(summary.payers),
              unchecked: count(summary.unchecked),
              refused: count(summary.refused),
          }
        : null;
}

function funderOf(value: unknown): X402FunderEntry | null {
    if (!isRecord(value) || text(value.address) === null) return null;
    return {address: value.address as string, payers: count(value.payers), payee: value.payee === true, rail: value.rail === true}; // checked a string just above
}

/** A summary's `funding`, read field by field (ADR `0218`). */
export function fundingOf(summary: unknown): X402FundingState {
    if (!isRecord(summary) || !("funding" in summary)) return null;
    const funding = summary.funding;
    if (!isRecord(funding)) return {unread: text(summary.funding_unread) ?? "not read"};
    const network = text(funding.network);
    const asset = text(funding.asset);
    if (network === null || asset === null) return {unread: "not read"};
    const share = funding.payee_funded_volume_share;
    return {
        figures: {
            network,
            asset,
            lookbackDays: count(funding.lookback_days),
            payers: count(funding.payers),
            payersWithoutInflow: count(funding.payers_without_inflow),
            funders: count(funding.funders),
            payeeFundedPayers: count(funding.payee_funded_payers),
            railFundedPayers: count(funding.rail_funded_payers),
            payeeFundedVolumeShare: typeof share === "number" && share >= 0 && share <= 1 ? share : null,
            refunds: count(funding.refunds),
            fundedWithin60Min: count(funding.funded_within_60_min),
            repeatedFundingAmounts: count(funding.repeated_funding_amounts),
            topFunders: Array.isArray(funding.top_funders) ? funding.top_funders.map(funderOf).flatMap((one) => (one === null ? [] : [one])) : [],
        },
    };
}

const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((one): one is string => typeof one === "string") : []);

function offerEntryOf(value: unknown): X402OfferEntry | null {
    if (!isRecord(value)) return null;
    const network = text(value.network);
    const asset = text(value.asset);
    const recipient = text(value.recipient);
    const volume = text(value.volume);
    if (network === null || asset === null || recipient === null || volume === null || !/^[0-9]+$/.test(volume)) return null;
    const price = text(value.price);
    return {
        network,
        asset,
        recipient,
        schemes: strings(value.schemes),
        price: price !== null && /^[0-9]+$/.test(price) ? price : null,
        offered: value.offered === true,
        keyed: value.keyed === true,
        payers: count(value.payers),
        volume,
    };
}

/** A summary's `offers`, read field by field (ADR `0219`). */
export function offersOf(summary: unknown): X402OffersState {
    if (!isRecord(summary) || !("offers" in summary)) return null;
    if (!Array.isArray(summary.offers)) return {unread: text(summary.offers_unread) ?? "not read"};
    return {
        entries: summary.offers.map(offerEntryOf).flatMap((one) => (one === null ? [] : [one])),
        readAt: text(summary.offers_read_at),
    };
}

const digits = (value: unknown): bigint | null => (typeof value === "string" && /^\d+$/.test(value) ? BigInt(value) : null);

/** A summary's `declared`, read field by field (task 171); `null` when it is absent, `null`, or not whole. */
export function declaredOf(summary: unknown): X402DeclaredState {
    if (!isRecord(summary) || !isRecord(summary.declared)) return null;
    const value = summary.declared;
    const seller = text(value.seller);
    const source = text(value.source);
    const readAt = text(value.read_at)?.slice(0, 10) ?? null;
    const volume = digits(value.volume);
    const volumeDeclared = digits(value.volume_declared);
    if (seller === null || source === null || !source.startsWith("https://") || readAt === null || volume === null || volumeDeclared === null) return null;
    const labels = isRecord(value.payers_by_label) ? value.payers_by_label : {};
    return {
        seller,
        source,
        readAt,
        wallets: count(value.wallets),
        payers: count(value.payers),
        payersDeclared: count(value.payers_declared),
        volumeShare: volume === 0n ? null : Number((volumeDeclared * 10_000n) / volume) / 10_000,
        byLabel: Object.entries(labels)
            .map(([label, payers]) => ({label, payers: count(payers)}))
            .filter((one) => one.payers > 0)
            .sort((a, b) => b.payers - a.payers || a.label.localeCompare(b.label)),
    };
}

/** The records `keep` selects, latest payment first, and the latest payee check among them. */
function recordsOf(feed: Feed, keep: (record: X402EndpointRecord) => boolean): Pick<X402EndpointView, "records" | "payeeCheck"> {
    const records = feed.records
        .map(recordOf)
        .flatMap((record) => (record !== null && keep(record) ? [record] : []))
        .sort((a, b) => (a.paidAt < b.paidAt ? 1 : a.paidAt > b.paidAt ? -1 : 0));
    const checked = records
        .filter((record) => record.payeeCheck !== "unchecked" && record.payeeCheckedAt !== null)
        .sort((a, b) => ((a.payeeCheckedAt ?? "") < (b.payeeCheckedAt ?? "") ? 1 : -1))[0];
    return {
        records,
        payeeCheck:
            checked === undefined || checked.payeeCheck === "unchecked" || checked.payeeCheckedAt === null
                ? null
                : {source: checked.payeeCheck, at: checked.payeeCheckedAt},
    };
}

const verifiedOf = (feed: Feed): string[] | null =>
    Array.isArray(feed.verified_by) ? feed.verified_by.filter((one): one is string => typeof one === "string") : null;

/** One endpoint's view of the feed. Throws when the body is not a feed. */
export function x402EndpointView(body: unknown, canonical: string): X402EndpointView {
    const feed = feedOf(body);
    return {
        canonical,
        generatedAt: feed.generated_at,
        verifiedBy: verifiedOf(feed),
        counts: countsOf(feed.by_endpoint[canonical]),
        funding: fundingOf(feed.by_endpoint[canonical]),
        offers: offersOf(feed.by_endpoint[canonical]),
        declared: declaredOf(feed.by_endpoint[canonical]),
        ...recordsOf(feed, (record) => record.canonical === canonical),
        refused: refusedIn(feed, (entry) => entry.canonical === canonical),
    };
}

/** One endpoint in the feed's `by_endpoint`, as `/x402` lists it (the nav's x402 tab). */
export type X402EndpointRow = {canonical: string; counts: X402EndpointCounts};

/** The list `/x402` shows with nothing named: every endpoint the feed summarises, the most records first. */
export type X402EndpointList = {generatedAt: string; rows: X402EndpointRow[]};

/** Every endpoint the feed holds a summary for, most paid calls first, then by URL. Throws when the body is not a feed. */
export function x402EndpointList(body: unknown): X402EndpointList {
    const feed = feedOf(body);
    const rows: X402EndpointRow[] = [];
    for (const [canonical, summary] of Object.entries(feed.by_endpoint)) {
        const counts = countsOf(summary);
        if (counts !== null) rows.push({canonical, counts});
    }
    rows.sort((a, b) => b.counts.records - a.counts.records || (a.canonical < b.canonical ? -1 : a.canonical > b.canonical ? 1 : 0));
    return {generatedAt: feed.generated_at, rows};
}

/**
 * The records paid to one address on the feed's `by_payee_network`, and the feed's `by_payee` counts for it (task 156,
 * ADR `0208`). A feed older than schema 6 has no `by_payee`: its counts are `null`, and its records still list.
 * Throws when the body is not a feed.
 */
export function x402PayeeView(body: unknown, payee: string): X402PayeeView {
    const feed = feedOf(body);
    const {network} = x402PayeesOf(feed);
    const summary = isRecord(feed.by_payee) ? feed.by_payee[payee] : undefined;
    const listed = isRecord(summary) && Array.isArray(summary.endpoints) ? summary.endpoints.filter((one): one is string => typeof one === "string") : [];
    return {
        payee,
        network,
        generatedAt: feed.generated_at,
        verifiedBy: verifiedOf(feed),
        counts: countsOf(summary),
        funding: fundingOf(summary),
        endpoints: listed.map((canonical) => ({canonical, counts: countsOf(feed.by_endpoint[canonical])})),
        ...recordsOf(feed, (record) => record.network === network && x402PayeeOf(record.payTo) === payee),
        // As `by_payee` counts them (ADR `0210`): a payee only a reading of the endpoint's 402 named.
        refused: refusedIn(feed, (entry) => entry.network === network && entry.payeeCheck !== "unchecked" && x402PayeeOf(entry.payTo) === payee),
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
export async function fetchX402Feed(path: string = X402_FEED_PATH, fetcher: typeof fetch = fetch): Promise<unknown> {
    const response = await fetcher(path, {headers: {accept: "application/json"}});
    if (!response.ok) throw new Error(`the feed answered ${response.status}`);
    // Widening only: the body is narrowed by x402EndpointsOf and latestPaidBy, never trusted as a shape.
    return (await response.json()) as unknown;
}
