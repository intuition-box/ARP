import {useSearchParams} from "react-router-dom";

import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {EndpointBefore, X402Head} from "../components/x402/X402Before";
import {DeclaredCard, FeedNotOnChain, FeedUnread, FundingCard, NoRecord, Observed, OffersCard, Records, RefusedRecords, SourceCard, steel} from "../components/x402/X402Parts";
import {useX402Feed} from "../hooks/use-x402-feed";
import {x402CanonicalOf, x402EndpointParts, x402EndpointView, x402PayeesOf, type X402EndpointView} from "../services/x402-endpoint";

import {X402ListPage} from "./X402ListPage";
import {X402PayeePage} from "./X402PayeePage";

/**
 * `/x402?u=<endpoint>` — one x402 endpoint, as ARP's outcomes feed holds it (task 154, ADR `0206`): how many paid
 * calls a line was written about, how they went, how many wallets paid, whether the payee was checked and when, and
 * the latest records with their transaction, their line and the address they paid. Every figure is the feed's own.
 * Refused attempts are listed after them, apart, as backed by no payment (task 158, ADR `0210`).
 *
 * `/x402` with neither names every endpoint the feed summarises, in {@link X402ListPage}: the nav's x402 tab.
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
    if (!params.has("u")) return <X402ListPage />;
    return <EndpointPage given={params.get("u")} />;
}

function EndpointPage({given}: {given: string | null}) {
    const canonical = x402CanonicalOf(given);
    useNavTrail([{label: "x402 endpoint"}]);
    const parts = canonical === null ? null : x402EndpointParts(canonical);
    return (
        <article className="mt-8">
            <X402Head tag="x402 endpoint" title={parts?.path ?? given ?? "none named"}>
                {parts === null ? null : <span className="break-all">{parts.host}</span>}
            </X402Head>
            {canonical === null ? (
                <p className={`mt-6 ${steel}`}>
                    This address names no endpoint. It takes one as <span className="font-mono">?u=https://…</span>.
                </p>
            ) : (
                <Body canonical={canonical} />
            )}
        </article>
    );
}

function Body({canonical}: {canonical: string}) {
    const query = useX402Feed();
    if (!query.onChain) return <FeedNotOnChain />;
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
    const payees = x402PayeesOf(query.data);
    return (
        <div className="mt-8 grid items-start gap-x-12 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)]">
            <div className="flex min-w-0 flex-col gap-10">
                <EndpointBefore
                    canonical={canonical}
                    counts={view.counts}
                    records={view.records}
                    offers={view.offers}
                    generatedAt={view.generatedAt}
                    payees={payees}
                />
                {view.records.length === 0 && view.refused.length === 0 ? <NoRecord what="endpoint" /> : null}
                {view.records.length === 0 ? null : <Records records={view.records} links={{kind: "endpoint", payees}} />}
                {view.refused.length === 0 ? null : <RefusedRecords entries={view.refused} links="endpoint" />}
            </div>
            <aside className="grid gap-4 max-lg:[grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr))]" aria-label="Facts">
                <Observed subject={{kind: "endpoint", canonical}} />
                <OffersCard offers={view.offers} payees={payees} />
                <FundingCard funding={view.funding} />
                <DeclaredCard declared={view.declared} />
                <SourceCard generatedAt={view.generatedAt} verifiedBy={view.verifiedBy} />
            </aside>
        </div>
    );
}
