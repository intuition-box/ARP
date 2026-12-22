import {normaliseToolUrl} from "./declare/tool-thing.js";
import {redactEndpointUrl} from "./endpoint-redaction.js";
import {WALLETS_TO_MOVE} from "./pulse-score.js";
import {movesTheOrder, type X402Feed, type X402PayeeSummary} from "./x402-feed.js";
import type {X402Observed} from "./x402-observed.js";

/**
 * One endpoint's part of ARP's x402 outcomes feed (task 173), for a check that runs before a payment and should not
 * download the whole feed. Nothing is recomputed: the summary is the feed's `by_endpoint` entry, the payees are the
 * feed's `by_payee` entries this endpoint's counted records paid, and `too_few_wallets` is the same test `coverage`
 * counts. A fact, never a verdict, and no order reads it.
 */
export const X402_ENDPOINT_READ_SCHEMA = "arp.x402-endpoint/1";

export const X402_ENDPOINT_READ_NOTE =
    "One endpoint's summary from ARP's x402 outcomes feed, as the feed counts it. too_few_wallets says no outcome is said by enough distinct paying wallets to move an order, which says nothing of trust. summary is null when the feed holds no record of this endpoint.";

export type X402EndpointRead = {
    schema: typeof X402_ENDPOINT_READ_SCHEMA;
    generated_at: string;
    /** The feed this is read from, whose schema page defines every field of `summary`. */
    feed: {path: string; schema: X402Feed["schema"]};
    endpoint_canonical: string;
    wallets_to_move: number;
    too_few_wallets: boolean;
    /** The feed's `by_endpoint` entry, or `null` when it holds none. */
    summary: X402Feed["by_endpoint"][string] | null;
    by_payee_network: string;
    /** The feed's `by_payee` entries whose `endpoints` include this one, keyed as there. */
    payees: Record<string, X402PayeeSummary>;
    verified_by: string[] | null;
    note: string;
    /** What the public record already says (task 176, ADR `0222`), where the service reads it. Absent otherwise. */
    observed?: X402Observed;
};

/** The URL as the feed keys it, values removed and normalised, or `null` when it has no such form. */
export function x402EndpointCanonical(url: string): string | null {
    if (url.trim().length === 0) return null;
    try {
        return normaliseToolUrl(redactEndpointUrl(url.trim()));
    } catch {
        return null;
    }
}

/** One endpoint's read out of an assembled feed, `canonical` as {@link x402EndpointCanonical} gives it. */
export function x402EndpointRead(feed: X402Feed, canonical: string, feedPath: string): X402EndpointRead {
    const records = feed.records.filter((record) => record.endpoint_canonical === canonical);
    const payees = Object.fromEntries(Object.entries(feed.by_payee).filter(([, summary]) => summary.endpoints.includes(canonical)));
    return {
        schema: X402_ENDPOINT_READ_SCHEMA,
        generated_at: feed.generated_at,
        feed: {path: feedPath, schema: feed.schema},
        endpoint_canonical: canonical,
        wallets_to_move: WALLETS_TO_MOVE,
        too_few_wallets: !movesTheOrder(records),
        summary: feed.by_endpoint[canonical] ?? null,
        by_payee_network: feed.by_payee_network,
        payees,
        verified_by: feed.verified_by,
        note: X402_ENDPOINT_READ_NOTE,
    };
}
