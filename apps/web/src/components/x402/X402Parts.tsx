import type {ReactNode} from "react";
import {Link} from "react-router-dom";

import {Hint} from "../brand/Hint";
import {formatDay} from "../../lib/atom-page";
import {controlClass, linkClass} from "../../lib/control-class";
import {cardClass} from "../../lib/surface-class";
import {truncateMiddle} from "../../services/trust-format";
import {
    x402Amount,
    x402EndpointPath,
    x402PayeeOf,
    x402PayeePath,
    X402_FEED_PATH,
    type X402EndpointCounts,
    type X402EndpointRecord,
    type X402RefusedEntry,
} from "../../services/x402-endpoint";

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
