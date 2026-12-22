import {Link} from "react-router-dom";

import {Hint} from "../components/brand/Hint";
import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {CountsCard, FeedUnread, FundingCard, NoRecord, Observed, PayeeCheckCard, Records, RefusedRecords, SourceCard, steel} from "../components/x402/X402Parts";
import {useX402Feed} from "../hooks/use-x402-feed";
import {linkClass} from "../lib/control-class";
import {
    x402AddressHref,
    x402EndpointPath,
    x402PayeeOf,
    x402PayeeView,
    X402_NETWORK_NAMES,
    type X402PayeeView,
} from "../services/x402-endpoint";

/**
 * `/x402?payee=<address>` — what was paid to one address, as ARP's outcomes feed holds it (task 156, ADR `0208`): the
 * feed's `by_payee` counts, the endpoints whose own reading named this address as their payee, and the latest records
 * paid to it, each with its transaction, its line and its payee check. One network, the feed's `by_payee_network`: an
 * address is one account per chain. Every figure is the feed's own.
 *
 * Rendered by `X402EndpointPage` when `?payee=` is given, so `/x402` stays one route.
 */
export function X402PayeePage({given}: {given: string | null}) {
    const payee = x402PayeeOf(given);
    useNavTrail([{label: "x402 payee"}]);
    return (
        <section className="max-w-[72rem]">
            <header className="pt-14 pb-8">
                <h1 className="type-display">x402 payee</h1>
                <p className="mt-4 font-mono break-all">{payee ?? (given === null || given === "" ? "none named" : given)}</p>
            </header>
            {payee === null ? (
                <p className={steel}>
                    This names no address. It takes one as <span className="font-mono">?payee=0x…</span>, forty hexadecimal
                    characters.
                </p>
            ) : (
                <Body payee={payee} />
            )}
        </section>
    );
}

function Body({payee}: {payee: string}) {
    const query = useX402Feed();
    if (query.isPending) {
        return <PageLoading label="Reading the x402 feed">reading the x402 outcomes feed…</PageLoading>;
    }
    let view: X402PayeeView | null = null;
    if (query.data !== undefined) {
        try {
            view = x402PayeeView(query.data, payee);
        } catch {
            view = null;
        }
    }
    if (view === null) return <FeedUnread onRetry={() => void query.refetch()} />;
    const explorer = x402AddressHref(view.network, payee);
    return (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
            <div className="flex min-w-0 flex-col gap-10">
                <p className="font-mono text-[length:var(--text-body-sm)]">
                    <span className={steel}>on {X402_NETWORK_NAMES[view.network] ?? view.network}</span>
                    {explorer === null ? null : <span className={steel}> · </span>}
                    {explorer === null ? null : (
                        <a href={explorer} target="_blank" rel="noreferrer" className={linkClass} aria-label={`The address ${payee} on the block explorer`}>
                            explorer ↗
                        </a>
                    )}
                </p>
                {view.endpoints.length === 0 ? null : <Endpoints view={view} />}
                {view.records.length === 0 && view.refused.length === 0 ? <NoRecord what="address" /> : null}
                {view.records.length === 0 ? null : <Records records={view.records} links={{kind: "payee"}} />}
                {view.refused.length === 0 ? null : <RefusedRecords entries={view.refused} links="payee" />}
            </div>
            <aside className="flex flex-col gap-4" aria-label="Facts">
                <CountsCard
                    counts={view.counts}
                    title="Paid to this address"
                    hint="Lines about a paid call to this address, where the endpoint’s own 402 named it as the payee. Failed counts the endpoints’ failures; a failure on the buyer’s side is apart, and so is a refused attempt, which no payment backs."
                />
                <PayeeCheckCard check={view.payeeCheck} />
                <Observed subject={{kind: "payee", address: payee}} />
                <FundingCard funding={view.funding} />
                <SourceCard generatedAt={view.generatedAt} verifiedBy={view.verifiedBy} />
            </aside>
        </div>
    );
}

/** The endpoints whose reading named this payee, each with the endpoint's own counts and a link to its page. */
function Endpoints({view}: {view: X402PayeeView}) {
    return (
        <section aria-label="Endpoints">
            <div className="flex items-center justify-between gap-2 border-b border-[color:var(--color-rule-strong)] pb-2">
                <h2 className="font-medium">Endpoints</h2>
                <Hint label="What the endpoint counts are" align="right">
                    Each endpoint&rsquo;s own counts, over every payee its readings named.
                </Hint>
            </div>
            <ul>
                {view.endpoints.map(({canonical, counts}) => (
                    <li key={canonical} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[color:var(--color-rule)] py-3">
                        <Link to={x402EndpointPath(canonical)} className={`min-w-0 font-mono break-all ${linkClass}`}>
                            {canonical}
                        </Link>
                        <span className={`font-mono text-[length:var(--text-body-sm)] whitespace-nowrap tabular-nums ${steel}`}>
                            {counts === null ? "no count" : `${counts.records} records · ${counts.worked} worked · ${counts.failed} failed`}
                        </span>
                    </li>
                ))}
            </ul>
        </section>
    );
}
