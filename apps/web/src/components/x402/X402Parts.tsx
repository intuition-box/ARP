import type {ReactNode} from "react";
import {Link} from "react-router-dom";

import {Hint} from "../brand/Hint";
import {formatDay} from "../../lib/atom-page";
import {controlClass, linkClass} from "../../lib/control-class";
import {cardClass} from "../../lib/surface-class";
import {truncateMiddle} from "../../services/trust-format";
import {
    x402AddressHref,
    x402Amount,
    x402EndpointPath,
    x402PayeeOf,
    x402PayeePath,
    X402_FEED_PATH,
    type X402DeclaredState,
    type X402EndpointCounts,
    type X402EndpointRecord,
    type X402FundingFigures,
    type X402FundingState,
    type X402OfferEntry,
    type X402OffersState,
    type X402RefusedEntry,
    X402_NETWORK_NAMES,
} from "../../services/x402-endpoint";
import {useX402Observed} from "../../hooks/use-x402-observed";
import type {X402ObservedSubject, X402ObservedView} from "../../services/x402-observed";

/**
 * The pieces the two x402 views share (task 154, task 156): one endpoint's records (`/x402?u=`) and one payee's
 * (`/x402?payee=`), and their refused attempts (task 158, ADR `0210`), listed apart and marked as backed by no payment.
 * Every figure is the feed's own.
 */
export const steel = "text-[color:var(--color-steel)]";
const label = `font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`;
const RECORDS_SHOWN = 20;

/** The feed did not answer, or answered something else: not a no. */
export function FeedUnread({onRetry}: {onRetry: () => void}) {
    return (
        <div>
            <p className={steel}>The feed could not be read, so this is not a no.</p>
            <button type="button" onClick={onRetry} className={`mt-4 h-9 ${controlClass}`}>
                Try again
            </button>
        </div>
    );
}

/** What would make a record appear (`ui.md`: an empty state says how to fill it). */
export function NoRecord({what}: {what: "endpoint" | "address"}) {
    return (
        <div>
            <h2 className="font-medium">No record yet</h2>
            <p className={`mt-3 max-w-[64ch] ${steel}`}>
                {what === "endpoint"
                    ? "A record appears when an agent pays this endpoint and its line is written through ARP’s sponsoring service, which checks the payment first."
                    : "A record appears when an agent pays an endpoint whose payee is this address and its line is written through ARP’s sponsoring service, which checks the payment first."}
            </p>
            <p className="mt-4">
                <Link to="/start/x402" className={linkClass}>
                    Pay an endpoint and write the line →
                </Link>
            </p>
        </div>
    );
}

/**
 * Where a record's row links beside its transaction and its line: the payee's page from an endpoint's view (when the
 * feed counts that payee), the endpoint's page from a payee's view.
 */
export type RecordLinks = {kind: "endpoint"; payees: {network: string; payees: ReadonlySet<string>}} | {kind: "payee"};

export function Records({records, links}: {records: readonly X402EndpointRecord[]; links: RecordLinks}) {
    return (
        <section aria-label="Latest records">
            <h2 className="border-b border-[color:var(--color-rule-strong)] pb-2 font-medium">Latest records</h2>
            <ul>
                {records.slice(0, RECORDS_SHOWN).map((record) => (
                    <RecordRow key={record.lineId} record={record} links={links} />
                ))}
            </ul>
            {records.length > RECORDS_SHOWN ? (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                    {records.length - RECORDS_SHOWN} older in the feed
                </p>
            ) : null}
        </section>
    );
}

/** One paid call: what the line said, the day it was paid, the amount, who paid, the transaction and the line. */
function RecordRow({record, links}: {record: X402EndpointRecord; links: RecordLinks}) {
    const said = record.outcome === "worked" ? "worked" : `failed${record.reason === null ? "" : ` · ${record.reason}`}`;
    const payee = x402PayeeOf(record.payTo);
    const payeeLinked =
        links.kind === "endpoint" && payee !== null && record.network === links.payees.network && links.payees.payees.has(payee) ? payee : null;
    return (
        <li className="border-b border-[color:var(--color-rule)] py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-mono">{said}</span>
                    <span className={`font-mono text-[length:var(--text-body-sm)] tabular-nums ${steel}`}>
                        {x402Amount(record.amount, record.asset)} · paid by {truncateMiddle(record.payer, 6, 4)}
                    </span>
                </span>
                <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)]">
                    <span className="whitespace-nowrap tabular-nums text-[color:var(--color-silver)]">{formatDay(record.paidAt.slice(0, 10))}</span>
                    {record.txHref === null ? (
                        <span>{truncateMiddle(record.tx, 6, 4)}</span>
                    ) : (
                        <a href={record.txHref} target="_blank" rel="noreferrer" className={linkClass} aria-label={`Payment transaction ${record.tx}`}>
                            {`${truncateMiddle(record.tx, 6, 4)} ↗`}
                        </a>
                    )}
                    <Link to={`/check/wallet/${record.writer}`} className={linkClass} aria-label={`The line, among the lines of ${record.writer}`}>
                        line
                    </Link>
                </span>
            </div>
            <RowFoot>
                {links.kind === "payee" ? (
                    <>
                        <Link to={x402EndpointPath(record.canonical)} className={`break-all ${linkClass}`} aria-label={`The endpoint ${record.canonical}`}>
                            {record.canonical}
                        </Link>
                        <span className={steel}>{payeeCheckWords(record)}</span>
                    </>
                ) : (
                    <>
                        <span className={steel}>to</span>
                        {payeeLinked === null ? (
                            <span className={steel}>{truncateMiddle(record.payTo, 6, 4)}</span>
                        ) : (
                            <Link to={x402PayeePath(payeeLinked)} className={linkClass} aria-label={`Everything paid to ${payeeLinked}`}>
                                {truncateMiddle(payeeLinked, 6, 4)}
                            </Link>
                        )}
                    </>
                )}
            </RowFoot>
        </li>
    );
}

/** Refused attempts (ADR `0210`): an agent's word that its payment was refused, apart from the paid records. */
export function RefusedRecords({entries, links}: {entries: readonly X402RefusedEntry[]; links: RecordLinks["kind"]}) {
    return (
        <section aria-label="Refused attempts">
            <div className="flex items-center justify-between gap-2 border-b border-[color:var(--color-rule-strong)] pb-2">
                <h2 className="font-medium">Refused attempts</h2>
                <Hint label="What a refused attempt is" align="right">
                    An agent&rsquo;s word that its x402 payment was refused before it settled. No payment backs it, and it is not
                    counted as a failure of the endpoint.
                </Hint>
            </div>
            <ul>
                {entries.slice(0, RECORDS_SHOWN).map((entry) => (
                    <RefusedRow key={entry.lineId} entry={entry} links={links} />
                ))}
            </ul>
            {entries.length > RECORDS_SHOWN ? (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                    {entries.length - RECORDS_SHOWN} older in the feed
                </p>
            ) : null}
        </section>
    );
}

/** One refused attempt: the terms it was refused against when the agent saw them, the day it was written, its line. */
function RefusedRow({entry, links}: {entry: X402RefusedEntry; links: RecordLinks["kind"]}) {
    // The payee asked for stays plain text: a refused attempt paid it nothing, so it does not link to its page.
    const terms =
        entry.payTo === null || entry.price === null || entry.asset === null
            ? "no terms seen"
            : `${x402Amount(entry.price, entry.asset)} asked · to ${truncateMiddle(entry.payTo, 6, 4)}`;
    return (
        <li className="border-b border-[color:var(--color-rule)] py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
                    <span className="font-mono">refused</span>
                    <span className={`font-mono text-[length:var(--text-body-sm)] tabular-nums ${steel}`}>{terms}</span>
                </span>
                <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)]">
                    <span className="whitespace-nowrap tabular-nums text-[color:var(--color-silver)]">{formatDay(entry.writtenAt.slice(0, 10))}</span>
                    <span className={steel}>no payment</span>
                    <Link to={`/check/wallet/${entry.writer}`} className={linkClass} aria-label={`The refused attempt's line, among the lines of ${entry.writer}`}>
                        line
                    </Link>
                </span>
            </div>
            {links === "payee" ? (
                <RowFoot>
                    <Link to={x402EndpointPath(entry.canonical)} className={`break-all ${linkClass}`} aria-label={`The endpoint ${entry.canonical}`}>
                        {entry.canonical}
                    </Link>
                </RowFoot>
            ) : null}
        </li>
    );
}

function RowFoot({children}: {children: ReactNode}) {
    return <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 font-mono text-[length:var(--text-body-sm)]">{children}</p>;
}

function payeeCheckWords(record: X402EndpointRecord): string {
    if (record.payeeCheck === "unchecked" || record.payeeCheckedAt === null) return "payee not checked";
    const day = formatDay(record.payeeCheckedAt.slice(0, 10));
    return `payee checked by ${record.payeeCheck === "probe" ? "the probe's reading" : "a live read"}, ${day}`;
}

export function CountsCard({counts, title, hint}: {counts: X402EndpointCounts | null; title: string; hint: string}) {
    const rows: [string, number][] =
        counts === null
            ? []
            : [
                  ["records", counts.records],
                  ["worked", counts.worked],
                  ["failed", counts.failed],
                  ["no delivery", counts.noDelivery],
                  ["buyer's side", counts.buyerSide],
                  ["paying wallets", counts.payers],
              ];
    return (
        <section aria-label="Counts" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>{title}</h2>
                <Hint label="What these count" align="right">
                    {hint}
                </Hint>
            </div>
            {counts === null ? (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] ${steel}`}>none in the feed</p>
            ) : (
                <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)] tabular-nums">
                    {rows.map(([name, value]) => (
                        <div key={name} className="contents">
                            <dt className={steel}>{name}</dt>
                            <dd className="text-right">{value}</dd>
                        </div>
                    ))}
                    {counts.unchecked > 0 ? (
                        <div className="contents">
                            <dt className={steel}>payee not checked</dt>
                            <dd className="text-right">{counts.unchecked}</dd>
                        </div>
                    ) : null}
                    {counts.refused > 0 ? (
                        <div className="contents">
                            <dt className={steel}>refused, no payment</dt>
                            <dd className="text-right">{counts.refused}</dd>
                        </div>
                    ) : null}
                </dl>
            )}
        </section>
    );
}

export function PayeeCheckCard({check}: {check: {source: "probe" | "live"; at: string} | null}) {
    return (
        <section aria-label="Payee check" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>Payee</h2>
                <Hint label="How the payee is checked" align="right">
                    Before writing the line, ARP&rsquo;s sponsoring service compares the terms the payer signed with the
                    endpoint&rsquo;s own 402: ARP&rsquo;s probe reading from before the payment, or a live read.
                </Hint>
            </div>
            <p className="mt-3 font-mono text-[length:var(--text-body-sm)]">
                {check === null
                    ? "not checked"
                    : `checked by ${check.source === "probe" ? "the probe's reading" : "a live read"}, ${formatDay(check.at.slice(0, 10))}`}
            </p>
        </section>
    );
}

export function SourceCard({generatedAt, verifiedBy}: {generatedAt: string; verifiedBy: readonly string[] | null}) {
    return (
        <section aria-label="Source" className={`${cardClass} font-mono text-[length:var(--text-body-sm)]`}>
            <h2 className={label}>Source</h2>
            <p className="mt-3">
                <a href={X402_FEED_PATH} className={linkClass}>
                    x402 outcomes feed
                </a>
                <span className={steel}> · {formatDay(generatedAt.slice(0, 10))}</span>
            </p>
            {verifiedBy === null ? null : (
                <p className={`mt-1 break-all ${steel}`}>verified by {verifiedBy.map((address) => truncateMiddle(address, 6, 4)).join(", ")}</p>
            )}
            <p className="mt-3">
                <Link to="/docs/x402-feed#what-a-record-does-not-prove" className={linkClass}>
                    What a record does not prove
                </Link>
            </p>
        </section>
    );
}

/** A share of 0 to 1 as a percentage, one decimal at most. */
function percent(share: number): string {
    return `${Number((share * 100).toFixed(1))} %`;
}

/** One figure, its name, and its definition one click away. */
function FundingRow({name, value, definition}: {name: string; value: string; definition: string}) {
    return (
        <div className="contents">
            <dt className={`flex items-center gap-1.5 ${steel}`}>
                {name}
                <Hint label={`What ${name} counts`} align="right">
                    {definition}
                </Hint>
            </dt>
            <dd className="text-right">{value}</dd>
        </div>
    );
}

/**
 * Where the payers' money came from (task 167, ADR `0218`): the feed's figures beside the paying wallets, each with its
 * definition in a `Hint`, and the funders of most payers. Facts only: no figure here is a verdict about the seller, and
 * none moves an order. Nothing when the feed predates the field.
 */
export function FundingCard({funding}: {funding: X402FundingState}) {
    if (funding === null) return null;
    return (
        <section aria-label="Where the payers' money came from" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>Where the payers&rsquo; money came from</h2>
                <Hint label="How the funding is read" align="right">
                    Each payer&rsquo;s USDC transfers in, read on the paying chain from 30 days before its first payment, one
                    hop back: a funder&rsquo;s own funding is not read, and neither is native ETH.
                </Hint>
            </div>
            {"unread" in funding ? (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] break-words ${steel}`}>not read · {funding.unread}</p>
            ) : (
                <FundingFiguresList figures={funding.figures} />
            )}
        </section>
    );
}

function FundingFiguresList({figures}: {figures: X402FundingFigures}) {
    return (
        <>
            <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)] tabular-nums">
                <FundingRow name="paying wallets" value={String(figures.payers)} definition="Distinct addresses that paid, among the payments counted above." />
                <FundingRow
                    name="funders"
                    value={String(figures.funders)}
                    definition="Distinct addresses that sent each payer most of its money before its first payment; an address that sent to 50 or more addresses in the hour before is left out."
                />
                <FundingRow
                    name="funded by the payee"
                    value={`${figures.payeeFundedPayers} of ${figures.payers}`}
                    definition="Payers whose largest funder before their first payment is an address the endpoint’s own 402 named as its payee."
                />
                <FundingRow
                    name="volume from the payee"
                    value={figures.payeeFundedVolumeShare === null ? "none paid" : percent(figures.payeeFundedVolumeShare)}
                    definition="Each payment counted in proportion to the payee’s share of the payer’s money in up to that payment, never recomputed later."
                />
                <FundingRow
                    name="funded within the hour"
                    value={String(figures.fundedWithin60Min)}
                    definition="Payers whose last transfer in before their first payment came less than 60 minutes before it."
                />
                <FundingRow
                    name="same amount"
                    value={String(figures.repeatedFundingAmounts)}
                    definition="Payers funded with exactly the amount another payer was funded with."
                />
                <FundingRow
                    name="sent back"
                    value={String(figures.refunds)}
                    definition="Payers that sent money back to the address that funded them after their first payment."
                />
                {figures.railFundedPayers > 0 ? (
                    <FundingRow
                        name="through a rail"
                        value={String(figures.railFundedPayers)}
                        definition="Payers funded by an address that sent to 50 or more addresses in the hour before: not treated as one funder."
                    />
                ) : null}
                {figures.payersWithoutInflow > 0 ? (
                    <FundingRow
                        name="no transfer in"
                        value={String(figures.payersWithoutInflow)}
                        definition="Payers with no USDC transfer in during the 30 days before their first payment: their funding is not known."
                    />
                ) : null}
            </dl>
            {figures.topFunders.length === 0 ? null : (
                <ul aria-label="Funders" className="mt-4 border-t border-[color:var(--color-rule)] pt-3 font-mono text-[length:var(--text-body-sm)]">
                    {figures.topFunders.map((funder) => (
                        <FunderRow key={funder.address} network={figures.network} {...funder} />
                    ))}
                </ul>
            )}
            <p className={`mt-3 font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`}>
                {figures.lookbackDays} days back · one hop
            </p>
        </>
    );
}

function FunderRow({network, address, payers, payee, rail}: {network: string; address: string; payers: number; payee: boolean; rail: boolean}) {
    const href = x402AddressHref(network, address);
    const short = truncateMiddle(address, 6, 4);
    return (
        <li className="flex items-baseline justify-between gap-4 py-0.5 tabular-nums">
            <span className="flex items-baseline gap-2">
                {href === null ? (
                    <span>{short}</span>
                ) : (
                    <a href={href} target="_blank" rel="noreferrer" className={linkClass} aria-label={`The funder ${address} on the block explorer`}>
                        {`${short} ↗`}
                    </a>
                )}
                {payee ? <span className={steel}>payee</span> : null}
                {rail ? <span className={steel}>rail</span> : null}
            </span>
            <span className={steel}>
                {payers} {payers === 1 ? "payer" : "payers"}
            </span>
        </li>
    );
}

/**
 * What the endpoint offers to be paid through, by recipient (task 170, ADR `0219`): one row per network, asset and
 * address paid, from a reading of the endpoint's own `402`, with the payers and the volume the feed's records paid
 * there. `unkeyed` marks a recipient no record in the feed paid; `not offered now` one the records paid and the reading
 * no longer names. Facts only. Nothing when the feed predates the field.
 */
export function OffersCard({offers, payees}: {offers: X402OffersState; payees: {network: string; payees: ReadonlySet<string>}}) {
    if (offers === null) return null;
    return (
        <section aria-label="Paid through" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>Paid through</h2>
                <Hint label="How the offers are read" align="right">
                    What a reading of the endpoint&rsquo;s own 402 offers, by network, asset and address paid, beside what the
                    payments counted above paid there. Unkeyed: no payment in this feed went to that address. Not offered now: a
                    payment went there and today&rsquo;s 402 no longer names it.
                </Hint>
            </div>
            {"unread" in offers ? (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] break-words ${steel}`}>not read · {offers.unread}</p>
            ) : (
                <>
                    {offers.entries.length === 0 ? (
                        <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] ${steel}`}>no EVM offer</p>
                    ) : (
                        <ul aria-label="Offers" className="mt-1 font-mono text-[length:var(--text-body-sm)]">
                            {offers.entries.map((entry) => (
                                <OfferRow key={`${entry.network}|${entry.asset}|${entry.recipient}`} entry={entry} payees={payees} />
                            ))}
                        </ul>
                    )}
                    {offers.readAt === null ? null : (
                        <p className={`mt-3 font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`}>
                            read {formatDay(offers.readAt.slice(0, 10))}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}

function OfferRow({entry, payees}: {entry: X402OfferEntry; payees: {network: string; payees: ReadonlySet<string>}}) {
    const payee = x402PayeeOf(entry.recipient);
    const short = truncateMiddle(entry.recipient, 6, 4);
    const href = x402AddressHref(entry.network, entry.recipient);
    const terms = [X402_NETWORK_NAMES[entry.network] ?? entry.network, ...entry.schemes, ...(entry.price === null ? [] : [x402Amount(entry.price, entry.asset)])];
    return (
        <li className="border-b border-[color:var(--color-rule)] py-2 last:border-b-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="flex items-baseline gap-2">
                    {payee !== null && entry.network === payees.network && payees.payees.has(payee) ? (
                        <Link to={x402PayeePath(payee)} className={linkClass} aria-label={`Everything paid to ${payee}`}>
                            {short}
                        </Link>
                    ) : href === null ? (
                        <span>{short}</span>
                    ) : (
                        <a href={href} target="_blank" rel="noreferrer" className={linkClass} aria-label={`The address ${entry.recipient} on the block explorer`}>
                            {`${short} ↗`}
                        </a>
                    )}
                    {entry.keyed ? null : <span className={steel}>unkeyed</span>}
                    {entry.offered ? null : <span className={steel}>not offered now</span>}
                </span>
                <span className="tabular-nums">
                    {entry.payers} {entry.payers === 1 ? "payer" : "payers"} · {x402Amount(entry.volume, entry.asset)}
                </span>
            </div>
            <p className={`mt-0.5 break-words ${steel}`}>{terms.join(" · ")}</p>
        </li>
    );
}

/**
 * The endpoint's payers against the wallet list its seller publishes as its own (task 171). Absent when ARP knows no
 * list for the endpoint's host: no card is no list, not "none of them".
 */
export function DeclaredCard({declared}: {declared: X402DeclaredState}) {
    if (declared === null) return null;
    return (
        <section aria-label="The seller's own wallets" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>The seller&rsquo;s own wallets</h2>
                <Hint label="What the seller's list says" align="right">
                    The wallets the seller publishes as its own traffic, and how many of the payers counted above are on it. The
                    seller&rsquo;s word, copied by ARP on the day shown.
                </Hint>
            </div>
            <dl className="mt-1 font-mono text-[length:var(--text-body-sm)]">
                <div className="flex items-baseline justify-between gap-4 border-b border-[color:var(--color-rule)] py-2">
                    <dt className={steel}>payers on the list</dt>
                    <dd className="tabular-nums">
                        {declared.payersDeclared} of {declared.payers}
                    </dd>
                </div>
                {declared.volumeShare === null ? null : (
                    <div className="flex items-baseline justify-between gap-4 border-b border-[color:var(--color-rule)] py-2">
                        <dt className={steel}>volume from the list</dt>
                        <dd className="tabular-nums">{percent(declared.volumeShare)}</dd>
                    </div>
                )}
                {declared.byLabel.map((one) => (
                    <div key={one.label} className="flex items-baseline justify-between gap-4 border-b border-[color:var(--color-rule)] py-2">
                        <dt className={`break-all ${steel}`}>{one.label}</dt>
                        <dd className="tabular-nums">{one.payers}</dd>
                    </div>
                ))}
                <div className="flex items-baseline justify-between gap-4 py-2">
                    <dt className={steel}>wallets listed</dt>
                    <dd className="tabular-nums">{declared.wallets}</dd>
                </div>
            </dl>
            <p className={`mt-3 font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`}>
                <a href={declared.source} target="_blank" rel="noreferrer" className={linkClass} aria-label={`${declared.seller}'s list of its own wallets`}>
                    {`${declared.seller}'s list ↗`}
                </a>{" "}
                · read {formatDay(declared.readAt)}
            </p>
        </section>
    );
}

/** What the page holds of the public record: the service's answer, still on its way, or not had. */
export type X402ObservedState = {kind: "read"; view: X402ObservedView} | {kind: "reading"} | {kind: "unread"};

const observedFigures = "mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)] tabular-nums";
const observedHead = `mt-4 border-t border-[color:var(--color-rule)] pt-3 ${label}`;

/**
 * What the public record says about an endpoint (task 177) or a payee (task 178) before any line (ADR `0222`, ADR
 * `0223`): Coinbase's x402 list, with its own figures, and the USDC transfers to the payee on the chain they settle on.
 * The two are kept apart and neither is a verdict. `Observed` leaves it out when the service's answer carries none.
 */
export function ObservedCard({state, about = "endpoint"}: {state: X402ObservedState; about?: "endpoint" | "payee"}) {
    return (
        <section aria-label="On the public record" className={cardClass}>
            <div className="flex items-center justify-between gap-2">
                <h2 className={label}>On the public record</h2>
                <Hint label="What the public record is" align="right">
                    {about === "endpoint"
                        ? "What others publish about this endpoint, before any line: Coinbase’s x402 list, with its own figures, and the USDC transfers to its payee on the chain. A transfer to the payee is not proof of a call to this endpoint: a payee can serve several. Neither says the endpoint works."
                        : "What others publish about this address, before any line: the resources Coinbase’s x402 list names it for, with the list’s own figures, and the USDC transfers to it on the chain, whatever they paid for. Neither says its endpoints work."}
                </Hint>
            </div>
            {state.kind === "read" ? (
                <>
                    <ListedPart listed={state.view.listed} />
                    <ChainPart chain={state.view.chain} />
                </>
            ) : (
                <p className={`mt-3 font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                    {state.kind === "reading" ? "being read" : "not read · the service did not answer"}
                </p>
            )}
        </section>
    );
}

/** The list's name, from the address ARP read it at: Coinbase's for the one list read today, else its host. */
function listName(source: string): string {
    let host: string;
    try {
        host = new URL(source).host;
    } catch {
        return "The x402 list";
    }
    return host === "api.cdp.coinbase.com" ? "Coinbase’s x402 list" : host;
}

function ListedPart({listed}: {listed: X402ObservedView["listed"]}) {
    return (
        <>
            <h3 className={observedHead}>{"unread" in listed ? "The x402 list" : listName(listed.source)} · 30 days</h3>
            {"unread" in listed ? (
                <p className={`mt-2 font-mono text-[length:var(--text-body-sm)] break-words ${steel}`}>not read · {listed.unread}</p>
            ) : (
                <>
                    <dl className={observedFigures}>
                        {listed.resources === null ? null : (
                            <FundingRow name="resources" value={String(listed.resources)} definition="The list's resources that name this address as their payee, on this network and asset." />
                        )}
                        <FundingRow
                            name="calls"
                            value={String(listed.calls30d)}
                            definition={
                                listed.resources === null
                                    ? "Calls over 30 days, as the list counts them. How it counts is not stated on the list."
                                    : "Calls over 30 days, as the list counts them, summed over those resources. How it counts is not stated on the list."
                            }
                        />
                        {listed.payers30d === null ? null : (
                            <FundingRow name="paying wallets" value={String(listed.payers30d)} definition="Distinct payers over 30 days, as the list counts them." />
                        )}
                    </dl>
                    <p className={`mt-2 font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`}>
                        {listed.updatedAt === null ? "" : `updated ${formatDay(listed.updatedAt.slice(0, 10))} · `}read {formatDay(listed.readAt.slice(0, 10))}
                    </p>
                </>
            )}
        </>
    );
}

function ChainPart({chain}: {chain: X402ObservedView["chain"]}) {
    if ("unread" in chain) {
        return (
            <>
                <h3 className={observedHead}>On chain</h3>
                <p className={`mt-2 font-mono text-[length:var(--text-body-sm)] break-words ${steel}`}>not read · {chain.unread}</p>
            </>
        );
    }
    const href = x402AddressHref(chain.network, chain.payTo);
    const short = truncateMiddle(chain.payTo, 6, 4);
    return (
        <>
            <h3 className={observedHead}>
                On {X402_NETWORK_NAMES[chain.network] ?? chain.network} · {chain.windowDays} days
            </h3>
            <dl className={observedFigures}>
                <FundingRow name="payments" value={String(chain.transfers)} definition="Transfers of the asset to the payee over the window, whoever they paid for." />
                <FundingRow name="paying wallets" value={String(chain.distinctPayers)} definition="Distinct addresses that sent those transfers." />
                <FundingRow name="came back" value={String(chain.payersMoreThanOnce)} definition="Paying wallets that sent more than one transfer." />
                <FundingRow
                    name="largest payer"
                    value={chain.largestPayerShare === null ? "none paid" : percent(chain.largestPayerShare)}
                    definition="The share of the transfers sent by the wallet that sent the most."
                />
                <FundingRow name="volume" value={x402Amount(chain.volume, chain.asset)} definition="The sum of those transfers." />
            </dl>
            <p className={`mt-2 font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`}>
                to{" "}
                {href === null ? (
                    short
                ) : (
                    <a href={href} target="_blank" rel="noreferrer" className={linkClass} aria-label={`The payee ${chain.payTo} on the block explorer`}>
                        {`${short} ↗`}
                    </a>
                )}{" "}
                · read {formatDay(chain.readAt.slice(0, 10))}
            </p>
        </>
    );
}

/** The public record's card for an endpoint or a payee: absent when the service's answer carries none. */
export function Observed({subject}: {subject: X402ObservedSubject}) {
    const query = useX402Observed(subject);
    const about = subject.kind;
    if (query.isPending) return <ObservedCard state={{kind: "reading"}} about={about} />;
    if (query.isError) return <ObservedCard state={{kind: "unread"}} about={about} />;
    if (query.data === null) return null;
    return <ObservedCard state={{kind: "read", view: query.data}} about={about} />;
}
