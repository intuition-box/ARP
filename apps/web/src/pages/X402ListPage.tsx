import {Link} from "react-router-dom";

import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {X402Head} from "../components/x402/X402Before";
import {FeedNotOnChain, FeedUnread, steel} from "../components/x402/X402Parts";
import {useX402Feed} from "../hooks/use-x402-feed";
import {linkClass} from "../lib/control-class";
import {x402EndpointList, x402EndpointParts, x402EndpointPath, type X402EndpointCounts, type X402EndpointList} from "../services/x402-endpoint";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The row's figures, the endpoint page's words, the feed's own counts. */
function figures(counts: X402EndpointCounts): string {
    const parts = [plural(counts.records, "paid call", "paid calls"), `${counts.worked} worked`, `${counts.failed} failed`];
    if (counts.refused > 0) parts.push(`${counts.refused} refused`);
    parts.push(plural(counts.payers, "paying wallet", "paying wallets"));
    return parts.join(" · ");
}

/**
 * `/x402` with no endpoint and no payee named: every endpoint ARP's x402 outcomes feed summarises, the most paid calls
 * first, each linked to its own page. It is the nav's x402 tab, so the bare address lands on something.
 */
export function X402ListPage() {
    useNavTrail([{label: "x402 endpoints"}]);
    const query = useX402Feed();
    let list: X402EndpointList | null = null;
    if (query.data !== undefined) {
        try {
            list = x402EndpointList(query.data);
        } catch {
            list = null;
        }
    }
    return (
        <article className="mt-8">
            <X402Head tag="x402" title="Endpoints" />
            <div className="mt-8">
                {!query.onChain ? (
                    <FeedNotOnChain />
                ) : query.isPending ? (
                    <PageLoading label="Reading the x402 feed">reading the x402 outcomes feed…</PageLoading>
                ) : list === null ? (
                    <FeedUnread onRetry={() => void query.refetch()} />
                ) : list.rows.length === 0 ? (
                    <div>
                        <h2 className="font-medium">No endpoint yet</h2>
                        <p className={`mt-3 max-w-[64ch] ${steel}`}>
                            An endpoint appears when an agent pays it and its line is written through ARP’s sponsoring service, which checks the payment first.
                        </p>
                        <p className="mt-4">
                            <Link to="/start/x402" className={linkClass}>
                                Pay an endpoint and write the line →
                            </Link>
                        </p>
                    </div>
                ) : (
                    <ul aria-label="x402 endpoints" className="border-t border-[color:var(--color-rule)]">
                        {list.rows.map(({canonical, counts}) => {
                            const {host, path} = x402EndpointParts(canonical);
                            return (
                                <li key={canonical} className="border-b border-[color:var(--color-rule)] hover:bg-[color:var(--color-raised)]">
                                    <Link to={x402EndpointPath(canonical)} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-2 py-3">
                                        <span className="min-w-0 [overflow-wrap:anywhere]">
                                            <span className="font-mono text-[13px]">{path}</span>
                                            {host === path ? null : <span className={`ml-3 font-mono text-[12px] ${steel}`}>{host}</span>}
                                        </span>
                                        <span className={`font-mono text-[12px] ${steel}`}>{figures(counts)}</span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>
        </article>
    );
}
