/**
 * What each x402 endpoint offers to be paid through, and what the feed's records paid through each (task 170, ADR
 * `0219`). Display only: no score reads it.
 *
 * A commenter (Felix, dev.to, 2026-12-09) asked for the unit under the endpoint to be **(rail, payee)**: one endpoint
 * can be paid on several networks, in several assets, under several schemes, to several addresses, and a payment that
 * went to an address no row of the feed names is an "unkeyed rail". So each endpoint's summary carries `offers`, one
 * entry per network, asset and recipient:
 *
 * 1. **From a reading of the endpoint's own `402`**, made when the feed is built (or, in ARP's sponsoring service, at
 *    start, after each x402 line and every 6 h): every EVM offer it names, with the schemes it names it under and the
 *    lowest amount it asks. Offers that differ only by scheme are one entry, because a settled transfer does not say
 *    which scheme it went through, so the records cannot be split between them.
 * 2. **From the endpoint's counted records** (a payee a reading named, ADR `0189`): `payers` and `volume` on that
 *    network, in that asset, to that recipient. A recipient the records paid and today's reading no longer names is
 *    an entry too, with `offered: false`.
 * 3. **`keyed`**: whether any counted record in the feed, of any endpoint, paid that recipient on that network. An
 *    offer with `keyed: false` is Felix's "unkeyed rail": the feed holds no payment to it.
 *
 * When no reading answered, `offers` is `null` and `offers_unread` says why: the entries are never guessed from the
 * records alone, since the records cannot say what the endpoint offers.
 */
import {getAddress} from "viem";

import type {X402SchemedOffer} from "./x402-terms.js";

/** One way an endpoint can be paid, by who it pays (ADR `0219`). */
export type X402EndpointOffer = {
    /** CAIP-2. */
    network: string;
    asset: string;
    /** The address paid, checksummed. */
    recipient: string;
    /** The schemes the reading names this offer under, sorted; empty when the reading does not name it. */
    schemes: string[];
    /** The lowest amount the reading asks here, in the asset's smallest unit; `null` when it does not name it. */
    price: string | null;
    /** The endpoint's reading names this network, asset and recipient. */
    offered: boolean;
    /** Some counted record in the feed, of any endpoint, paid this recipient on this network. */
    keyed: boolean;
    /** Distinct addresses among this endpoint's counted records paid here. */
    payers: number;
    /** What those records paid, in the asset's smallest unit. */
    volume: string;
};

/** The fields `offers` adds to each `by_endpoint` summary (ADR `0219`). */
export type X402EndpointOffers = {
    /** `null` when no reading answered; `offers_unread` says why. */
    offers: X402EndpointOffer[] | null;
    /** When the reading was made, ISO 8601, or `null` when there is none. */
    offers_read_at: string | null;
    offers_unread: string | null;
};

/** A reading of one endpoint's `402`: when (unix seconds) and its EVM offers. */
export type X402OffersReading = {at: number; offers: readonly X402SchemedOffer[]};

/** Every endpoint's reading, or why there is none. */
export type X402OffersRead = {
    byEndpoint: Record<string, X402OffersReading | {unread: string}>;
    /** Why an endpoint this read does not cover has no reading, when the read is older than the records served with it. */
    missing?: string;
};

/** `offers_unread` of an endpoint whose offers this build did not read. */
export const OFFERS_NOT_READ = "not read by this build";

/** `offers_unread` when the endpoint answered, and not with a `402` this reads. */
export const OFFERS_NO_402 = "the endpoint did not answer with a 402";

/** The part of a record the offers read. */
export type X402OfferRecord = {
    endpoint_canonical: string;
    network: string;
    asset: string;
    pay_to: string;
    payer: string;
    amount: string;
    payee_check: string;
};

const lower = (value: string) => value.toLowerCase();
const counted = (record: X402OfferRecord) => record.payee_check !== "unchecked";

/** Where one entry sits: network, asset and recipient, case aside. */
const slot = (network: string, asset: string, recipient: string) => `${network}|${lower(asset)}|${lower(recipient)}`;

/**
 * One endpoint's `offers`, from its reading and the feed's records (rules 1 to 3 above). Offered entries first, then by
 * network, asset and recipient.
 */
export function x402EndpointOffers(canonical: string, records: readonly X402OfferRecord[], reading: X402OffersReading): X402EndpointOffer[] {
    const keyed = new Set(records.filter(counted).map((record) => `${record.network}|${lower(record.pay_to)}`));
    type Entry = X402EndpointOffer & {wallets: Set<string>; paid: bigint};
    const entries = new Map<string, Entry>();
    const entryAt = (network: string, asset: string, recipient: string) => {
        const at = slot(network, asset, recipient);
        const found = entries.get(at);
        if (found !== undefined) return found;
        const made: Entry = {
            network,
            asset: getAddress(asset),
            recipient: getAddress(recipient),
            schemes: [],
            price: null,
            offered: false,
            keyed: keyed.has(`${network}|${lower(recipient)}`),
            payers: 0,
            volume: "0",
            wallets: new Set<string>(),
            paid: 0n,
        };
        entries.set(at, made);
        return made;
    };
    for (const offer of reading.offers) {
        const entry = entryAt(offer.network, offer.asset, offer.payTo);
        entry.offered = true;
        if (offer.scheme !== null && !entry.schemes.includes(offer.scheme)) entry.schemes.push(offer.scheme);
        if (entry.price === null || BigInt(offer.amount) < BigInt(entry.price)) entry.price = offer.amount;
    }
    for (const record of records) {
        if (record.endpoint_canonical !== canonical || !counted(record) || !/^[0-9]+$/.test(record.amount)) continue;
        const entry = entryAt(record.network, record.asset, record.pay_to);
        entry.wallets.add(lower(record.payer));
        entry.paid += BigInt(record.amount);
    }
    return [...entries.values()]
        .map(({wallets, paid, ...entry}) => ({...entry, schemes: [...entry.schemes].sort(), payers: wallets.size, volume: paid.toString()}))
        .sort(
            (a, b) =>
                Number(b.offered) - Number(a.offered) ||
                a.network.localeCompare(b.network) ||
                lower(a.asset).localeCompare(lower(b.asset)) ||
                lower(a.recipient).localeCompare(lower(b.recipient)),
        );
}

/** The fields a summary gets from `read`: its offers, or `null` and why. */
export function withOffers(canonical: string, records: readonly X402OfferRecord[], read: X402OffersRead | null): X402EndpointOffers {
    const reading = read?.byEndpoint[canonical];
    if (reading === undefined) return {offers: null, offers_read_at: null, offers_unread: read?.missing ?? OFFERS_NOT_READ};
    if ("unread" in reading) return {offers: null, offers_read_at: null, offers_unread: reading.unread};
    return {
        offers: x402EndpointOffers(canonical, records, reading),
        offers_read_at: new Date(reading.at * 1000).toISOString(),
        offers_unread: null,
    };
}

/**
 * Read each endpoint's `402` once, one after the other. `read` returns the reading, `null` when the endpoint answered
 * without a `402` this reads, and throws when it could not be asked; either way the endpoint gets a reason, and the
 * others are still read.
 */
export async function readX402Offers(
    endpoints: readonly string[],
    read: (endpoint: string) => Promise<X402OffersReading | null>,
): Promise<X402OffersRead> {
    const byEndpoint: X402OffersRead["byEndpoint"] = {};
    for (const endpoint of [...new Set(endpoints)].sort()) {
        try {
            byEndpoint[endpoint] = (await read(endpoint)) ?? {unread: OFFERS_NO_402};
        } catch (error) {
            byEndpoint[endpoint] = {unread: String(error instanceof Error ? error.message : error).slice(0, 200)};
        }
    }
    return {byEndpoint};
}
