import {
    isRecord,
    readRecord,
    readString,
    X402_LEVELS_BY_ID_QUERY,
    X402_PAYMENT_LEVELS_QUERY,
    X402_REASONS_QUERY,
    X402_REFUSED_LEVELS_QUERY,
    type GraphqlTransport,
} from "@arp-protocol/graphql";
import {getAddress, recoverTypedDataAddress, type Address, type Hex, type TypedDataDefinition} from "viem";

import {normaliseToolUrl} from "./declare/tool-thing.js";
import {BUYER_SIDE_REASONS, isUsageOutcome, isUsageReason, PAYMENT_REFUSED, type UsageOutcome} from "./declare/usage-context.js";
import {redactEndpointUrl} from "./endpoint-redaction.js";
import {
    isBuyerLineRequest,
    buyerOfSubjectLabel,
    isRefusedLineRequest,
    lineTermsOf,
    readArchivedLineRequest,
    refusedTermsOf,
    type LineRequestTypedDataJson,
    type SignedLineRequest,
} from "./sponsor/line.js";
import {WALLETS_TO_MOVE} from "./pulse-score.js";
import {privateProbeTarget} from "./verify/probe.js";
import type {X402Funding, X402FundingRead} from "./x402-funding.js";
import {withDeclared, type DeclaredWalletList, type X402EndpointDeclared} from "./x402-declared.js";
import {withOffers, type X402EndpointOffers, type X402OffersRead} from "./x402-offers.js";
import {
    checkX402Payment,
    exactEndpointNamesTool,
    parsePaymentAtomLabel,
    parsePaymentLevelLabel,
    paymentAtomLabel,
    type X402NetworkPolicy,
    type X402Transfer,
    type X402TransferReads,
} from "./x402-payment.js";
import type {X402FeedObserved} from "./x402-observed.js";
import type {PayeeSource, X402Terms} from "./x402-terms.js";

/**
 * The x402 outcomes feed (task 89, ADR `0159`): every line about an endpoint that names its payment,
 * kept only when the payment checks out on its own chain when the feed is built.
 *
 * Built for a reader outside ARP: x402 Doctor shows "N paid, M got nothing" beside its verdict, and
 * verifies each settlement itself (the backlog's x402 section, kept outside this repository). So a record carries what that check
 * needs: the endpoint, the outcome, the settlement transaction, its network and the dates.
 *
 * **The endpoint is the URL the payer called** (task 93, ADR `0162`), as the payment level carries it:
 * `http`, `www.`, a trailing slash and the query's order kept, because Doctor matches on that URL. The
 * tool atom's canonical URL (`normaliseToolUrl`) is beside it, and the exact one is kept only when it
 * normalises to it. A line written before task 93 names no exact URL: its `endpoint` is `null`.
 *
 * **No value is ever republished** (task 119, ADR `0186`): both URLs go through `redactEndpointUrl` as
 * they are read, whatever the line wrote, so a query value, an email or an address in a path never
 * reaches the file. A line whose URLs no longer agree once reduced, or that carries credentials, is
 * counted in `skipped`. Schema 3 because `endpoint` and `endpoint_canonical` changed meaning.
 *
 * **What a record proves:** a payment of an accepted asset, from the wallet that wrote the line (or
 * that agent's `agentWallet`), and that wallet's word about the outcome. **Not** that the endpoint
 * delivered or failed to: that is the payer's claim. That the recipient is the endpoint's own payee only
 * when `payee_check` is not `unchecked` (below), and then as far as the reading it names goes.
 *
 * **The request the writer signed** (task 121, ADR `0188`): a line ARP's sponsoring service wrote rests
 * on an EIP-712 `LineRequest` the agent signed, which names the payment and the outcome. The service
 * keeps it, and the feed carries it as `signed_request`, so a reader recovers the signer itself and needs
 * no word of ARP's: `signed_by_payer` is what {@link signedByPayer} says of the two. Added fields, so the
 * schema stays 3: no field changed meaning.
 *
 * **The payment went to the endpoint, for its price** (task 122, ADR `0189`): a version 5 request names the
 * terms the payer paid against (`payTo`, `asset`, `price`, `termsAt`). The feed checks the transfer against
 * them again, and leaves a record out when it does not match. Whether the terms are the endpoint's, ARP's
 * sponsoring service checked when it wrote the line, against its probe's dated reading or a live read, and
 * kept the answer beside the request: `payee_check` is `probe`, `live` or `unchecked`. `by_endpoint` counts
 * only the checked records, with the unchecked ones beside them. Schema 4, because `by_endpoint` changed meaning.
 *
 * **A failure on the buyer's side is not the endpoint's** (task 150, ADR `0205`): a record whose reasons are all
 * `timed-out` or `proof-only` stays in `records`, and `by_endpoint` counts it in `buyer_side`, never in `failed`.
 * Schema 5, because `failed` changed meaning and `buyer_side` is new.
 *
 * **Lines ARP's sponsoring service verified** (task 154, ADR `0206`): with `verifiers`, a line counts only when its
 * payment level was created by one of those addresses, which holds the level's opening position. The service
 * creates that level only after it checked the payment on its own chain and the payee, and keeps the signed
 * request, so the set is "x402 lines the service verified", and anyone reproduces it from the chain. The service
 * appends each record as it writes the line ({@link x402FeedRecordOf}, {@link assembleX402Feed}); a rebuild from
 * the chain with the same verifiers gives the same records. A line written on Intuition without the service is
 * still public there, and not in this feed. `reason` is the signed request's when one is kept and the writer
 * stands behind it on chain: the chain hangs every reason and every payment of one outcome on that outcome, so
 * two paid lines sharing an outcome cannot be told apart there. Added fields, so the schema stays 5.
 *
 * **The same records, by payee** (task 156, ADR `0208`): `by_payee` is keyed by the checksummed `pay_to`, over the
 * records of one network, `by_payee_network` (Base `eip155:8453` in the main feed): an address is one account per
 * chain, so two chains are never added under it. It counts as `by_endpoint` does, and lists the canonical endpoints
 * whose own reading named that address as their payee. Schema 6: a new aggregate a reader checking the schema meets.
 *
 * **Refused attempts, apart** (task 158, ADR `0210`): a line with the reason `payment-refused` says an x402 payment
 * was refused or failed before it settled. It names no payment, so it is the agent's word and nothing backs it. It is
 * listed in `refused_records`, never in `records`, and counted in `refused` in `by_endpoint` and `by_payee`, never in
 * `worked`, `failed`, `no_delivery` or `buyer_side`. On chain it is found by its reason level, `(outcome, because,
 * payment-refused)`, created by ARP's sponsoring service; one such level per agent, endpoint and domain, so a second
 * refusal by the same agent adds no record. Schema 7: a new list and a new count.
 *
 * **A buyer's line, backed by its signature** (task 163, ADR `0214`, `0215`): a wallet that paid and holds no agent
 * signs one request; ARP's sponsoring service writes the line about the wallet's own account atom,
 * `caip10:<network paid on>:<payer>`, and holds every level's position itself. No wallet but ARP's stands behind such
 * a line on chain, so it is kept only when the request the service kept for its payment is a buyer's
 * ({@link isBuyerLineRequest}), signed by the payer, about this payment and these words, and the line is about that
 * payer's account on the network it paid on ({@link buyerOfSubjectLabel}). `backed_by` says which: `position` (the writer holds shares on every level)
 * or `signature` (the payer's signed request, in `signed_request`, is all that stands behind it). An added field, and
 * `writer` is the payer in both cases, so the schema stays 7: the hook CLI 0.0.11 installed reads 5 to 7 only.
 *
 * **Where the payers' money came from** (task 167, ADR `0218`): each summary in `by_endpoint` and `by_payee` carries
 * `funding`, read from the paying chain's transfer logs by `x402-funding.ts`, or `null` with `funding_unread` saying
 * why. Display only: no score reads it. And `coverage` counts the endpoints and payees where no outcome is said by
 * {@link WALLETS_TO_MOVE} distinct wallets: too few wallets to move the order, which says nothing of trust. Added
 * fields, so the schema stays 7, which the hook CLI 0.0.11 and 0.0.12 installed still read.
 *
 * **What each endpoint offers, by recipient** (task 170, ADR `0219`): each summary in `by_endpoint` carries `offers`,
 * one entry per network, asset and recipient its `402` names or its counted records paid, with the schemes, the
 * price, the payers and the volume there, and `keyed: false` when no counted record in the feed paid that recipient
 * (`x402-offers.ts`). `null` with `offers_unread` when no reading answered. Added fields: the schema stays 7.
 *
 * **The seller's own wallets** (task 171): each summary in `by_endpoint` carries `declared`, how many of its counted
 * payers and how much of its volume are on the wallet list its seller publishes, from ARP's dated copy
 * (`x402-declared.ts`), or `null` when ARP knows no list for the endpoint's host. An added field: the schema stays 7.
 *
 * **Coverage by activity** (task 172): `coverage` also says how many of the counted paid calls, and how much of the money
 * per network and asset, sit at endpoints below the floor, so the share of endpoints there reads with the share of
 * activity beside it. Added fields: the schema stays 7.
 */
export const X402_FEED_SCHEMA = "arp.x402-outcomes/7";

/** What stands behind an x402 line (task 163, ADR `0214`): the writer's position, or a buyer's signature alone. */
export type X402Backing = "position" | "signature";

/** The network `by_payee` counts in the main feed (ADR `0208`): Base, the one the main feed reads by default. */
export const X402_PAYEE_NETWORK = "eip155:8453";

export type X402FeedRecord = {
    /**
     * The URL the payer called, as the line names it with its values removed (`redactEndpointUrl`, ADR
     * `0186`), or `null` for a line written before task 93 (ADR `0162`), which named none: unknown, never
     * guessed from the canonical form.
     */
    endpoint: string | null;
    /**
     * The tool atom's URL with its values removed, in `normaliseToolUrl`'s form: https, no `www.`, no
     * trailing `/`, query names sorted. Two URLs that differ only in values have one.
     */
    endpoint_canonical: string;
    outcome: UsageOutcome;
    /** The closed reason the writer gave, or `null`. Several, sorted and joined by a comma. */
    reason: string | null;
    /** The domain the line names, or `null`. */
    domain: string | null;
    settlement_tx: Hex;
    /** CAIP-2. */
    network: string;
    payer: Address;
    pay_to: Address;
    /** In the asset's smallest unit, as a decimal string. */
    amount: string;
    asset: Address;
    /** The settlement block's time, ISO 8601. */
    paid_at: string;
    /**
     * The wallet that stands behind every level of the line: by its position, or, when `backed_by` is `signature`, by the
     * request it signed (task 163, ADR `0214`), and then it is the payer.
     */
    writer: Address;
    /**
     * What stands behind the line (task 163, ADR `0214`): `position`, the writer's shares on every level; `signature`,
     * a buyer's signed request alone, the positions being ARP's sponsoring service's. A `signature` record always has
     * `signed_by_payer` true.
     */
    backed_by: X402Backing;
    /** The payment level's triple id on the trace chain: `(outcome, paid with, payment)`. */
    line_id: Hex;
    /** When the payment level was written, as the index says. */
    written_at: string;
    /**
     * The `LineRequest` ARP's sponsoring service kept for this payment, as typed data and its signature (ADR
     * `0188`). `null` when the feed was built without the service's store, or when the service kept none for
     * this payment: a line it wrote before it kept requests, or one written without it. A kept request can be
     * one whose send reverted; `signed_by_payer` says whether its words are this line's.
     */
    signed_request: X402SignedRequest | null;
    /** {@link signedByPayer} over this record: a reader recomputes it from the record alone. */
    signed_by_payer: boolean;
    /**
     * The price the payer signed it paid against, the `402`'s `amount` in the asset's smallest unit (ADR `0189`),
     * or `null` when no version 5 request is kept for this payment. `amount` is at least this, or no record.
     */
    price: string | null;
    /**
     * Which reading the sponsoring service found the signed terms in when it wrote the line: ARP's probe's,
     * from before the payment, or a live read of the `402`. `unchecked` when neither could be read, or no
     * terms were signed: such a record is not counted in `by_endpoint` as a payment to the endpoint.
     */
    payee_check: PayeeSource;
    /** When the reading `payee_check` names was made, ISO 8601, or `null` when `unchecked`. */
    payee_checked_at: string | null;
};

/**
 * A refused attempt (task 158, ADR `0210`): an x402 payment refused or failed before it settled, in the agent's word.
 * **No payment backs it**: `payment` is always `null`. The terms are the `402`'s the agent signed it was refused
 * against, when it saw them; `payee_check` says whether a reading of the endpoint's own `402` named them.
 */
export type X402RefusedRecord = {
    /** The URL the agent called, values removed, as its signed request names it; `null` when no request is kept. */
    endpoint: string | null;
    endpoint_canonical: string;
    outcome: "failed";
    reason: typeof PAYMENT_REFUSED;
    domain: string | null;
    /** Always `null`: nothing settled. */
    payment: null;
    /** CAIP-2, from the signed `payTo`'s CAIP-10 prefix, or `null` when no terms were signed. */
    network: string | null;
    pay_to: Address | null;
    asset: Address | null;
    /** The `402`'s `amount` the agent was refused against, in the asset's smallest unit, or `null`. */
    price: string | null;
    /** When the agent received those terms, ISO 8601, or `null`. */
    terms_at: string | null;
    /** The wallet that stands behind every level of the line. */
    writer: Address;
    /** The reason level's triple id on the trace chain: `(outcome, because, payment-refused)`. */
    line_id: Hex;
    written_at: string;
    signed_request: X402SignedRequest | null;
    /** {@link signedByWriter} over this record. */
    signed_by_writer: boolean;
    payee_check: PayeeSource;
    payee_checked_at: string | null;
};

/**
 * Whether a record is a failure on the buyer's side of the call (ADR `0205`): every reason it gives is `timed-out`
 * or `proof-only`. A failure that also names a reason against the endpoint stays the endpoint's.
 */
function buyerSide(record: Pick<X402FeedRecord, "outcome" | "reason">): boolean {
    if (record.outcome !== "failed" || record.reason === null || record.reason === "") return false;
    return record.reason.split(",").every((reason) => isUsageReason(reason) && BUYER_SIDE_REASONS.has(reason));
}

/** EIP-712 typed data in JSON and the signature over it: viem's `verifyTypedData` takes both as they are. */
export type X402SignedRequest = {typed_data: LineRequestTypedDataJson; signature: Hex};

/** Where the signed requests are read: ARP's sponsoring service, `GET /line-request?payment=<label>`. */
export type X402SignedRequests = {
    /** Named in the feed as `signed_requests_from`. */
    source: string;
    /**
     * The request the service kept for this payment label, or `null` when it kept none. Throws on an outage.
     * Since ADR `0189` the answer also carries `payee_check` and `payee_checked_at` (unix seconds).
     */
    read(payment: string): Promise<unknown>;
    /**
     * The request kept for a refused attempt's reason level, `GET /line-request?line=<id>` (ADR `0210`), with its payee
     * check beside it, or `null`. Absent, no refused record carries a request. Throws on an outage.
     */
    readRefused?(lineId: string): Promise<unknown>;
};

/** Counted over the records whose `payee_check` is not `unchecked`; those are in `unchecked` alone (ADR `0189`). */
export type X402EndpointSummary = {
    /** Records whose payment the endpoint's own reading names as its payee. */
    records: number;
    worked: number;
    /** Failures held against the endpoint: every failure but those on the buyer's side. */
    failed: number;
    no_delivery: number;
    /** Failures whose every reason is on the buyer's side, `timed-out` or `proof-only` (ADR `0205`): not in `failed`. */
    buyer_side: number;
    /** Distinct paying addresses. Several can be one person. */
    payers: number;
    /** Records about this endpoint whose payee no reading confirmed, counted in nothing above. */
    unchecked: number;
    /**
     * Refused attempts (ADR `0210`), from `refused_records`: in nothing above, and backed by no payment. By endpoint every
     * one counts; by payee only those whose terms a reading of the endpoint's `402` named, on `by_payee_network`.
     */
    refused: number;
    /**
     * Where the counted payers' money came from (task 167, ADR `0218`): figures and definitions, never a verdict, and
     * read by no score. `null` when it was not read; `funding_unread` says why.
     */
    funding: X402Funding | null;
    /** Why `funding` is `null`, or `null` when it is not. */
    funding_unread: string | null;
};

/**
 * How much of the feed can move an order at all (task 167, ADR `0218`): an endpoint or a payee where no outcome is said
 * by {@link WALLETS_TO_MOVE} distinct paying wallets has too few wallets to move the order. A missing mark there is the
 * floor, not a signal, and the floor says nothing of trust.
 */
export type X402Coverage = {
    wallets_to_move: number;
    endpoints: number;
    endpoints_too_few_wallets: number;
    payees: number;
    payees_too_few_wallets: number;
    /**
     * The activity on both sides of the floor (task 172), from a reader of the feed (Phoenix, dev.to, 2026-12-11): the
     * share of endpoints below it says little alone, because they can carry almost none of the paid calls. `records`
     * counts the paid calls `by_endpoint` counts (a payee a reading named), `records_too_few_wallets` those of them
     * whose endpoint is below the floor.
     */
    records: number;
    records_too_few_wallets: number;
    /**
     * The same split in money, one entry per network and asset, never added across them: `volume` and
     * `volume_too_few_wallets` in the asset's smallest unit.
     */
    volume: {network: string; asset: string; volume: string; volume_too_few_wallets: string}[];
};

/**
 * One payee's records (ADR `0208`), counted as {@link X402EndpointSummary} is: over the records whose `payee_check` is
 * not `unchecked`, those in `unchecked` alone.
 */
export type X402PayeeSummary = X402EndpointSummary & {
    /** The canonical endpoints of the counted records, sorted: each one's own reading named this address as its payee. */
    endpoints: string[];
};

export type X402Feed = {
    schema: typeof X402_FEED_SCHEMA;
    generated_at: string;
    /** Where the lines are: the trace chain, never the paying one. */
    trace: {chain: string; graphql: string};
    networks: string[];
    note: string;
    records: X402FeedRecord[];
    /** Refused attempts, apart from `records` (ADR `0210`): the agent's word, no payment behind it. */
    refused_records: X402RefusedRecord[];
    /**
     * Keyed by `endpoint_canonical`, so every spelling of one endpoint counts once, old lines included. Each carries
     * what the endpoint offers to be paid through, by recipient (ADR `0219`).
     */
    by_endpoint: Record<string, X402EndpointSummary & X402EndpointOffers & X402EndpointDeclared>;
    /** The network `by_payee` counts, CAIP-2 (ADR `0208`). */
    by_payee_network: string;
    /** Keyed by the checksummed `pay_to`, over the records on `by_payee_network` only. */
    by_payee: Record<string, X402PayeeSummary>;
    /** How many endpoints and payees have too few wallets to move the order (ADR `0218`). */
    coverage: X402Coverage;
    /** Lines that name a payment and are left out, by why. */
    skipped: {count: number; reasons: Record<string, number>};
    /** The read hit a limit, so the feed may miss lines. */
    truncated: boolean;
    /** Where `signed_request` was read, or `null` when this build read no signed request at all. */
    signed_requests_from: string | null;
    /**
     * The addresses whose payment levels the records come from: ARP's sponsoring service, which created each level
     * after it verified the payment (ADR `0206`). `null` when the feed was built with no such filter.
     */
    verified_by: string[] | null;
    /**
     * What ARP's sponsoring service read on the chain about payees before any line (task 231, ADR `0252`), apart from
     * every record and count. Present in the feed the service serves; absent in a rebuild from the chain alone, which
     * holds no such read. An added field: the schema stays 7.
     */
    observed?: X402FeedObserved;
};

/** The holder and `agentWallet` of the agent an identity atom names, or `null` when it names none this reader can read. */
export type X402AgentKeys = (identity: {atomId: string; label: string | null}) => Promise<{
    owner: Address;
    agentWallet: Address | null;
} | null>;

export type X402FeedConfig = {
    transport: GraphqlTransport;
    trace: {chain: string; graphql: string};
    predicates: {paidWith: string; hasOutcome: string; because: string; inContextOf: string; uses: string};
    /** ARP's own wallets: they pay for sponsored lines and say nothing by it (ADR `0144`). */
    payers: readonly string[];
    policy: X402NetworkPolicy;
    readsFor(network: string): X402TransferReads;
    agentKeys?: X402AgentKeys;
    /**
     * Keep a record whose endpoint is a loopback or private address, such as `127.0.0.1`. Only the test
     * feed sets it (task 118): its one seller runs on the machine that paid it. Off, such a line is skipped.
     */
    allowPrivateEndpoints?: boolean;
    /** Absent, every record's `signed_request` is `null` and `signed_by_payer` false. */
    signedRequests?: X402SignedRequests;
    /**
     * The chain the lines were written on (ADR `0237`): a kept request signed for another chain is not this line's, and is
     * read as no request. Each chain's service keeps its own ledger, so one payment can back a line on each. Absent, any.
     */
    requestChainId?: number;
    /**
     * ARP's sponsoring service's addresses (ADR `0206`): a payment level any other address created is left out.
     * Absent, every creator counts, as before task 154.
     */
    verifiers?: readonly string[];
    /** The network `by_payee` counts (ADR `0208`): {@link X402_PAYEE_NETWORK} when absent. */
    payeeNetwork?: string;
    /**
     * The atom id of the word `payment-refused` (ADR `0210`): its reason levels are the refused attempts. Absent, none is
     * read and `refused_records` is empty.
     */
    refusedReason?: string;
    /**
     * List a refused attempt that signed no terms, so names no network (ADR `0210`). On by default; the test feed turns
     * it off, as it lists only what happened on its own network.
     */
    listRefusedWithoutTerms?: boolean;
    /**
     * Where the kept records' payers got their money (ADR `0218`), read by `readX402Funding` on the paying chain. Absent,
     * every summary's `funding` is `null`, {@link FUNDING_NOT_READ}.
     */
    funding?: (records: readonly X402FeedRecord[]) => Promise<X402FundingRead>;
    /**
     * Read each endpoint's `402` (ADR `0219`), given every canonical endpoint the feed keys. Absent, every endpoint's
     * `offers` is `null`, `OFFERS_NOT_READ`.
     */
    offers?: (endpoints: readonly string[]) => Promise<X402OffersRead>;
    /** Sellers' own wallet lists (task 171). Absent, every endpoint's `declared` is `null`. */
    declared?: readonly DeclaredWalletList[];
    /** ISO 8601. Passed in, so two builds of one graph differ only here. */
    generatedAt: string;
    pageSize?: number;
    maxPages?: number;
};

export const X402_FEED_NOTE =
    "Each record is one payer's word about one paid call, tied to a payment ARP read on its own chain when this file was built. " +
    "It proves the payment and who made it, not what the endpoint delivered. by_endpoint and by_payee count a record only when a reading of the endpoint's own 402 named its payee and price (payee_check); the others are counted as unchecked. A failure on the buyer's side (timed-out, proof-only) is counted in buyer_side, never in failed (ADR 0205). A refused attempt (payment-refused) is in refused_records and counted in refused, never in failed: it is the agent's word only, no payment backs it, and it proves nothing about the endpoint (ADR 0210). ARP's own ranking counts an outcome only once 3 distinct wallets say it (ADR 0143); this feed lists every record and leaves the counting to the reader. coverage counts the endpoints and payees below that floor, and the paid calls and money at those endpoints: too few wallets to move the order, which says nothing of trust. funding says where the payers' money came from, one hop back on the paying chain, for display only: no score reads it (ADR 0218). offers lists, under each endpoint, what a reading of its 402 names to be paid through, by network, asset and recipient, and what the counted records paid there; keyed is false where no record in this feed paid that recipient (ADR 0219). declared counts the payers on the wallet list the endpoint's seller publishes as its own, from ARP's dated copy, and is null where ARP knows no such list.";

type Level = {
    termId: string;
    subjectId: string | null;
    predicateId: string | null;
    createdAt: string | null;
    subject: {atomId: string | null; label: string | null};
    /** `data` is the atom's whole string; the index cuts `label` at 256 characters. */
    object: {label: string | null; data: string | null; url: string | null};
    /** The creator and every holder, lower case. */
    standing: Set<string>;
    /** Who created the triple, lower case, or `null` when the index does not say. */
    creator: string | null;
    /** The index caps a nested list at 100 with no sign of the cut. */
    capped: boolean;
};

const NESTED_CAP = 100;
const key = (id: string) => id.toLowerCase();

function levelOf(row: Record<string, unknown>): Level | null {
    const termId = readString(row, "term_id");
    if (termId === null) return null;
    const subject = readRecord(row, "subject");
    const object = readRecord(row, "object");
    const value = object === null ? null : readRecord(object, "value");
    const thing = value === null ? null : readRecord(value, "thing");
    const holders = Array.isArray(row["positions"]) ? row["positions"].filter(isRecord) : [];
    const wallets = [readString(row, "creator_id"), ...holders.map((holder) => readString(holder, "account_id"))];
    return {
        termId,
        subjectId: readString(row, "subject_id"),
        predicateId: readString(row, "predicate_id"),
        createdAt: readString(row, "created_at"),
        subject: {atomId: subject === null ? null : readString(subject, "term_id"), label: subject === null ? null : readString(subject, "label")},
        object: {label: object === null ? null : readString(object, "label"), data: object === null ? null : readString(object, "data"), url: thing === null ? null : readString(thing, "url")},
        standing: new Set(wallets.filter((wallet): wallet is string => wallet !== null).map(key)),
        creator: readString(row, "creator_id")?.toLowerCase() ?? null,
        capped: holders.length >= NESTED_CAP,
    };
}

/**
 * On a line about a `caip10:` account, only that account writes: a wallet that holds every level without being it
 * bought into the vaults, as one wallet on 1155 does within the block of every new term (task 219, ADR `0247`).
 */
function accountWriterOf(subjectLabel: string | null): (wallet: string) => boolean {
    const account = buyerOfSubjectLabel(subjectLabel);
    return account === null ? () => true : (wallet) => wallet === key(account.payer);
}

const rowsOf = (data: Record<string, unknown>): Record<string, unknown>[] =>
    Array.isArray(data["triples"]) ? data["triples"].filter(isRecord) : [];

/** An index timestamp as ISO 8601 in UTC, so two reads of one row print one string. */
function isoOf(at: string): string {
    const parsed = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(at) ? at : `${at}Z`);
    return Number.isNaN(parsed) ? at : new Date(parsed).toISOString();
}

/**
 * Whether a record's payer signed the words of its line (ADR `0188`). True only when all of these hold,
 * each checkable by anyone from the record alone:
 *
 * 1. the signature recovers, over `typed_data`, to the record's `payer`;
 * 2. the signed `payment` names this settlement, `<network>/tx/<settlement_tx>` in lower case;
 * 3. the signed `outcome`, `reason`, `domain` and `endpoint` are the record's, `""` standing for `null`.
 *
 * The fourth binding matters: a request is kept before the line is sent, so a kept one can belong to a send
 * that reverted, after which the same payment's line was written some other way. Any word that differs
 * gives `false`.
 *
 * So a payment made by the agent's `agentWallet` while the line is signed by the address that holds the
 * agent gives `false`: the payer did not sign. That is the answer, not a fault.
 */
export async function signedByPayer(
    record: Pick<X402FeedRecord, "network" | "settlement_tx" | "outcome" | "reason" | "domain" | "endpoint" | "payer">,
    signed: X402SignedRequest | null,
): Promise<boolean> {
    if (signed === null) return false;
    const {message} = signed.typed_data;
    if (message.payment !== paymentAtomLabel({network: record.network, txHash: record.settlement_tx})) return false;
    if (message.outcome !== record.outcome) return false;
    if (message.reason !== (record.reason ?? "") || message.domain !== (record.domain ?? "") || message.endpoint !== (record.endpoint ?? "")) return false;
    try {
        // JSON carries `termsAt` and `expiresAt` as numbers; viem's types ask bigints, and a value that is neither throws here.
        const typedData: TypedDataDefinition = {...signed.typed_data, message: {...message, termsAt: BigInt(message.termsAt), expiresAt: BigInt(message.expiresAt)}}; // version 5 or 6, its own types
        return getAddress(await recoverTypedDataAddress({...typedData, signature: signed.signature})) === getAddress(record.payer);
    } catch {
        return false;
    }
}

/**
 * The service's answer as a published request, or `null` when it is not one. Read with `verifyLineRequest`
 * at a time just before its expiry: it was spent when the line was written, so only its shape and its
 * signature are in question here. Given `chainId`, a request signed for another chain is not one (ADR `0237`).
 */
export async function signedRequestOf(stored: unknown, chainId?: number): Promise<{signed: X402SignedRequest; request: SignedLineRequest["request"]} | null> {
    if (typeof stored !== "object" || stored === null) return null;
    const {request, chainId: signedFor} = stored as Partial<SignedLineRequest>; // checked by `verifyLineRequest` below
    if (typeof request !== "object" || request === null || typeof request.expiresAt !== "number") return null;
    if (chainId !== undefined && signedFor !== chainId) return null;
    // A version 5 request archived before version 6 (task 127) still reads as the one the payer signed.
    const read = await readArchivedLineRequest(stored, request.expiresAt - 1);
    if (read === null || read.verdict.status !== "valid") return null;
    const {signature} = stored as SignedLineRequest; // valid, so this is its field
    return {signed: {typed_data: read.typed, signature}, request: read.request};
}

/** The service's payee check kept beside a request (ADR `0189`), or `unchecked` when it kept none this reads. */
export function payeeCheckOf(stored: unknown): {payee_check: PayeeSource; payee_checked_at: string | null} {
    const unchecked = {payee_check: "unchecked" as const, payee_checked_at: null};
    if (typeof stored !== "object" || stored === null) return unchecked;
    const {payee_check: check, payee_checked_at: at} = stored as {payee_check?: unknown; payee_checked_at?: unknown}; // each read below
    if ((check !== "probe" && check !== "live") || typeof at !== "number" || !Number.isInteger(at) || at <= 0) return unchecked;
    return {payee_check: check, payee_checked_at: new Date(at * 1000).toISOString()};
}

/**
 * Read the graph, check each payment, and return the feed. Deterministic: the same graph and the same
 * chains give the same records, in the same order; only `generated_at` moves.
 *
 * Throws when a paying chain cannot be read: a snapshot with a hole in it would publish a payer's
 * record as missing, so the previous snapshot is better than this one.
 */
export async function buildX402Feed(config: X402FeedConfig): Promise<X402Feed> {
    const {transport, predicates} = config;
    const pageSize = config.pageSize ?? 250;
    const maxPages = config.maxPages ?? 40;
    const ours = new Set(config.payers.map(key));
    const skipped: Record<string, number> = {};
    const skip = (reason: string) => {
        skipped[reason] = (skipped[reason] ?? 0) + 1;
    };
    let truncated = false;

    const payments: Level[] = [];
    for (let page = 0; ; page += 1) {
        if (page === maxPages) {
            truncated = true;
            break;
        }
        const rows = rowsOf(
            await transport.request(X402_PAYMENT_LEVELS_QUERY, {paidWith: predicates.paidWith, limit: pageSize, offset: page * pageSize}),
        );
        for (const row of rows) {
            const level = levelOf(row);
            if (level !== null) payments.push(level);
        }
        if (rows.length < pageSize) break;
    }

    const levels = new Map<string, Level>();
    const fetchLevels = async (ids: readonly (string | null)[]) => {
        const wanted = [...new Set(ids.filter((id): id is string => id !== null).map(key))].filter((id) => !levels.has(id));
        for (let at = 0; at < wanted.length; at += pageSize) {
            const chunk = wanted.slice(at, at + pageSize);
            for (const row of rowsOf(await transport.request(X402_LEVELS_BY_ID_QUERY, {ids: chunk, limit: chunk.length}))) {
                const level = levelOf(row);
                if (level !== null) levels.set(key(level.termId), level);
            }
        }
    };
    await fetchLevels(payments.map((payment) => payment.subjectId));
    await fetchLevels([...levels.values()].map((level) => level.subjectId));
    await fetchLevels([...levels.values()].map((level) => level.subjectId));

    const outcomeIds = [...levels.values()].filter((level) => level.predicateId !== null && key(level.predicateId) === key(predicates.hasOutcome)).map((level) => level.termId);
    const reasonsOn = new Map<string, Level[]>();
    for (let at = 0; at < outcomeIds.length; at += pageSize) {
        const chunk = outcomeIds.slice(at, at + pageSize);
        const rows = rowsOf(await transport.request(X402_REASONS_QUERY, {ids: chunk, because: predicates.because, limit: pageSize}));
        if (rows.length >= pageSize) truncated = true;
        for (const row of rows) {
            const level = levelOf(row);
            if (level === null || level.subjectId === null) continue;
            reasonsOn.set(key(level.subjectId), [...(reasonsOn.get(key(level.subjectId)) ?? []), level]);
        }
    }

    type Candidate = {
        payment: Level;
        record: X402LineFacts;
        chainReasons: string[];
        writers: Set<string>;
        owner: Address | null;
        agentWallet: Address | null;
        /** No wallet but ARP's stands behind it: kept only as a buyer's signed line (task 163, ADR `0214`). */
        signatureOnly: boolean;
        /** The payer a signature-only line is about, from its subject's CAIP-10 label (ADR `0215`). */
        subjectOwner: Address | null;
    };
    const candidates: Candidate[] = [];
    const verifiers = config.verifiers === undefined ? null : new Set(config.verifiers.map(key));
    for (const payment of payments) {
        // ADR `0206`: only a payment level ARP's sponsoring service created, after it verified the payment.
        if (verifiers !== null && (payment.creator === null || !verifiers.has(payment.creator))) {
            skip("the payment level was not written by ARP's sponsoring service");
            continue;
        }
        // `data`, not `label`: the index cuts a label at 256 characters and the exact URL can be longer.
        const written = payment.object.data ?? payment.object.label;
        const level = written === null ? null : parsePaymentLevelLabel(written);
        if (level === null) {
            skip("the payment is not written as eip155:<chain>/tx/<hash>, then optionally a space and the URL called");
            continue;
        }
        const {ref} = level;
        if (!config.policy.has(ref.network)) {
            skip(`network ${ref.network} is not read`);
            continue;
        }
        const outcome = payment.subjectId === null ? undefined : levels.get(key(payment.subjectId));
        if (outcome === undefined || outcome.predicateId === null || key(outcome.predicateId) !== key(predicates.hasOutcome) || outcome.object.label === null || !isUsageOutcome(outcome.object.label)) {
            skip("the payment is not on an outcome");
            continue;
        }
        const above = outcome.subjectId === null ? undefined : levels.get(key(outcome.subjectId));
        let domain: string | null = null;
        let uses = above;
        if (above !== undefined && above.predicateId !== null && key(above.predicateId) === key(predicates.inContextOf)) {
            domain = above.object.label;
            uses = above.subjectId === null ? undefined : levels.get(key(above.subjectId));
        }
        if (uses === undefined || uses.predicateId === null || key(uses.predicateId) !== key(predicates.uses)) {
            skip("the outcome is not on a use");
            continue;
        }
        const canonical = uses.object.url;
        if (canonical === null) {
            skip("the tool has no URL the index resolved");
            continue;
        }
        const urls = x402RecordEndpoints(level.endpoint, canonical, config.allowPrivateEndpoints === true);
        if ("skip" in urls) {
            skip(urls.skip);
            continue;
        }
        const chain = [payment, outcome, ...(uses === above ? [] : above === undefined ? [] : [above]), uses];
        if (chain.some((level) => level.capped)) truncated = true;
        const speaksFor = accountWriterOf(uses.subject.label);
        const writers = new Set(
            [...payment.standing].filter((wallet) => !ours.has(wallet) && speaksFor(wallet) && chain.every((level) => level.standing.has(wallet))),
        );
        // ADR `0214`: a line ARP alone stands behind may be a buyer's, kept on its signed request in the second pass.
        const signatureOnly = writers.size === 0;
        if (signatureOnly && (config.signedRequests === undefined || verifiers === null)) {
            skip("no wallet stands behind every level");
            continue;
        }
        const backers = signatureOnly ? ours : writers;
        const reasons = (reasonsOn.get(key(outcome.termId)) ?? [])
            .filter((reason) => reason.object.label !== null && isUsageReason(reason.object.label) && [...backers].some((wallet) => reason.standing.has(wallet)))
            .map((reason) => reason.object.label as string); // checked by the filter
        let owner: Address | null = null;
        let agentWallet: Address | null = null;
        // ADR `0215`: a buyer's line is about the payer's account on the network it paid on, and on nothing else.
        const account = signatureOnly ? buyerOfSubjectLabel(uses.subject.label) : null;
        const subjectOwner = account !== null && account.network === ref.network ? account.payer : null;
        if (config.agentKeys !== undefined && uses.subject.atomId !== null && !signatureOnly) {
            const keys = await config.agentKeys({atomId: uses.subject.atomId, label: uses.subject.label});
            // An agent's wallet is the writer's only when the writer holds the agent.
            if (keys !== null && writers.has(key(keys.owner))) {
                owner = getAddress(keys.owner);
                agentWallet = keys.agentWallet === null ? null : getAddress(keys.agentWallet);
            }
        }
        if (signatureOnly && subjectOwner === null) {
            skip("no wallet stands behind every level");
            continue;
        }
        candidates.push({
            payment,
            writers,
            owner,
            agentWallet,
            signatureOnly,
            subjectOwner,
            chainReasons: reasons,
            record: {
                ...urls,
                outcome: outcome.object.label,
                reason: reasons.length === 0 ? null : [...new Set(reasons)].sort().join(","),
                domain,
                settlement_tx: ref.txHash,
                network: ref.network,
                line_id: payment.termId as Hex, // an id the index returned
                written_at: payment.createdAt === null ? "" : isoOf(payment.createdAt),
            },
        });
    }

    const verified: X402FeedRecord[] = [];
    const records: X402FeedRecord[] = [];
    const unreadable: string[] = [];
    for (const candidate of candidates) {
        const {record} = candidate;
        // An outage throws and no snapshot is written: a record must not lose its signature to it.
        const stored =
            config.signedRequests === undefined
                ? null
                : await config.signedRequests.read(paymentAtomLabel({network: record.network, txHash: record.settlement_tx}));
        const kept = await signedRequestOf(stored, config.requestChainId);
        // ADR `0214`, `0215`: ARP alone stands behind it, so the buyer's own request must, signed by the account the line is about.
        const buyer = candidate.signatureOnly && kept !== null && isBuyerLineRequest(kept.request) ? getAddress(kept.request.agent) : null;
        if (candidate.signatureOnly && (buyer === null || candidate.subjectOwner === null || buyer !== candidate.subjectOwner)) {
            skip("no wallet stands behind every level");
            continue;
        }
        const payers = buyer !== null ? [buyer] : [...candidate.writers].map((wallet) => getAddress(wallet));
        if (candidate.agentWallet !== null) payers.push(candidate.agentWallet);
        const terms = kept === null ? null : lineTermsOf(kept.request);
        const checked = await checkX402Payment({
            ref: {network: record.network, txHash: record.settlement_tx},
            payers,
            policy: config.policy,
            reads: config.readsFor(record.network),
            ...(terms === null ? {} : {terms}),
        });
        if (checked.status === "unreadable") {
            unreadable.push(checked.reason);
            continue;
        }
        if (checked.status === "refused") {
            skip(
                checked.reason.startsWith("no transfer")
                    ? "no transfer of an accepted asset from the writer"
                    : terms !== null && /\bthe terms\b/.test(checked.reason)
                      ? "the transfer does not match the terms the payer signed"
                      : checked.reason.replace(/0x[0-9a-fA-F]{40,64}/g, "…"),
            );
            continue;
        }
        const paidAt = new Date(checked.paidAt * 1000).toISOString();
        if (record.written_at !== "" && paidAt > record.written_at) {
            skip("the line was written before the payment");
            continue;
        }
        const payer = checked.transfer.payer;
        const writer = buyer ?? (candidate.writers.has(key(payer)) ? payer : (candidate.owner ?? payer));
        const built = await x402FeedRecordOf({
            ...record,
            reason: x402RecordReason(kept === null ? null : kept.request.reason, candidate.chainReasons, record.reason),
            transfer: checked.transfer,
            paidAt: checked.paidAt,
            writer,
            signed: kept?.signed ?? null,
            terms,
            // Terms the transfer matched, or nothing the service's check could have been about.
            payee: terms === null ? {payee_check: "unchecked", payee_checked_at: null} : payeeCheckOf(stored),
            ...(buyer === null ? {} : {backedBy: "signature" as const}),
        });
        if (built.backed_by === "signature" && !built.signed_by_payer) {
            skip("a buyer's line whose payer did not sign it");
            continue;
        }
        verified.push(built);
    }
    if (unreadable.length > 0) throw new Error(`a paying chain could not be read, so no snapshot is written: ${unreadable[0]}`);

    // One payment backs one line. Counted among lines whose payment checked, so a stranger who names
    // somebody else's transaction is dropped for not paying and cannot void the payer's record. A payer
    // who names its own payment on two lines voids both, and only its own.
    const linesPerTx = new Map<string, number>();
    for (const record of verified) {
        const tx = `${record.network}/${record.settlement_tx}`;
        linesPerTx.set(tx, (linesPerTx.get(tx) ?? 0) + 1);
    }
    for (const record of verified) {
        if ((linesPerTx.get(`${record.network}/${record.settlement_tx}`) ?? 0) > 1) skip("one payment is named by several lines");
        else records.push(record);
    }

    const refused =
        config.refusedReason === undefined
            ? {records: [], truncated: false}
            : await refusedFromChain(config, config.refusedReason, {levels, fetchLevels, skip, ours, verifiers, pageSize, maxPages});
    if (refused.truncated) truncated = true;

    return assembleX402Feed({
        records,
        refused: refused.records,
        generatedAt: config.generatedAt,
        trace: config.trace,
        policy: config.policy,
        skipped,
        truncated,
        signedRequestsFrom: config.signedRequests?.source ?? null,
        verifiedBy: config.verifiers ?? null,
        ...(config.payeeNetwork === undefined ? {} : {payeeNetwork: config.payeeNetwork}),
        ...(config.funding === undefined ? {} : {funding: await config.funding(records)}),
        ...(config.offers === undefined
            ? {}
            : {offers: await config.offers([...records, ...refused.records].map((record) => record.endpoint_canonical))}),
        ...(config.declared === undefined ? {} : {declared: config.declared}),
    });
}

/**
 * The refused attempts on the trace chain (ADR `0210`): each `(outcome, because, payment-refused)` level, kept when ARP's
 * sponsoring service created it (with `verifiers`), it hangs on a failure of a use of a tool with a URL, and a wallet
 * stands behind every level. The request the service kept for the level, when this writer signed it about this
 * endpoint, gives the URL called and the terms.
 */
async function refusedFromChain(
    config: X402FeedConfig,
    refusedReason: string,
    shared: {
        levels: Map<string, Level>;
        fetchLevels: (ids: readonly (string | null)[]) => Promise<void>;
        skip: (reason: string) => void;
        ours: ReadonlySet<string>;
        verifiers: ReadonlySet<string> | null;
        pageSize: number;
        maxPages: number;
    },
): Promise<{records: X402RefusedRecord[]; truncated: boolean}> {
    const {levels, fetchLevels, skip, ours, verifiers, pageSize, maxPages} = shared;
    const skipRefused = (reason: string) => skip(`refused attempt: ${reason}`);
    let truncated = false;
    const found: Level[] = [];
    for (let page = 0; ; page += 1) {
        if (page === maxPages) {
            truncated = true;
            break;
        }
        const rows = rowsOf(
            await config.transport.request(X402_REFUSED_LEVELS_QUERY, {
                because: config.predicates.because,
                refused: refusedReason,
                limit: pageSize,
                offset: page * pageSize,
            }),
        );
        for (const row of rows) {
            const level = levelOf(row);
            if (level !== null) found.push(level);
        }
        if (rows.length < pageSize) break;
    }
    // Each pass climbs one level: the outcome, then the context when there is one, then `uses`.
    await fetchLevels(found.map((level) => level.subjectId));
    await fetchLevels([...levels.values()].map((level) => level.subjectId));
    await fetchLevels([...levels.values()].map((level) => level.subjectId));

    const {predicates} = config;
    const records: X402RefusedRecord[] = [];
    for (const reason of found) {
        if (verifiers !== null && (reason.creator === null || !verifiers.has(reason.creator))) {
            skipRefused("the reason level was not written by ARP's sponsoring service");
            continue;
        }
        const outcome = reason.subjectId === null ? undefined : levels.get(key(reason.subjectId));
        if (outcome === undefined || outcome.predicateId === null || key(outcome.predicateId) !== key(predicates.hasOutcome) || outcome.object.label !== "failed") {
            skipRefused("the reason is not on a failure");
            continue;
        }
        const above = outcome.subjectId === null ? undefined : levels.get(key(outcome.subjectId));
        let domain: string | null = null;
        let uses = above;
        if (above !== undefined && above.predicateId !== null && key(above.predicateId) === key(predicates.inContextOf)) {
            domain = above.object.label;
            uses = above.subjectId === null ? undefined : levels.get(key(above.subjectId));
        }
        if (uses === undefined || uses.predicateId === null || key(uses.predicateId) !== key(predicates.uses)) {
            skipRefused("the outcome is not on a use");
            continue;
        }
        const canonical = uses.object.url;
        if (canonical === null) {
            skipRefused("the tool has no URL the index resolved");
            continue;
        }
        const chain = [reason, outcome, ...(uses === above || above === undefined ? [] : [above]), uses];
        if (chain.some((level) => level.capped)) truncated = true;
        const speaksFor = accountWriterOf(uses.subject.label);
        const writers = [...reason.standing]
            .filter((wallet) => !ours.has(wallet) && speaksFor(wallet) && chain.every((level) => level.standing.has(wallet)))
            .sort();
        if (writers.length === 0) {
            skipRefused("no wallet stands behind every level");
            continue;
        }
        // An outage throws and no snapshot is written, as for a paid record.
        const stored = config.signedRequests?.readRefused === undefined ? null : await config.signedRequests.readRefused(key(reason.termId));
        const read = await signedRequestOf(stored, config.requestChainId);
        const kept =
            read !== null &&
            isRefusedLineRequest(read.request) &&
            writers.includes(key(read.request.agent)) &&
            "endpoint" in x402RecordEndpoints(read.request.endpoint, canonical, true)
                ? read
                : null;
        const urls = x402RecordEndpoints(kept === null ? null : kept.request.endpoint, canonical, config.allowPrivateEndpoints === true);
        if ("skip" in urls) {
            skipRefused(urls.skip);
            continue;
        }
        const record = await x402RefusedRecordOf({
            ...urls,
            domain,
            writer: getAddress(kept === null ? (writers[0] as string) : kept.request.agent), // at least one writer, checked above
            lineId: reason.termId as Hex, // an id the index returned
            writtenAt: reason.createdAt === null ? "" : isoOf(reason.createdAt),
            kept,
            payee: payeeCheckOf(stored),
        });
        const placed = refusedPlacement(record, config.policy, config.listRefusedWithoutTerms !== false);
        if (placed !== null) {
            skipRefused(placed);
            continue;
        }
        records.push(record);
    }
    return {records, truncated};
}

/**
 * Why a refused record is not listed in a feed that reads `policy`, or `null` when it is (ADR `0210`): a network the feed
 * does not read is not its own, and a record with no network is listed only where `withoutTerms` allows it.
 */
export function refusedPlacement(record: Pick<X402RefusedRecord, "network">, policy: X402NetworkPolicy, withoutTerms = true): string | null {
    if (record.network === null) return withoutTerms ? null : "it names no network";
    return policy.has(record.network) ? null : `network ${record.network} is not read`;
}

/**
 * One refused record (ADR `0210`), from what the chain or the service knows of the line and the request kept for it.
 * The chain build and ARP's sponsoring service both end here, so the two give one record for one line.
 */
export async function x402RefusedRecordOf(parts: {
    endpoint: string | null;
    endpoint_canonical: string;
    domain: string | null;
    writer: Address;
    lineId: Hex;
    /** ISO 8601. */
    writtenAt: string;
    kept: {signed: X402SignedRequest; request: SignedLineRequest["request"]} | null;
    payee: {payee_check: PayeeSource; payee_checked_at: string | null};
}): Promise<X402RefusedRecord> {
    const terms = parts.kept === null ? null : refusedTermsOf(parts.kept.request);
    const record: Omit<X402RefusedRecord, "signed_by_writer"> = {
        endpoint: parts.endpoint,
        endpoint_canonical: parts.endpoint_canonical,
        outcome: "failed",
        reason: PAYMENT_REFUSED,
        domain: parts.domain,
        payment: null,
        network: terms?.network ?? null,
        pay_to: terms === null ? null : getAddress(terms.payTo),
        asset: terms === null ? null : getAddress(terms.asset),
        price: terms === null ? null : terms.amount.toString(),
        terms_at: terms === null || parts.kept === null ? null : new Date(parts.kept.request.termsAt * 1000).toISOString(),
        writer: parts.writer,
        line_id: parts.lineId,
        written_at: parts.writtenAt,
        signed_request: parts.kept?.signed ?? null,
        // No terms, nothing a reading could have named.
        ...(terms === null ? {payee_check: "unchecked" as const, payee_checked_at: null} : parts.payee),
    };
    return {...record, signed_by_writer: await signedByWriter(record, record.signed_request)};
}

/**
 * Whether a refused record's writer signed its words (ADR `0210`), checkable by anyone from the record alone: the
 * signature recovers to `writer`, the request names no payment, and its outcome, reason, domain, endpoint and terms are
 * the record's (`""` and `0` standing for `null`).
 */
export async function signedByWriter(record: Omit<X402RefusedRecord, "signed_by_writer" | "signed_request">, signed: X402SignedRequest | null): Promise<boolean> {
    if (signed === null) return false;
    const {message} = signed.typed_data;
    if (message.payment !== "" || message.outcome !== record.outcome || message.reason !== record.reason) return false;
    if (message.domain !== (record.domain ?? "") || message.endpoint !== (record.endpoint ?? "")) return false;
    const payTo = record.network === null || record.pay_to === null ? "" : `${record.network}:${record.pay_to}`;
    if (message.payTo.toLowerCase() !== payTo.toLowerCase() || message.asset.toLowerCase() !== (record.asset ?? "").toLowerCase()) return false;
    if (message.price !== (record.price ?? "") || message.termsAt !== (record.terms_at === null ? 0 : Date.parse(record.terms_at) / 1000)) return false;
    try {
        // JSON carries `termsAt` and `expiresAt` as numbers; viem's types ask bigints.
        const typedData: TypedDataDefinition = {...signed.typed_data, message: {...message, termsAt: BigInt(message.termsAt), expiresAt: BigInt(message.expiresAt)}}; // version 6, its own types
        return getAddress(await recoverTypedDataAddress({...typedData, signature: signed.signature})) === getAddress(record.writer);
    } catch {
        return false;
    }
}

/**
 * The record ARP's sponsoring service appends when it writes a refused attempt's line (ADR `0210`): from the request it
 * verified, the tool's URL it read, its payee check, and the reason level it created (`lineId`, in a block of time
 * `writtenAt`, unix seconds). The record a rebuild from the chain gives for that line, or why it is left out.
 */
export async function x402RecordOfRefusedLine(params: {
    signed: SignedLineRequest;
    toolUrl: string;
    writer: Address;
    lineId: Hex;
    writtenAt: number;
    payee: {check: PayeeSource; checkedAt: number | null};
    allowPrivate?: boolean;
}): Promise<X402RefusedRecord | {skip: string}> {
    const {request} = params.signed;
    if (!isRefusedLineRequest(request)) return {skip: "the line is not a refused attempt"};
    const urls = x402RecordEndpoints(request.endpoint, params.toolUrl, params.allowPrivate === true);
    if ("skip" in urls) return urls;
    const {check, checkedAt} = params.payee;
    return x402RefusedRecordOf({
        ...urls,
        domain: request.domain === "" ? null : request.domain,
        writer: params.writer,
        lineId: params.lineId,
        writtenAt: new Date(params.writtenAt * 1000).toISOString(),
        kept: await signedRequestOf(params.signed),
        payee: payeeCheckOf({payee_check: check, payee_checked_at: checkedAt}),
    });
}

/** What a line says, read from the chain or known to the service that wrote it: everything but the payment's facts. */
export type X402LineFacts = Pick<
    X402FeedRecord,
    "endpoint" | "endpoint_canonical" | "outcome" | "reason" | "domain" | "settlement_tx" | "network" | "line_id" | "written_at"
>;

/**
 * The URL a line paid and its tool's canonical URL, both with their values removed (ADR `0186`), or why the line is
 * left out. `exact` is the payment level's URL as written, `null` for a line older than task 93; `toolUrl` the tool
 * atom's. Shared by the chain build and the sponsoring service's append (ADR `0206`), so both say the same.
 */
export function x402RecordEndpoints(
    exact: string | null,
    toolUrl: string,
    allowPrivate = false,
): {endpoint: string | null; endpoint_canonical: string} | {skip: string} {
    if (exact !== null && !exactEndpointNamesTool(exact, toolUrl)) return {skip: "the exact URL does not normalise to the tool's URL"};
    if (!allowPrivate && privateProbeTarget(toolUrl) !== null) return {skip: "the endpoint is a loopback or private address"};
    // Reduced on read as well as at the payer (ADR `0186`): what the chain holds is not what the file says.
    let endpoint: string | null;
    let canonical: string;
    try {
        endpoint = exact === null ? null : redactEndpointUrl(exact);
        canonical = normaliseToolUrl(redactEndpointUrl(toolUrl));
    } catch {
        return {skip: "the URL carries credentials or has no redacted form"};
    }
    if (endpoint !== null && !exactEndpointNamesTool(endpoint, canonical)) {
        return {skip: "the exact URL no longer reduces to the tool's once its values are removed"};
    }
    return {endpoint, endpoint_canonical: canonical};
}

/**
 * A record's reason (ADR `0206`): the signed request's, when one is kept and the writer stands behind it on chain;
 * `null` when the kept request names none; otherwise what the chain holds (`fallback`, every reason the writer stands
 * behind on the outcome). The chain hangs every reason and every payment of one outcome on that outcome, so only the
 * request says which reason went with which payment.
 */
export function x402RecordReason(signed: string | null, chain: readonly string[], fallback: string | null): string | null {
    if (signed === null) return fallback;
    if (signed === "") return null;
    return chain.includes(signed) ? signed : fallback;
}

/**
 * One record, from a line's facts and its payment's (ADR `0206`). The chain build calls it once a payment has checked;
 * ARP's sponsoring service calls it as it writes the line, with the same transfer `checkX402Payment` returned there.
 */
export async function x402FeedRecordOf(
    parts: X402LineFacts & {
        transfer: X402Transfer;
        /** The settlement block's time, unix seconds. */
        paidAt: number;
        writer: Address;
        signed: X402SignedRequest | null;
        terms: X402Terms | null;
        payee: {payee_check: PayeeSource; payee_checked_at: string | null};
        /** `position` when absent. */
        backedBy?: X402Backing;
    },
): Promise<X402FeedRecord> {
    const {transfer, paidAt, writer, signed, terms, payee, backedBy, ...facts} = parts;
    const paid = {
        ...facts,
        payer: transfer.payer,
        pay_to: transfer.payTo,
        amount: transfer.amount.toString(),
        asset: transfer.asset,
        paid_at: new Date(paidAt * 1000).toISOString(),
        writer,
        backed_by: backedBy ?? "position",
    };
    return {
        ...paid,
        signed_request: signed,
        signed_by_payer: await signedByPayer(paid, signed),
        price: terms === null ? null : terms.amount.toString(),
        ...payee,
    };
}

/** `by_endpoint`, over records already kept (ADR `0189`, `0205`), and every refused attempt (ADR `0210`). */
export function x402EndpointSummaries(records: readonly X402FeedRecord[], refused: readonly X402RefusedRecord[] = []): Record<string, X402EndpointSummary> {
    const groups = summariesBy(records, (record) => record.endpoint_canonical, refused, (record) => record.endpoint_canonical);
    return Object.fromEntries([...groups].map(([endpoint, {summary}]) => [endpoint, summary]));
}

/**
 * `by_payee`, over records already kept (ADR `0208`): those on `network` only, keyed by the checksummed `pay_to`, counted
 * by the same rules as `by_endpoint`. An address is one account per chain, so a payment on another network is never
 * added under it.
 */
export function x402PayeeSummaries(
    records: readonly X402FeedRecord[],
    network: string,
    refused: readonly X402RefusedRecord[] = [],
): Record<string, X402PayeeSummary> {
    const groups = summariesBy(
        records.filter((record) => record.network === network),
        (record) => getAddress(record.pay_to),
        // A payee is the agent's word until a reading of the endpoint's `402` names it (ADR `0210`).
        refused.filter((record) => record.network === network && record.pay_to !== null && record.payee_check !== "unchecked"),
        (record) => getAddress(record.pay_to as Address), // not null, filtered above
    );
    return Object.fromEntries([...groups].map(([payee, {summary, endpoints}]) => [payee, {...summary, endpoints: [...endpoints].sort()}]));
}

/** `funding_unread` of a summary whose funding this build did not read (ADR `0218`). */
export const FUNDING_NOT_READ = "not read by this build";

/**
 * Whether some records have an outcome said by {@link WALLETS_TO_MOVE} distinct paying wallets (ADR `0218`): counted as
 * `by_endpoint` counts (a payee a reading named; a buyer-side failure is not the endpoint's), per outcome, so a `worked`
 * and a `failed` do not add up, as in ADR `0143`.
 */
export function movesTheOrder(records: readonly X402FeedRecord[]): boolean {
    const wallets = {worked: new Set<string>(), failed: new Set<string>()};
    for (const record of records) {
        if (record.payee_check === "unchecked" || buyerSide(record)) continue;
        wallets[record.outcome].add(key(record.payer));
    }
    return wallets.worked.size >= WALLETS_TO_MOVE || wallets.failed.size >= WALLETS_TO_MOVE;
}

/** `coverage` (ADR `0218`): over every key of `by_endpoint` and `by_payee`, refused-only ones included. */
export function x402Coverage(
    records: readonly X402FeedRecord[],
    network: string,
    endpoints: readonly string[],
    payees: readonly string[],
): X402Coverage {
    const tooFew = (keys: readonly string[], keyOf: (record: X402FeedRecord) => string | null) =>
        keys.filter((at) => !movesTheOrder(records.filter((record) => keyOf(record) === at))).length;
    const counted = records.filter((record) => record.payee_check !== "unchecked");
    const below = new Set(endpoints.filter((at) => !movesTheOrder(records.filter((record) => record.endpoint_canonical === at))));
    const money = new Map<string, {network: string; asset: string; volume: bigint; volume_too_few_wallets: bigint}>();
    for (const record of counted) {
        const at = `${record.network}|${record.asset.toLowerCase()}`;
        const entry = money.get(at) ?? {network: record.network, asset: getAddress(record.asset), volume: 0n, volume_too_few_wallets: 0n};
        entry.volume += BigInt(record.amount);
        if (below.has(record.endpoint_canonical)) entry.volume_too_few_wallets += BigInt(record.amount);
        money.set(at, entry);
    }
    return {
        wallets_to_move: WALLETS_TO_MOVE,
        endpoints: endpoints.length,
        endpoints_too_few_wallets: tooFew(endpoints, (record) => record.endpoint_canonical),
        payees: payees.length,
        payees_too_few_wallets: tooFew(payees, (record) => (record.network === network ? getAddress(record.pay_to) : null)),
        records: counted.length,
        records_too_few_wallets: counted.filter((record) => below.has(record.endpoint_canonical)).length,
        volume: [...money.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([, entry]) => ({...entry, volume: entry.volume.toString(), volume_too_few_wallets: entry.volume_too_few_wallets.toString()})),
    };
}

/** A summary with its funding (ADR `0218`): the read's figure, or `null` and why. */
function withFunding<T extends X402EndpointSummary>(summary: T, funding: X402Funding | undefined, read: X402FundingRead | null, network: string): T {
    if (read === null) return summary;
    if (read.unread !== null) return {...summary, funding: null, funding_unread: read.unread};
    if (funding !== undefined) return {...summary, funding, funding_unread: null};
    return {...summary, funding: null, funding_unread: read.missing ?? `no payment on ${network} whose payee a reading named`};
}

/** One summary per key, sorted by key: the counting rules of ADR `0189`, `0205` and `0210`, shared by both aggregates. */
function summariesBy(
    records: readonly X402FeedRecord[],
    keyOf: (record: X402FeedRecord) => string,
    refused: readonly X402RefusedRecord[],
    refusedKeyOf: (record: X402RefusedRecord) => string,
): Map<string, {summary: X402EndpointSummary; endpoints: Set<string>}> {
    const groups = new Map<string, {summary: X402EndpointSummary; endpoints: Set<string>; payers: Set<string>}>();
    const groupAt = (at: string) => {
        const group = groups.get(at) ?? {
            summary: {records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 0, refused: 0, funding: null, funding_unread: FUNDING_NOT_READ},
            endpoints: new Set<string>(),
            payers: new Set<string>(),
        };
        groups.set(at, group);
        return group;
    };
    // Never in `records`, `failed` or `payers`: nothing was paid (ADR `0210`).
    for (const record of refused) {
        const group = groupAt(refusedKeyOf(record));
        group.summary.refused += 1;
        group.endpoints.add(record.endpoint_canonical);
    }
    for (const record of records) {
        const group = groupAt(keyOf(record));
        const {summary} = group;
        // A payment no reading names as the endpoint's is not counted as one to the endpoint (ADR `0189`).
        if (record.payee_check === "unchecked") {
            summary.unchecked += 1;
            continue;
        }
        summary.records += 1;
        if (buyerSide(record)) summary.buyer_side += 1;
        else summary[record.outcome] += 1;
        if (record.reason?.split(",").includes("no-delivery") === true) summary.no_delivery += 1;
        group.payers.add(key(record.payer));
        summary.payers = group.payers.size;
        group.endpoints.add(record.endpoint_canonical);
    }
    return new Map([...groups].sort(([a], [b]) => a.localeCompare(b)).map(([at, {summary, endpoints}]) => [at, {summary, endpoints}]));
}

/**
 * The feed around its records: sorted by when they were written, `by_endpoint` counted over them. The chain build and
 * the sponsoring service's `GET /feeds/x402-outcomes.json` both end here (ADR `0206`).
 */
export function assembleX402Feed(params: {
    records: readonly X402FeedRecord[];
    /** Refused attempts (ADR `0210`), listed apart. */
    refused?: readonly X402RefusedRecord[];
    generatedAt: string;
    trace: {chain: string; graphql: string};
    policy: X402NetworkPolicy;
    skipped?: Record<string, number>;
    truncated?: boolean;
    signedRequestsFrom: string | null;
    verifiedBy: readonly string[] | null;
    /** The network `by_payee` counts: {@link X402_PAYEE_NETWORK} unless a feed names its own, as the test feed does. */
    payeeNetwork?: string;
    /**
     * Where the payers' money came from, read on `payeeNetwork` (ADR `0218`), or a reason none was read. Absent, every
     * summary's `funding` is `null` with {@link FUNDING_NOT_READ}.
     */
    funding?: X402FundingRead;
    /**
     * Each endpoint's reading of its `402` (ADR `0219`). Absent, every endpoint's `offers` is `null` with
     * `OFFERS_NOT_READ`.
     */
    offers?: X402OffersRead;
    /** Sellers' own wallet lists (task 171). Absent, every endpoint's `declared` is `null`. */
    declared?: readonly DeclaredWalletList[];
    /** The service's chain reads of payees (task 231). Absent, the feed has no `observed`. */
    observed?: X402FeedObserved;
}): X402Feed {
    const byWritten = (a: {written_at: string; line_id: string}, b: {written_at: string; line_id: string}) =>
        a.written_at.localeCompare(b.written_at) || a.line_id.localeCompare(b.line_id);
    const records = [...params.records].sort(byWritten);
    const refused = [...(params.refused ?? [])].sort(byWritten);
    const network = params.payeeNetwork ?? X402_PAYEE_NETWORK;
    const skipped = params.skipped ?? {};
    const byEndpoint = x402EndpointSummaries(records, refused);
    const byPayee = x402PayeeSummaries(records, network, refused);
    const read = params.funding ?? null;
    return {
        schema: X402_FEED_SCHEMA,
        generated_at: params.generatedAt,
        trace: params.trace,
        networks: [...params.policy.keys()].sort(),
        note: X402_FEED_NOTE,
        records,
        refused_records: refused,
        by_endpoint: Object.fromEntries(
            Object.entries(byEndpoint).map(([at, summary]) => [
                at,
                {
                    ...withFunding(summary, read?.byEndpoint[at], read, network),
                    ...withOffers(at, records, params.offers ?? null),
                    ...withDeclared(at, records, params.declared ?? null),
                },
            ]),
        ),
        by_payee_network: network,
        by_payee: Object.fromEntries(Object.entries(byPayee).map(([at, summary]) => [at, withFunding(summary, read?.byPayee[at], read, network)])),
        coverage: x402Coverage(records, network, Object.keys(byEndpoint), Object.keys(byPayee)),
        skipped: {
            count: Object.values(skipped).reduce((sum, n) => sum + n, 0),
            reasons: Object.fromEntries(Object.entries(skipped).sort(([a], [b]) => a.localeCompare(b))),
        },
        truncated: params.truncated ?? false,
        signed_requests_from: params.signedRequestsFrom,
        verified_by: params.verifiedBy === null ? null : params.verifiedBy.map((address) => getAddress(address)),
        ...(params.observed === undefined ? {} : {observed: params.observed}),
    };
}

/**
 * The record ARP's sponsoring service appends when it writes an x402 line (task 154, ADR `0206`): from the request it
 * verified, the tool's URL it read, the transfer `checkX402Payment` returned, the payee check it made, and the payment
 * level it created (`lineId`, in a block of time `writtenAt`, unix seconds). The record a rebuild from the chain gives
 * for that line, or why it is left out of the feed (an endpoint the main feed never lists).
 */
export async function x402RecordOfSponsoredLine(params: {
    signed: SignedLineRequest;
    toolUrl: string;
    transfer: X402Transfer;
    paidAt: number;
    writer: Address;
    lineId: Hex;
    writtenAt: number;
    payee: {check: PayeeSource; checkedAt: number | null};
    allowPrivate?: boolean;
    /** `signature` for a buyer's line, whose positions are the service's (task 163, ADR `0214`). */
    backedBy?: X402Backing;
}): Promise<X402FeedRecord | {skip: string}> {
    const {request} = params.signed;
    const ref = parsePaymentAtomLabel(request.payment);
    if (ref === null) return {skip: "the line names no payment"};
    const urls = x402RecordEndpoints(request.endpoint === "" ? null : request.endpoint, params.toolUrl, params.allowPrivate === true);
    if ("skip" in urls) return urls;
    const kept = await signedRequestOf(params.signed);
    const terms = kept === null ? null : lineTermsOf(kept.request);
    const {check, checkedAt} = params.payee;
    const record = await x402FeedRecordOf({
        ...urls,
        outcome: request.outcome,
        reason: request.reason === "" ? null : request.reason,
        domain: request.domain === "" ? null : request.domain,
        settlement_tx: ref.txHash,
        network: ref.network,
        line_id: params.lineId,
        written_at: new Date(params.writtenAt * 1000).toISOString(),
        transfer: params.transfer,
        paidAt: params.paidAt,
        writer: params.writer,
        signed: kept?.signed ?? null,
        terms,
        // The same reading `payeeCheckOf` gives of the request the service keeps beside it.
        payee: payeeCheckOf(terms === null ? null : {payee_check: check, payee_checked_at: checkedAt}),
        ...(params.backedBy === undefined ? {} : {backedBy: params.backedBy}),
    });
    if (record.backed_by === "signature" && !record.signed_by_payer) return {skip: "a buyer's line whose payer did not sign it"};
    return record;
}
