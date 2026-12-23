import {Hint} from "../brand/Hint";
import {ClsRow, Panel} from "./AtomPageParts";

import {hasAuditsSource, useSkillAudits} from "../../hooks/use-skill-audits";
import {formatDay} from "../../lib/atom-page";
import {linkClass} from "../../lib/control-class";
import {auditRows, auditsPageOf, type SkillAuditsAnswer} from "../../services/skill-audits";

const steel = "text-[color:var(--color-steel)]";

/**
 * skills.sh's security audits of a skill, in the skill page's facts column (task 193, ADR `0231`): each partner's
 * verdict and risk, the day it audited, linked to its analysis. What did not pass comes first. Their verdicts, never
 * ARP's and never in an order. Absent when the build has no API (`VITE_ARP_API_URL`) or the skill has no GitHub source.
 */
export function SkillAudits({repo, skill}: {repo: string | null; skill: string}) {
    const id = repo === null ? null : `${repo}/${skill}`;
    const query = useSkillAudits(id);
    if (!hasAuditsSource || id === null) return null;
    return <SkillAuditsPanel id={id} state={query.isError ? "error" : (query.data ?? "pending")} />;
}

/** The panel itself, apart from the read, so a test can hand it each state. */
export function SkillAuditsPanel({id, state}: {id: string; state: SkillAuditsAnswer | "pending" | "error"}) {
    const read = typeof state === "string" ? null : state;
    return (
        <Panel
            label="Security audits"
            aside={
                <>
                    <Hint label="What Security audits are">
                        What skills.sh&apos;s security partners said about this skill, each on the day it audited.
                        Their verdicts, not ARP&apos;s.
                    </Hint>
                    {read === null ? null : (
                        <span className={`ml-auto normal-case tracking-[0.04em] ${steel}`}>{formatDay(read.readAt.slice(0, 10))}</span>
                    )}
                </>
            }
        >
            {/* One region announced when the reading lands. */}
            <div aria-live="polite">
                {state === "pending" ? (
                    <span className={`font-mono text-[13px] ${steel}`}>…</span>
                ) : state === "error" ? (
                    <span className={`font-mono text-[13px] ${steel}`}>not read</span>
                ) : auditRows(state).length === 0 ? (
                    <span className={`font-mono text-[13px] ${steel}`}>none published yet</span>
                ) : (
                    <dl className="m-0">
                        {auditRows(state).map((audit) => (
                            <ClsRow key={audit.slug} term={audit.provider}>
                                <a href={audit.url} target="_blank" rel="noreferrer" className={linkClass}>
                                    {`${audit.status}${audit.riskLevel === null ? "" : ` · ${audit.riskLevel}`} ↗`}
                                </a>
                                <span className={steel}>{` ${formatDay(audit.auditedAt.slice(0, 10))}`}</span>
                            </ClsRow>
                        ))}
                    </dl>
                )}
            </div>
            <p className={`mt-2 font-mono text-[length:var(--text-label)] ${steel}`}>
                <a href={auditsPageOf(id)} target="_blank" rel="noreferrer" className={linkClass}>
                    skills.sh ↗
                </a>
            </p>
        </Panel>
    );
}
