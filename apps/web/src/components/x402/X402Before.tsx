import type {ReactNode} from "react";
import {Link} from "react-router-dom";

import {BeforeSection, Dated, QuestionRow, steel} from "../atom/BeforeParts";
import {Hint} from "../brand/Hint";
import {useX402Observed} from "../../hooks/use-x402-observed";
import {formatDay} from "../../lib/atom-page";
import {linkClass} from "../../lib/control-class";
import {truncateMiddle} from "../../services/trust-format";
import {
    x402AddressHref,
    x402Amount,
    x402PayeeOf,
    x402PayeePath,
    X402_NETWORK_NAMES,
    type X402EndpointCounts,
    type X402EndpointRecord,
    type X402OffersState,
} from "../../services/x402-endpoint";
import {OBSERVED_BEING_READ, type X402ObservedSubject, type X402ObservedView} from "../../services/x402-observed";

/**
 * The x402 pages' head and their first section (task 179), in the skill page's frame: a tag and where the thing lives,
 * the thing's own name as the title, then « Before you pay », one line that answers it and one row per question. The
 * cards beside it hold the detail and every definition; these rows only quote them.
 */
export function X402Head({tag, title, mono = false, children}: {tag: string; title: string; mono?: boolean; children?: ReactNode}) {
    return (
        <header>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[12px] text-[color:var(--color-steel)]">
                <span className="rounded-[var(--radius-tag)] border border-[color:var(--color-rule-strong)] px-[7px] py-[2px] text-[length:var(--text-label)] uppercase tracking-[0.1em] text-[color:var(--color-fg)]">
                    {tag}
                </span>
                {children}
            </div>
            {mono ? (
                // An address is data, so mono (`ui.md`), at a size forty characters fit at.
                <h1 className="mt-[18px] font-mono text-[clamp(20px,3.2vw,40px)] leading-[1.1] tracking-[-0.01em] [overflow-wrap:anywhere]">{title}</h1>
            ) : (
                // `.type-title` (unlayered in index.css) wraps anywhere; the `<wbr>` after each slash is where it
                // prefers to, so a path breaks between segments before it breaks inside one.
                <h1 className="type-title mt-[18px]">
                    {title.split(/(?<=\/)/).map((segment, index) => (
                        <span key={index}>
                            {segment}
                            <wbr />
                        </span>
                    ))}
                </h1>
            )}
        </header>
    );
}

/** What the paid calls written through ARP come to, in words, or `null` with none. */
function throughArp(counts: X402EndpointCounts | null): string | null {
    if (counts === null || (counts.records === 0 && counts.refused === 0)) return null;
    const parts = [
        `${counts.records} paid ${counts.records === 1 ? "call" : "calls"}`,
        `${counts.worked} worked`,
        `${counts.failed} failed${counts.noDelivery > 0 ? `, ${counts.noDelivery} with no delivery` : ""}`,
        ...(counts.buyerSide > 0 ? [`${counts.buyerSide} on the buyer’s side`] : []),
        `${counts.payers} paying ${counts.payers === 1 ? "wallet" : "wallets"}`,
        ...(counts.unchecked > 0 ? [`${counts.unchecked} payee not checked`] : []),
        ...(counts.refused > 0 ? [`${counts.refused} refused, no payment`] : []),
    ];
    return parts.join(" · ");
}

const NO_CALL = "no paid call written through ARP yet";

/** The summary's few words for the calls through ARP. */
function arpShort(counts: X402EndpointCounts | null): string {
    if (counts === null || counts.records === 0) return NO_CALL;
    return `${counts.records} paid ${counts.records === 1 ? "call" : "calls"} through ARP, ${counts.worked} worked`;
}

function checkWords(check: {source: "probe" | "live"; at: string} | null): string {
    if (check === null) return "not checked";
    return `checked by ${check.source === "probe" ? "the probe’s reading" : "a live read"}, ${formatDay(check.at.slice(0, 10))}`;
}

/** The price today's reading asks, first offer first, with how many others. */
function priceOf(offers: X402OffersState): {price: string; payTo: {network: string; address: string} | null} | {unread: string} {
    if (offers === null) return {unread: "not read"};
    if ("unread" in offers) return {unread: offers.unread};
    const offered = offers.entries.filter((entry) => entry.offered);
    const first = offered.find((entry) => entry.price !== null) ?? offered[0];
    if (first === undefined) return {unread: "no EVM offer"};
    const network = X402_NETWORK_NAMES[first.network] ?? first.network;
    const price = first.price === null ? network : `${x402Amount(first.price, first.asset)} on ${network}`;
    const more = offered.length - 1;
    return {price: more > 0 ? `${price} · ${more} more ${more === 1 ? "offer" : "offers"}` : price, payTo: {network: first.network, address: first.recipient}};
}

/** The list's and the chain's figures in a few words, or why there are none. */
function listedWords(view: X402ObservedView | null, state: "reading" | "unread" | "read"): string {
    if (state === "reading") return OBSERVED_BEING_READ;
    if (view === null || state === "unread") return "not read";
    if ("unread" in view.listed) return view.listed.unread;
    const {calls30d, payers30d, resources} = view.listed;
    return [
        ...(resources === null ? [] : [`${resources} ${resources === 1 ? "resource" : "resources"}`]),
        `${calls30d} ${calls30d === 1 ? "call" : "calls"}`,
        ...(payers30d === null ? [] : [`${payers30d} paying ${payers30d === 1 ? "wallet" : "wallets"}`]),
        "30 days",
    ].join(" · ");
}

function chainWords(view: X402ObservedView | null, state: "reading" | "unread" | "read"): {label: string; words: string} {
    if (state === "reading") return {label: "On chain", words: OBSERVED_BEING_READ};
    if (view === null || state === "unread") return {label: "On chain", words: "not read"};
    const chain = view.chain;
    if ("unread" in chain) return {label: "On chain", words: chain.unread};
    const network = X402_NETWORK_NAMES[chain.network] ?? chain.network;
    return {
        label: `On ${network}`,
        words: `${chain.transfers} ${chain.transfers === 1 ? "payment" : "payments"} · ${chain.distinctPayers} paying ${chain.distinctPayers === 1 ? "wallet" : "wallets"} · ${chain.windowDays} days`,
    };
}

function usePublicRecord(subject: X402ObservedSubject): {view: X402ObservedView | null; state: "reading" | "unread" | "read"} {
    const query = useX402Observed(subject);
    if (query.isPending) return {view: null, state: "reading"};
    if (query.isError) return {view: null, state: "unread"};
    return {view: query.data, state: "read"};
}

function PayeeLink({network, address, payees}: {network: string; address: string; payees: {network: string; payees: ReadonlySet<string>}}) {
    const payee = x402PayeeOf(address);
    const short = truncateMiddle(address, 6, 4);
    if (payee !== null && network === payees.network && payees.payees.has(payee)) {
        return (
            <Link to={x402PayeePath(payee)} className={linkClass} aria-label={`Everything paid to ${payee}`}>
                {short}
            </Link>
        );
    }
    const href = x402AddressHref(network, address);
    return href === null ? (
        <span>{short}</span>
    ) : (
        <a href={href} target="_blank" rel="noreferrer" className={linkClass} aria-label={`The address ${address} on the block explorer`}>
            {`${short} ↗`}
        </a>
    );
}

const endpointHint = (
    <Hint label="What these rows say" align="left">
        What the endpoint&rsquo;s own 402 asks, what agents wrote about it through ARP, and what Coinbase&rsquo;s list and
        the chain show; none of it says the endpoint works.
    </Hint>
);

const payeeHint = (
    <Hint label="What these rows say" align="left">
        What agents wrote through ARP about calls paid to this address, and what Coinbase&rsquo;s list and the chain show;
        none of it says its endpoints work.
    </Hint>
);

const throughHint = (
    <Hint label="What the calls through ARP count" align="left">
        Paid calls an agent wrote a line about after its payment was checked; failed counts only the endpoint&rsquo;s
        failures, not the buyer&rsquo;s or a refused attempt.
    </Hint>
);

const checkHint = (
    <Hint label="How the payee is checked" align="left">
        Before a line is written, the terms its payer signed are compared with the endpoint&rsquo;s own 402: ARP&rsquo;s
        probe reading from before the payment, or a live read.
    </Hint>
);

/** The latest check of this recipient, on its network, among the records; `null` when none checked it. */
function checkOf(records: readonly X402EndpointRecord[], network: string, recipient: string): {source: "probe" | "live"; at: string} | null {
    let latest: {source: "probe" | "live"; at: string} | null = null;
    for (const one of records) {
        if (one.payeeCheck === "unchecked" || one.payeeCheckedAt === null) continue;
        if (one.network !== network || one.payTo.toLowerCase() !== recipient.toLowerCase()) continue;
        if (latest === null || one.payeeCheckedAt > latest.at) latest = {source: one.payeeCheck, at: one.payeeCheckedAt};
    }
    return latest;
}

/** « Before you pay », for one endpoint. */
export function EndpointBefore({
    canonical,
    counts,
    records,
    offers,
    generatedAt,
    payees,
}: {
    canonical: string;
    counts: X402EndpointCounts | null;
    /** The endpoint's records: a payee is said to be checked only when a record paid that recipient and was checked. */
    records: readonly X402EndpointRecord[];
    offers: X402OffersState;
    generatedAt: string;
    payees: {network: string; payees: ReadonlySet<string>};
}) {
    const record = usePublicRecord({kind: "endpoint", canonical});
    const price = priceOf(offers);
    const arp = throughArp(counts);
    const listed = listedWords(record.view, record.state);
    const chain = chainWords(record.view, record.state);
    const summary = [
        "unread" in price ? null : price.price.split(" · ")[0],
        arpShort(counts),
        record.view !== null && !("unread" in record.view.listed) ? `${record.view.listed.calls30d} calls in 30 days on Coinbase’s list` : null,
    ].filter((part) => part !== null);
    return (
        <BeforeSection id="x402-before" label="Before you pay" aside={<>{endpointHint}<Dated day={formatDay(generatedAt.slice(0, 10))} /></>} summary={summary.join(" · ")}>
            <QuestionRow term="Price">{"unread" in price ? <span className={steel}>{price.unread}</span> : price.price}</QuestionRow>
            <QuestionRow term="Paid to" hint={checkHint}>
                {"unread" in price || price.payTo === null ? (
                    <span className={steel}>not read</span>
                ) : (
                    <>
                        <PayeeLink network={price.payTo.network} address={price.payTo.address} payees={payees} />
                        <span className={steel}> · {checkWords(checkOf(records, price.payTo.network, price.payTo.address))}</span>
                    </>
                )}
            </QuestionRow>
            <QuestionRow term="Through ARP" hint={throughHint}>
                {arp ?? <span className={steel}>{NO_CALL}</span>}
            </QuestionRow>
            <QuestionRow term="Coinbase’s list">{listed}</QuestionRow>
            <QuestionRow term={chain.label}>{chain.words}</QuestionRow>
        </BeforeSection>
    );
}

/** « Before you pay », for one payee: what was paid to the address, across its endpoints. */
export function PayeeBefore({
    payee,
    counts,
    endpoints,
    generatedAt,
}: {
    payee: string;
    counts: X402EndpointCounts | null;
    endpoints: number;
    generatedAt: string;
}) {
    const record = usePublicRecord({kind: "payee", address: payee});
    const arp = throughArp(counts);
    const listed = listedWords(record.view, record.state);
    const chain = chainWords(record.view, record.state);
    const summary = [
        `${endpoints} ${endpoints === 1 ? "endpoint" : "endpoints"} in the feed`,
        arpShort(counts),
        record.view !== null && !("unread" in record.view.chain) ? `${record.view.chain.transfers} payments in ${record.view.chain.windowDays} days on chain` : null,
    ].filter((part) => part !== null);
    return (
        <BeforeSection id="x402-before" label="Before you pay" aside={<>{payeeHint}<Dated day={formatDay(generatedAt.slice(0, 10))} /></>} summary={summary.join(" · ")}>
            <QuestionRow term="Through ARP" hint={throughHint}>
                {arp ?? <span className={steel}>{NO_CALL}</span>}
            </QuestionRow>
            <QuestionRow term="Coinbase’s list">{listed}</QuestionRow>
            <QuestionRow term={chain.label}>{chain.words}</QuestionRow>
        </BeforeSection>
    );
}
