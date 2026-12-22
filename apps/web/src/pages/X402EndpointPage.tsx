import {useSearchParams} from "react-router-dom";

import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {CountsCard, DeclaredCard, FeedUnread, FundingCard, NoRecord, ObservedCard, OffersCard, PayeeCheckCard, Records, RefusedRecords, SourceCard, steel} from "../components/x402/X402Parts";
import {useX402Feed} from "../hooks/use-x402-feed";
import {useX402Observed} from "../hooks/use-x402-observed";
import {x402CanonicalOf, x402EndpointView, x402PayeesOf, type X402EndpointView} from "../services/x402-endpoint";

import {X402PayeePage} from "./X402PayeePage";

/**
 * `/x402?u=<endpoint>` — one x402 endpoint, as ARP's outcomes feed holds it (task 154, ADR `0206`): how many paid
 * calls a line was written about, how they went, how many wallets paid, whether the payee was checked and when, and
 * the latest records with their transaction, their line and the address they paid. Every figure is the feed's own.
 * Refused attempts are listed after them, apart, as backed by no payment (task 158, ADR `0210`).
 *
 * `/x402?payee=<address>` is the same records by the address paid (task 156, ADR `0208`), in {@link X402PayeePage}.
 *
 * Content on the left, facts on the right (`ui.md`, ADR `0104`). Among the facts, where the payers' money came from
 * (task 167, ADR `0218`), as the feed read it, and what the endpoint offers to be paid through, by recipient (task 170,
 * ADR `0219`).
 */
export function X402EndpointPage() {
    const [params] = useSearchParams();
    if (params.has("payee")) return <X402PayeePage given={params.get("payee")} />;
    return <EndpointPage given={params.get("u")} />;
}

function EndpointPage({given}: {given: string | null}) {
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
    if (view === null) return <FeedUnread onRetry={() => void query.refetch()} />;
    return (
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
            <div className="flex min-w-0 flex-col gap-10">
                {view.records.length === 0 && view.refused.length === 0 ? <NoRecord what="endpoint" /> : null}
                {view.records.length === 0 ? null : <Records records={view.records} links={{kind: "endpoint", payees: x402PayeesOf(query.data)}} />}
                {view.refused.length === 0 ? null : <RefusedRecords entries={view.refused} links="endpoint" />}
            </div>
            <aside className="flex flex-col gap-4" aria-label="Facts">
                <CountsCard
                    counts={view.counts}
                    title="Paid calls"
                    hint="Lines about a paid call whose payment went to this endpoint’s payee. Failed counts the endpoint’s failures; a failure on the buyer’s side is apart, and so is a refused attempt, which no payment backs."
                />
                <PayeeCheckCard check={view.payeeCheck} />
                <OffersCard offers={view.offers} payees={x402PayeesOf(query.data)} />
                <Observed canonical={canonical} />
                <FundingCard funding={view.funding} />
                <DeclaredCard declared={view.declared} />
                <SourceCard generatedAt={view.generatedAt} verifiedBy={view.verifiedBy} />
            </aside>
        </div>
    );
}

/** The public record's card: absent when the service's answer carries none (before task 176). */
function Observed({canonical}: {canonical: string}) {
    const query = useX402Observed(canonical);
    if (query.isPending) return <ObservedCard state={{kind: "reading"}} />;
    if (query.isError) return <ObservedCard state={{kind: "unread"}} />;
    if (query.data === null) return null;
    return <ObservedCard state={{kind: "read", view: query.data}} />;
}
