import {useState} from "react";
import {Link, useNavigate} from "react-router-dom";

import {Hint} from "../brand/Hint";
import {RingLoader} from "../brand/RingLoader";
import {useX402ListedTop} from "../../hooks/use-x402-listed";
import {formatDay} from "../../lib/atom-page";
import {controlClass, linkClass} from "../../lib/control-class";
import {
    x402CanonicalOf,
    x402EndpointParts,
    x402EndpointPath,
    X402_NETWORK_NAMES,
} from "../../services/x402-endpoint";
import type {X402ListedRow} from "../../services/x402-listed";
import {OBSERVED_BEING_READ, x402ListName} from "../../services/x402-observed";
import {steel} from "./X402Parts";

const LABEL = `font-mono text-[length:var(--text-label)] uppercase tracking-[0.06em] ${steel}`;
const TH = `${LABEL} pb-2 pr-4 text-right font-normal`;
const TD =
    "border-t border-[color:var(--color-rule)] py-2 pr-4 align-top font-mono text-[length:var(--text-body-sm)] tabular-nums text-right";
const figure = (n: number) => n.toLocaleString("en-US");

/** Any endpoint's page, from its URL: the list below holds only the most called. */
export function CheckEndpoint() {
    const navigate = useNavigate();
    const [value, setValue] = useState("");
    const [refused, setRefused] = useState(false);
    return (
        <form
            className="max-w-[40rem]"
            onSubmit={(event) => {
                event.preventDefault();
                const canonical = x402CanonicalOf(value);
                setRefused(canonical === null);
                if (canonical !== null) navigate(x402EndpointPath(canonical));
            }}
        >
            <label htmlFor="x402-check" className={`block ${LABEL}`}>
                Check an endpoint
            </label>
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                    id="x402-check"
                    type="text"
                    spellCheck={false}
                    autoComplete="off"
                    inputMode="url"
                    value={value}
                    onChange={(event) => {
                        setValue(event.target.value);
                        setRefused(false);
                    }}
                    placeholder="https://api.example.com/x402/…"
                    aria-describedby={refused ? "x402-check-refused" : undefined}
                    className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[color:var(--color-rule-strong)] bg-[color:var(--color-bg)] px-3 font-mono text-[length:var(--text-body-sm)]"
                />
                <button
                    type="submit"
                    disabled={value.trim().length === 0}
                    className={`h-9 ${controlClass}`}
                >
                    Check
                </button>
            </div>
            <p
                id="x402-check-refused"
                aria-live="polite"
                className={`mt-2 min-h-[1.5em] text-[length:var(--text-body-sm)] ${steel}`}
            >
                {refused ? "Not an http or https URL." : ""}
            </p>
        </form>
    );
}

function ChainCells({chain}: {chain: X402ListedRow["chain"]}) {
    if ("unread" in chain) {
        const words = chain.unread === OBSERVED_BEING_READ ? "being read" : `not read · ${chain.unread}`;
        return (
            <td colSpan={2} className={`${TD} ${steel} [overflow-wrap:anywhere]`}>
                {words}
            </td>
        );
    }
    return (
        <>
            <td className={TD}>{figure(chain.transfers)}</td>
            <td className={TD}>{figure(chain.distinctPayers)}</td>
        </>
    );
}

/**
 * The x402 list's most called endpoints (task 230): the list's own 30-day figures beside the payee's transfers the
 * sponsoring service read on the chain, two sources in two column groups, never summed. Ordered by the list's calls,
 * which is the list's order, not ARP's.
 */
export function ListedTop() {
    const query = useX402ListedTop();
    const view = query.data;
    const network =
        view !== undefined && !("unread" in view)
            ? (X402_NETWORK_NAMES[view.network] ?? view.network)
            : "chain";
    const firstRead =
        view !== undefined && !("unread" in view)
            ? view.rows.find((row) => !("unread" in row.chain))?.chain
            : undefined;
    // The service's window, from a row it read; 30 until one is (ADR `0250`).
    const windowDays =
        firstRead !== undefined && !("unread" in firstRead) ? firstRead.windowDays : 30;
    return (
        <section aria-labelledby="x402-listed-head">
            <div className="flex items-center justify-between gap-2 border-b border-[color:var(--color-rule-strong)] pb-2">
                <h2 id="x402-listed-head" className="font-medium">
                    {view !== undefined && !("unread" in view)
                        ? `Most called on ${x402ListName(view.source).replace(/^The /, "the ")}`
                        : "Most called on the x402 list"}
                </h2>
                <Hint label="What these figures are" align="right">
                    Calls and payers are the list&rsquo;s own, as it counts them; payments are the
                    transfers to the endpoint&rsquo;s payee on the chain, whoever they paid for.
                </Hint>
            </div>
            {query.isPending ? (
                <div aria-live="polite" aria-busy className="mt-6 flex items-center gap-3">
                    <RingLoader size={20} label="Reading the x402 list" />
                    <span className={`font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                        reading the x402 list…
                    </span>
                </div>
            ) : query.isError || view === undefined ? (
                <p className={`mt-4 font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                    not read ·{" "}
                    <button
                        type="button"
                        onClick={() => void query.refetch()}
                        className={linkClass}
                    >
                        retry
                    </button>
                </p>
            ) : "unread" in view ? (
                <p className={`mt-4 font-mono text-[length:var(--text-body-sm)] ${steel}`}>
                    not read · {view.unread}
                </p>
            ) : view.rows.length === 0 ? (
                <p className={`mt-4 text-[length:var(--text-body-sm)] ${steel}`}>
                    No endpoint on the list names a payee on {network}.
                </p>
            ) : (
                <>
                    <div className="overflow-x-auto">
                        <table
                            aria-labelledby="x402-listed-head"
                            className="mt-2 w-full min-w-[44rem] border-collapse"
                        >
                            <thead>
                                <tr>
                                    <th scope="col" className={`${TH} text-left!`}>
                                        Endpoint
                                    </th>
                                    <th scope="col" className={`${TH} w-[8rem]`}>
                                        Listed calls
                                    </th>
                                    <th scope="col" className={`${TH} w-[8rem]`}>
                                        Listed payers
                                    </th>
                                    <th scope="col" className={`${TH} w-[9rem]`}>
                                        {`Payments · ${network}`}
                                    </th>
                                    <th scope="col" className={`${TH} w-[8rem]`}>
                                        Paying wallets
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {view.rows.map((row) => {
                                    const {host, path} = x402EndpointParts(row.canonical);
                                    return (
                                        <tr
                                            key={row.canonical}
                                            className="hover:bg-[color:var(--color-raised)]"
                                        >
                                            <td
                                                className={`${TD} text-left! [overflow-wrap:anywhere]`}
                                            >
                                                <Link
                                                    to={x402EndpointPath(row.canonical)}
                                                    className="block"
                                                >
                                                    <span className="text-[13px]">{path}</span>
                                                    {host === path ? null : (
                                                        <span
                                                            className={`ml-3 text-[12px] ${steel}`}
                                                        >
                                                            {host}
                                                        </span>
                                                    )}
                                                </Link>
                                            </td>
                                            <td className={TD}>{figure(row.calls30d)}</td>
                                            <td className={TD}>{figure(row.payers30d)}</td>
                                            <ChainCells chain={row.chain} />
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                    <p className={`mt-3 ${LABEL}`}>
                        {windowDays} days · list read {formatDay(view.readAt.slice(0, 10))}
                    </p>
                </>
            )}
        </section>
    );
}
