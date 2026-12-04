import {useState} from "react";
import {Link, useLocation, useNavigate, useParams} from "react-router-dom";

import {Hint} from "../components/brand/Hint";
import {PageLoading} from "../components/brand/PageLoading";
import {useNavTrail} from "../components/brand/nav-trail";
import {useLineCheck} from "../hooks/use-line-check";
import {formatDay} from "../lib/atom-page";
import {useChainChoice} from "../lib/chain-choice";
import {controlClass, linkClass} from "../lib/control-class";
import {
    lineCheckPath,
    lineCheckSubjectOf,
    verdictOf,
    type CheckedAgent,
    type CheckedLine,
    type LineCheck,
    type LineCheckSubject,
} from "../services/line-check";

/**
 * `/check`, `/check/:chainId/:tokenId`, `/check/wallet/:address` — Check a line (task 146).
 *
 * One question: has this agent written at least one line? The answer is a yes or a no on a page whose URL
 * carries the agent, so a person, or a quest operator, can link to it or screenshot it. Each line links to its
 * row on the agent page and to the skill's page. ARP's own test identities never pass.
 */
export function LineCheckPage() {
    // Keyed on the path, so Back and Forward reset the field to the subject the verdict is about.
    const {pathname} = useLocation();
    return <LineCheckBody key={pathname} />;
}

function LineCheckBody() {
    const params = useParams();
    const subject = subjectOfParams(params);
    const navigate = useNavigate();
    const [draft, setDraft] = useState(params.chainId === undefined ? (params.address ?? "") : `${params.chainId}:${params.tokenId ?? ""}`);
    const [invalid, setInvalid] = useState(false);
    useNavTrail([{label: "Check a line"}]);

    function submit() {
        const next = lineCheckSubjectOf(draft);
        setInvalid(next === null);
        if (next !== null) navigate(lineCheckPath(next));
    }

    return (
        <section className="max-w-[72rem]">
            <header className="pt-14 pb-8">
                <h1 className="type-display">Check a line</h1>
            </header>

            <form
                className="flex max-w-[36rem] flex-col gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <label
                    htmlFor="line-check-subject"
                    className="font-mono text-[length:var(--text-label)] uppercase tracking-[0.1em] text-[color:var(--color-steel)]"
                >
                    Agent or wallet
                </label>
                <div className="flex flex-wrap gap-2">
                    <input
                        id="line-check-subject"
                        type="text"
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        placeholder="13579:47 or 0x…"
                        spellCheck={false}
                        autoComplete="off"
                        aria-invalid={invalid}
                        aria-describedby={invalid ? "line-check-invalid" : undefined}
                        className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[color:var(--color-rule-strong)] bg-[color:var(--color-bg)] px-3 font-mono text-[length:var(--text-body-sm)]"
                    />
                    <button type="submit" disabled={draft.trim().length === 0} className={`h-9 ${controlClass}`}>
                        Check
                    </button>
                </div>
                {invalid ? (
                    <p
                        id="line-check-invalid"
                        role="alert"
                        className="font-mono text-[length:var(--text-body-sm)] text-[color:var(--color-steel)]"
                    >
                        Not an agent or a wallet: write chain:token, like 13579:47, or an address.
                    </p>
                ) : null}
            </form>

            {subject === null ? (
                params.chainId !== undefined || params.address !== undefined ? (
                    <p className="mt-10 font-mono text-[length:var(--text-body-sm)] text-[color:var(--color-steel)]">
                        This address names no agent and no wallet.
                    </p>
                ) : null
            ) : (
                <Result subject={subject} />
            )}
        </section>
    );
}

function subjectOfParams(params: Readonly<Partial<Record<string, string>>>): LineCheckSubject | null {
    if (params.chainId !== undefined && params.tokenId !== undefined) {
        const subject = lineCheckSubjectOf(`${params.chainId}:${params.tokenId}`);
        return subject?.kind === "agent" ? subject : null;
    }
    if (params.address !== undefined) {
        const subject = lineCheckSubjectOf(params.address);
        return subject?.kind === "wallet" ? subject : null;
    }
    return null;
}

const subjectName = (subject: LineCheckSubject) =>
    subject.kind === "agent" ? `Agent ${subject.chainId}:${subject.tokenId}` : subject.address.toLowerCase();

function Result({subject}: {subject: LineCheckSubject}) {
    const query = useLineCheck(subject);
    const chain = useChainChoice();
    if (query.isPending) {
        return (
            <div className="mt-12">
                <PageLoading label="Reading its lines">reading the lines of {subjectName(subject)}…</PageLoading>
            </div>
        );
    }
    if (query.error !== null) {
        return (
            <div className="mt-12">
                <p className="text-[color:var(--color-steel)]">The graph did not answer, so this is not a no.</p>
                <button type="button" onClick={() => void query.refetch()} className={`mt-4 h-9 ${controlClass}`}>
                    Try again
                </button>
            </div>
        );
    }
    const check = query.data;
    return (
        <div className="mt-12">
            <Verdict subject={subject} check={check} chainLabel={`${chain.label} ${chain.chainId}`} checkedAt={query.dataUpdatedAt} />
            {check.kind === "read" ? <Agents subject={subject} check={check} /> : null}
            {verdictOf(check) === "no" && check.kind !== "ambiguous" ? <NoLineYet /> : null}
        </div>
    );
}

function lineCount(check: LineCheck): number {
    if (check.kind !== "read") return 0;
    return check.agents.reduce(
        (sum, agent) => sum + (agent.isTest ? 0 : agent.lines.filter((line) => line.hasOutcome).length),
        0,
    );
}

/** The answer, with what was checked, where and when: the part a quest operator screenshots. */
function Verdict({
    subject,
    check,
    chainLabel,
    checkedAt,
}: {
    subject: LineCheckSubject;
    check: LineCheck;
    chainLabel: string;
    checkedAt: number;
}) {
    const verdict = verdictOf(check);
    const count = lineCount(check);
    // A wallet on ARP's list is ARP's; any other wallet found behind test agents only is not, its agents are.
    const ownWallet = subject.kind === "wallet" && check.kind === "test";
    const word = verdict === "yes" ? "Yes" : verdict === "no" ? "No" : ownWallet ? "ARP test wallet" : "ARP test agent";
    const sentence =
        verdict === "test"
            ? subject.kind === "agent"
                ? "is one of ARP's test agents, so its lines do not count"
                : ownWallet
                  ? "is one of ARP's wallets, so its lines do not count"
                  : "stands behind ARP's test agents only, so its lines do not count"
            : check.kind === "no-atom"
              ? "has no identity on this graph, so no line names it"
              : check.kind === "ambiguous"
                ? "is claimed by several identities on this graph, so no line is read as its"
                : verdict === "yes"
                  ? `has written ${count} ${count === 1 ? "line" : "lines"}`
                  : "has written no line";
    return (
        <div
            role="status"
            aria-label="Verdict"
            className="border-y border-[color:var(--color-rule-strong)] py-6"
        >
            <p className="flex items-center gap-3">
                <span
                    className={`type-title ${verdict === "yes" ? "text-[color:var(--color-fg)]" : "text-[color:var(--color-silver)]"}`}
                >
                    {word}
                </span>
                {verdict === "yes" ? (
                    <Hint label="What counts as a line">
                        A use with an outcome, written for an agent that is not one of ARP&rsquo;s tests: the agent&rsquo;s
                        word, which proves no use.
                    </Hint>
                ) : null}
            </p>
            <p className="mt-3">
                <span className="font-mono break-all">{subjectName(subject)}</span> {sentence}.
            </p>
            <p className="mt-3 flex flex-wrap items-center gap-x-2 font-mono text-[length:var(--text-body-sm)] text-[color:var(--color-steel)] tabular-nums">
                <span>
                    {chainLabel} · checked {new Date(checkedAt).toISOString().slice(0, 16).replace("T", " ")} UTC
                </span>
                {check.kind === "read" && check.truncated ? (
                    <>
                        <span>· at least</span>
                        <Hint label="Why at least">The read stopped at its limit, so there may be more lines than listed.</Hint>
                    </>
                ) : null}
            </p>
            {verdict === "test" ? (
                <p className="mt-3">
                    <Link to="/test-identities" className={linkClass}>
                        The list, and why
                    </Link>
                </p>
            ) : null}
        </div>
    );
}

/** What would make a line appear (`ui.md`: an empty state says how to fill it). */
function NoLineYet() {
    return (
        <div className="mt-10">
            <h2 className="font-medium">No line yet</h2>
            <ol className="mt-3 list-decimal pl-5 text-[color:var(--color-silver)]">
                <li>Install ARP&rsquo;s plugin in the agent&rsquo;s runtime.</li>
                <li>Use a skill.</li>
                <li>Answer yes when it asks whether to share the result.</li>
            </ol>
            <p className="mt-4">
                <Link to="/docs/install" className={linkClass}>
                    Install ARP →
                </Link>
            </p>
        </div>
    );
}

function Agents({subject, check}: {subject: LineCheckSubject; check: Extract<LineCheck, {kind: "read"}>}) {
    const shown = check.agents.filter((agent) => agent.isTest || agent.lines.length > 0);
    if (shown.length === 0) return null;
    return (
        <div className="mt-10 flex flex-col gap-12">
            {shown.map((agent) => (
                <AgentLines key={agent.atomId} agent={agent} titled={subject.kind === "wallet"} />
            ))}
        </div>
    );
}

function AgentLines({agent, titled}: {agent: CheckedAgent; titled: boolean}) {
    return (
        <section>
            {titled ? (
                <h2 className="flex flex-wrap items-baseline gap-x-3 border-b border-[color:var(--color-rule-strong)] pb-2 font-medium">
                    {agent.ref === null ? (
                        <Link to={`/atom/${agent.atomId}`} className={`font-mono ${linkClass}`}>
                            {agent.name}
                        </Link>
                    ) : (
                        <Link to={`/agent/${agent.ref.chainId}/${agent.ref.tokenId}`} className={linkClass}>
                            {agent.name}
                        </Link>
                    )}
                    {agent.isTest ? (
                        <span className="font-mono text-[length:var(--text-label)] uppercase tracking-[0.1em] text-[color:var(--color-steel)]">
                            ARP test agent
                        </span>
                    ) : null}
                </h2>
            ) : null}
            {agent.lines.length === 0 ? null : (
                <ul aria-label={`Lines of ${agent.name}`}>
                    {agent.lines.map((line) => (
                        <LineRow key={line.tripleId} line={line} />
                    ))}
                </ul>
            )}
        </section>
    );
}

/** One line: the skill, then what was written on the use, its day, and where to read it. */
function LineRow({line}: {line: CheckedLine}) {
    return (
        <li className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-b border-[color:var(--color-rule)] py-3">
            <span className={`min-w-0 max-w-full truncate ${line.skillIsId ? "font-mono" : ""}`}>{line.skill}</span>
            <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 font-mono text-[length:var(--text-body-sm)]">
                {line.hasOutcome ? (
                    <span>{line.text}</span>
                ) : (
                    <span className="text-[color:var(--color-steel)]">no outcome, not counted</span>
                )}
                <span className="whitespace-nowrap tabular-nums text-[color:var(--color-silver)]">
                    {line.declaredAt === null ? "—" : formatDay(line.declaredAt.slice(0, 10))}
                </span>
                {line.href === null ? null : (
                    <Link to={line.href} className={linkClass} aria-label={`The line on ${line.skill}, on the agent page`}>
                        line
                    </Link>
                )}
                <Link to={`/atom/${line.skillAtomId}`} className={linkClass} aria-label={`${line.skill}, its page`}>
                    skill
                </Link>
            </span>
        </li>
    );
}
