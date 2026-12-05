import {Link, useSearchParams} from "react-router-dom";

import {Hint} from "../components/brand/Hint";
import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {useX402Feed} from "../hooks/use-x402-feed";
import {formatDay} from "../lib/atom-page";
import {controlClass, linkClass} from "../lib/control-class";
import {cardClass} from "../lib/surface-class";
import {truncateMiddle} from "../services/trust-format";
import {
    x402Amount,
    x402CanonicalOf,
    x402EndpointView,
    X402_FEED_PATH,
    type X402EndpointRecord,
    type X402EndpointView,
} from "../services/x402-endpoint";

const steel = "text-[color:var(--color-steel)]";
const label = `font-mono text-[length:var(--text-label)] uppercase tracking-[0.08em] ${steel}`;
const RECORDS_SHOWN = 20;

/**
 * `/x402?u=<endpoint>` — one x402 endpoint, as ARP's outcomes feed holds it (task 154, ADR `0206`): how many paid
 * calls a line was written about, how they went, how many wallets paid, whether the payee was checked and when, and
 * the latest records with their transaction and their line. Every figure is the feed's own.
 *
 * Content on the left, facts on the right (`ui.md`, ADR `0104`). The right column is where a later panel on where a
 * payer's funds came from would go; nothing is drawn for it now.
 */
export function X402EndpointPage() {
    const [params] = useSearchParams();
    const given = params.get("u");
    const canonical = x402CanonicalOf(given);
    useNavTrail([{label: "x402 endpoint"}]);
    return (
        <section className="max-w-[72rem]">
            <header className="pt-14 pb-8">
                <h1 className="type-display">x402 endpoint</h1>
                <p className="mt-4 font-mono break-all">{canonical ?? given ?? "none named"}</p>
            </header>
            {canonical === null ? (
                <p className={steel}>
                    This address names no endpoint. It takes one as <span className="font-mono">?u=https://…</span>.
                </p>
            ) : (
                <Body canonical={canonical} />
            )}
        </section>
    );
}

function Body({canonical}: {canonical: string}) {
    const query = useX402Feed();
    if (query.isPending) {
        return <PageLoading label="Reading the x402 feed">reading the x402 outcomes feed…</PageLoading>;
    }
    let view: X402EndpointView | null = null;
    if (query.data !== undefined) {
        try {
            view = x402EndpointView(query.data, canonical);
        } catch {
            view = null;
        }
    }
    if (view === null) {
        return (
            <div>
                <p className={steel}>The feed could not be read, so this is not a no.</p>
                <button type="button" onClick={() => void query.refetch()} className={`mt-4 h-9 ${controlClass}`}>
                    Try again
                </button>
            </div>
        );
    }
    return (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
            <div className="min-w-0">
                {view.records.length === 0 ? <NoRecord /> : <Records records={view.records} />}
            </div>
            <aside className="flex flex-col gap-4" aria-label="Facts">
                <Counts view={view} />
                <PayeeCheck view={view} />
                <Source view={view} />
            </aside>
        </div>
    );
}

/** What would make a record appear (`ui.md`: an empty state says how to fill it). */
function NoRecord() {
    return (
        <div>
            <h2 className="font-medium">No record yet</h2>
            <p className={`mt-3 max-w-[64ch] ${steel}`}>
                A record appears when an agent pays this endpoint and its line is written through ARP&rsquo;s sponsoring
                service, which checks the payment first.
            </p>
            <p className="mt-4">
                <Link to="/start/x402" className={linkClass}>
                    Pay an endpoint and write the line →
                </Link>
            </p>
        </div>
    );
}

function Records({records}: {records: readonly X402EndpointRecord[]}) {
    return (
        <section aria-label="Latest records">
            <h2 className="border-b border-[color:var(--color-rule-strong)] pb-2 font-medium">Latest records</h2>
            <ul>
                {records.slice(0, RECORDS_SHOWN).map((record) => (
                    <RecordRow key={record.lineId} record={record} />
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
function RecordRow({record}: {record: X402EndpointRecord}) {
    const said = record.outcome === "worked" ? "worked" : `failed${record.reason === null ? "" : ` · ${record.reason}`}`;
    return (
        <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[color:var(--color-rule)] py-3">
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
        </li>
    );
}

function Counts({view}: {view: X402EndpointView}) {
    const counts = view.counts;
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
                <h2 className={label}>Paid calls</h2>
                <Hint label="What these count" align="right">
                    Lines about a paid call whose payment went to this endpoint&rsquo;s payee. Failed counts the
                    endpoint&rsquo;s failures; a failure on the buyer&rsquo;s side is apart.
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
                </dl>
            )}
        </section>
    );
}

function PayeeCheck({view}: {view: X402EndpointView}) {
    const check = view.payeeCheck;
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

function Source({view}: {view: X402EndpointView}) {
    return (
        <section aria-label="Source" className={`${cardClass} font-mono text-[length:var(--text-body-sm)]`}>
            <h2 className={label}>Source</h2>
            <p className="mt-3">
                <a href={X402_FEED_PATH} className={linkClass}>
                    x402 outcomes feed
                </a>
                <span className={steel}> · {formatDay(view.generatedAt.slice(0, 10))}</span>
            </p>
            {view.verifiedBy === null ? null : (
                <p className={`mt-1 break-all ${steel}`}>verified by {view.verifiedBy.map((address) => truncateMiddle(address, 6, 4)).join(", ")}</p>
            )}
            <p className="mt-3">
                <Link to="/docs/x402-feed#what-a-record-does-not-prove" className={linkClass}>
                    What a record does not prove
                </Link>
            </p>
        </section>
    );
}
