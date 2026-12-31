/**
 * What the public record already says about an x402 endpoint, before anyone writes a line (task 176, ADR `0222`,
 * observed first). Two sources, kept apart and never summed:
 *
 * 1. **A third party's list**: Coinbase's x402 discovery list ({@link X402_LISTED_SOURCE}) publishes, per resource,
 *    calls and distinct payers over 30 days. They are Coinbase's figures, quoted with the time the list updated
 *    them, never re-derived. How they are counted is not stated on the list, and on 2026-12-22 they were 3.8 to 35
 *    times the transfers seen on chain for the ten most called payees (`scripts/measure/x402-observed.ts`).
 * 2. **The chain the payment settles on**: USDC `Transfer` logs to the endpoint's payee over a window. A transfer to
 *    a payee is not proof of a call to this endpoint: a payee can serve several, or take other USDC.
 *
 * Display only: no score, floor or order reads either. A fact, never a verdict.
 */
import {getAddress, type Address} from "viem";

import {x402EndpointCanonical} from "./x402-endpoint-read.js";
import type {X402FundingReads} from "./x402-funding.js";

export const X402_LISTED_SOURCE = "https://api.cdp.coinbase.com/platform/v2/x402/discovery/resources";

/** One way the list says a resource is paid. */
export type X402ListedPayee = {network: string; asset: Address; pay_to: Address};

/** One resource as the list states it. */
export type X402Listed = {
    calls_30d: number;
    payers_30d: number;
    /** When the list last updated the resource, as it says. */
    updated_at: string | null;
    payees: X402ListedPayee[];
};

/** The list, keyed by the feed's canonical form of each resource's URL. */
export type X402ListedIndex = Record<string, X402Listed>;

const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0);

/**
 * The list's items, keyed by canonical URL. An item with no readable URL, or no payee with a valid address, is kept
 * only for what it holds. Two items with one canonical URL (a URL with a query value removed) are summed, which is
 * the one sum made here: they are the same endpoint as the feed keys it.
 */
export function x402ListedIndex(items: readonly unknown[]): X402ListedIndex {
    const index: X402ListedIndex = {};
    for (const raw of items) {
        if (typeof raw !== "object" || raw === null) continue;
        const item = raw as {resource?: unknown; accepts?: unknown; quality?: unknown; lastUpdated?: unknown}; // narrowed field by field below
        if (typeof item.resource !== "string") continue;
        const canonical = x402EndpointCanonical(item.resource);
        if (canonical === null) continue;
        const quality = (typeof item.quality === "object" && item.quality !== null ? item.quality : {}) as Record<string, unknown>; // an object, just checked
        const payees: X402ListedPayee[] = [];
        for (const accept of Array.isArray(item.accepts) ? item.accepts : []) {
            if (typeof accept !== "object" || accept === null) continue;
            const {network, asset, payTo} = accept as Record<string, unknown>; // an object, just checked
            if (typeof network !== "string" || typeof asset !== "string" || typeof payTo !== "string") continue;
            try {
                const payee = {network, asset: getAddress(asset), pay_to: getAddress(payTo)};
                if (!payees.some((one) => one.network === payee.network && one.asset === payee.asset && one.pay_to === payee.pay_to)) payees.push(payee);
            } catch {
                continue;
            }
        }
        const entry = index[canonical];
        const updated = typeof item.lastUpdated === "string" ? item.lastUpdated : null;
        if (entry === undefined) {
            index[canonical] = {calls_30d: count(quality["l30DaysTotalCalls"]), payers_30d: count(quality["l30DaysUniquePayers"]), updated_at: updated, payees};
            continue;
        }
        entry.calls_30d += count(quality["l30DaysTotalCalls"]);
        entry.payers_30d += count(quality["l30DaysUniquePayers"]);
        if (updated !== null && (entry.updated_at === null || updated > entry.updated_at)) entry.updated_at = updated;
        for (const payee of payees) {
            if (!entry.payees.some((one) => one.network === payee.network && one.asset === payee.asset && one.pay_to === payee.pay_to)) entry.payees.push(payee);
        }
    }
    return index;
}

/** Every page of the list, `pageSize` at a time, up to `maxPages`. A page that fails fails the read. */
export async function readX402Listed(
    page: (offset: number, limit: number) => Promise<unknown>,
    pageSize = 1000,
    maxPages = 200,
): Promise<X402ListedIndex> {
    const items: unknown[] = [];
    for (let at = 0; at < maxPages; at += 1) {
        const body = (await page(at * pageSize, pageSize)) as {items?: unknown; pagination?: {total?: unknown}} | null; // narrowed below
        const got = Array.isArray(body?.items) ? body.items : [];
        items.push(...got);
        const total = typeof body?.pagination?.total === "number" ? body.pagination.total : 0;
        if (got.length === 0 || (at + 1) * pageSize >= total) break;
    }
    return x402ListedIndex(items);
}

/** What the chain shows paid to one payee over a window. */
export type X402ChainObserved = {
    network: string;
    asset: Address;
    pay_to: Address;
    window_days: number;
    from_block: string;
    to_block: string;
    transfers: number;
    distinct_payers: number;
    payers_more_than_once: number;
    /** The share of the transfers sent by the wallet that sent the most; `null` with no transfer. */
    largest_payer_share: number | null;
    /** In the asset's smallest unit. */
    volume: string;
    read_at: string;
};

/** The figures over a list of transfers to one payee. */
export function summariseTransfers(transfers: readonly {from: Address; value: bigint}[]) {
    const counts = new Map<string, number>();
    let volume = 0n;
    for (const one of transfers) {
        counts.set(one.from, (counts.get(one.from) ?? 0) + 1);
        volume += one.value;
    }
    let largest = 0;
    for (const n of counts.values()) if (n > largest) largest = n;
    return {
        transfers: transfers.length,
        distinct_payers: counts.size,
        payers_more_than_once: [...counts.values()].filter((n) => n > 1).length,
        largest_payer_share: transfers.length === 0 ? null : Number((largest / transfers.length).toFixed(3)),
        volume: volume.toString(),
    };
}

/**
 * What an RPC says when a range holds more logs than one answer carries: PublicNode's "query exceeds max results 20000"
 * (2026-12-22), and the wordings other providers use. Any other error, a rate limit among them, is thrown as it is:
 * splitting would only send more requests.
 */
const TOO_MANY_RESULTS = /exceeds max results|more than \d+ results|query returned more than|block range|range is too (large|wide)|response size/i;

/** Why a chain read gave no figure. */
export const CHAIN_TOO_BUSY = "more transfers than one read covers: the payee was not counted";

/**
 * The transfers of `asset` to `payTo` over the last `days`, read `span` blocks a call. A range the RPC says holds too
 * many results is halved until it is one block; any other refusal is thrown; past `maxCalls` calls the read gives up and says so, rather than serving a part.
 */
export async function readX402ChainObserved(args: {
    reads: Pick<X402FundingReads, "getBlockNumber" | "getTransfers">;
    network: string;
    asset: Address;
    payTo: Address;
    days: number;
    blockSeconds: number;
    span: bigint;
    maxCalls: number;
    now: () => number;
    /** The last block read; read from the chain when absent. A caller reading several payees passes one, so all share a window. */
    head?: bigint;
}): Promise<X402ChainObserved | {unread: string}> {
    const head = args.head ?? (await args.reads.getBlockNumber());
    const back = BigInt(Math.round((args.days * 86_400) / args.blockSeconds));
    const from = head > back ? head - back : 0n;
    let calls = 0;
    const got: {from: Address; value: bigint}[] = [];
    const range = async (start: bigint, end: bigint): Promise<boolean> => {
        calls += 1;
        if (calls > args.maxCalls) return false;
        try {
            const logs = await args.reads.getTransfers({asset: args.asset, to: args.payTo, fromBlock: start, toBlock: end});
            for (const log of logs) got.push({from: log.from, value: log.value});
            return true;
        } catch (error) {
            if (end <= start || !TOO_MANY_RESULTS.test(String(error))) throw error;
            const middle = (start + end) / 2n;
            return (await range(start, middle)) && (await range(middle + 1n, end));
        }
    };
    for (let start = from; start <= head; start += args.span) {
        const end = start + args.span - 1n > head ? head : start + args.span - 1n;
        if (!(await range(start, end))) return {unread: CHAIN_TOO_BUSY};
    }
    return {
        network: args.network,
        asset: args.asset,
        pay_to: args.payTo,
        window_days: args.days,
        from_block: from.toString(),
        to_block: head.toString(),
        ...summariseTransfers(got),
        read_at: new Date(args.now()).toISOString(),
    };
}

export const X402_OBSERVED_NOTE =
    "What the public record says about this endpoint before anyone writes a line, from two sources kept apart: listed is a third party's list, quoted as it states it, and chain is the transfers to the endpoint's payee on the chain it settles on. A transfer to a payee is not proof of a call to this endpoint. Neither is a verdict, and no order reads either (ADR 0222).";

/** The `observed` block of one endpoint's read (task 176). A source with nothing to say is `null` with why. */
export type X402Observed = {
    note: string;
    /** The list's entry for this endpoint, with the time ARP read the list. */
    listed: {source: string; read_at: string; resource: X402Listed} | null;
    listed_unread?: string;
    chain: X402ChainObserved | null;
    chain_unread?: string;
};

/**
 * What the list says about one payee (task 178): how many of its resources name it, on one network and asset, and
 * their calls summed. Calls add up across resources; payers do not, since one wallet can pay several, so the list's
 * payer figures are left out here rather than summed into a count of nothing.
 */
export type X402ListedForPayee = {
    resources: number;
    calls_30d: number;
    /** The latest time the list updated any of them, as it says. */
    updated_at: string | null;
};

/** The list grouped by payee, keyed by the checksummed `pay_to`, over one network and asset. */
export function x402ListedByPayee(index: X402ListedIndex, network: string, asset: Address): Map<string, X402ListedForPayee> {
    const byPayee = new Map<string, X402ListedForPayee>();
    for (const resource of Object.values(index)) {
        const named = new Set(resource.payees.filter((one) => one.network === network && one.asset === asset).map((one) => one.pay_to));
        for (const payTo of named) {
            const entry = byPayee.get(payTo) ?? {resources: 0, calls_30d: 0, updated_at: null};
            entry.resources += 1;
            entry.calls_30d += resource.calls_30d;
            if (resource.updated_at !== null && (entry.updated_at === null || resource.updated_at > entry.updated_at)) entry.updated_at = resource.updated_at;
            byPayee.set(payTo, entry);
        }
    }
    return byPayee;
}

export const X402_PAYEE_OBSERVED_NOTE =
    "What the public record says about this payee before anyone writes a line, from two sources kept apart: listed is a third party's list, the resources that name this address and their calls summed, quoted as it states them, and chain is the transfers to this address on the chain it settles on, whatever they paid for. Neither is a verdict, and no order reads either (ADR 0222).";

/** The `observed` block of one payee's read (task 178). A source with nothing to say is `null` with why. */
export type X402PayeeObserved = {
    note: string;
    listed: {source: string; read_at: string; payee: X402ListedForPayee} | null;
    listed_unread?: string;
    chain: X402ChainObserved | null;
    chain_unread?: string;
};

export const X402_FEED_OBSERVED_NOTE =
    "What ARP read on the chain about payees before any line, apart from the records (task 231, ADR 0252): for each payee, the transfers of the asset to it over the window, whoever they paid for, read by ARP's sponsoring service from the chain's logs. A transfer is not proof of a call to any one endpoint. endpoints are the URLs the x402 list names this payee for, at most 20, its own figures left out. Display only: no record, count or order in this feed reads it (ADR 0222).";

/** The endpoints a payee is named for, at most this many in the feed. */
export const X402_FEED_OBSERVED_ENDPOINTS = 20;

/** One payee's chain read in the feed: {@link X402ChainObserved} without what the block names once. */
export type X402FeedObservedPayee = Omit<X402ChainObserved, "network" | "asset" | "pay_to"> & {
    /** The list's URLs naming this payee, canonical, sorted, at most {@link X402_FEED_OBSERVED_ENDPOINTS}. */
    endpoints: string[];
    /** How many of the list's URLs name it, all of them. */
    endpoints_named: number;
};

/** The feed's `observed` block (task 231): the payees ARP read on one network and asset, by checksummed address. */
export type X402FeedObserved = {
    note: string;
    network: string;
    asset: Address;
    payees: Record<string, X402FeedObservedPayee>;
};

/**
 * The feed's `observed` block from the chain reads held and the list's URLs by payee. A read on another network or
 * asset is left out; payees are sorted by lowercased address, so two builds from one state are one file.
 */
export function x402FeedObserved(
    network: string,
    asset: Address,
    reads: Iterable<X402ChainObserved>,
    urlsByPayee: ReadonlyMap<string, readonly string[]>,
): X402FeedObserved {
    const payees: Record<string, X402FeedObservedPayee> = {};
    const kept = [...reads].filter((read) => read.network === network && read.asset.toLowerCase() === asset.toLowerCase());
    const key = (read: X402ChainObserved) => read.pay_to.toLowerCase();
    kept.sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
    for (const {network: _network, asset: _asset, pay_to, ...figures} of kept) {
        const urls = [...(urlsByPayee.get(pay_to) ?? [])].sort();
        payees[pay_to] = {...figures, endpoints: urls.slice(0, X402_FEED_OBSERVED_ENDPOINTS), endpoints_named: urls.length};
    }
    return {note: X402_FEED_OBSERVED_NOTE, network, asset, payees};
}

/** The list's canonical URLs by the checksummed payee they name on one network and asset. */
export function x402ListedUrlsByPayee(index: X402ListedIndex, network: string, asset: Address): Map<string, string[]> {
    const byPayee = new Map<string, string[]>();
    for (const [url, resource] of Object.entries(index)) {
        const named = new Set(resource.payees.filter((one) => one.network === network && one.asset === asset).map((one) => one.pay_to));
        for (const payTo of named) {
            const urls = byPayee.get(payTo) ?? [];
            urls.push(url);
            byPayee.set(payTo, urls);
        }
    }
    return byPayee;
}

