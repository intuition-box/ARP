import {useState} from "react";
import {useNavigate} from "react-router-dom";

import {controlClass} from "../../lib/control-class";
import {pulsePath, SKILL_LINK_MAX, skillLinkOf, skillLinkProblem} from "../../services/skill-link";

/** Paste a skill, read it on its own page: the page's URL is the link to share (task 185). */
export function SkillLinkForm({autoFocus = false}: {autoFocus?: boolean}) {
    const navigate = useNavigate();
    const [draft, setDraft] = useState("");
    const [problem, setProblem] = useState<string | null>(null);
    return (
        <form
            className="flex max-w-[44rem] flex-col gap-2"
            onSubmit={(event) => {
                event.preventDefault();
                const link = skillLinkOf(draft);
                if (link.kind === "github") {
                    setProblem(null);
                    navigate(pulsePath(link));
                } else setProblem(skillLinkProblem(link));
            }}
        >
            <label
                htmlFor="skill-link"
                className="font-mono text-[length:var(--text-label)] uppercase tracking-[0.1em] text-[color:var(--color-steel)]"
            >
                Skill
            </label>
            <div className="flex flex-wrap gap-2">
                <input
                    id="skill-link"
                    type="text"
                    value={draft}
                    maxLength={SKILL_LINK_MAX}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="https://github.com/owner/repo/tree/main/skills/name"
                    spellCheck={false}
                    autoComplete="off"
                    autoFocus={autoFocus}
                    aria-invalid={problem !== null}
                    aria-describedby={problem === null ? undefined : "skill-link-problem"}
                    className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[color:var(--color-rule-strong)] bg-[color:var(--color-bg)] px-3 font-mono text-[length:var(--text-body-sm)]"
                />
                <button type="submit" disabled={draft.trim().length === 0} className={`h-9 ${controlClass}`}>
                    Read
                </button>
            </div>
            {problem === null ? null : (
                <p id="skill-link-problem" role="alert" className="font-mono text-[length:var(--text-body-sm)] text-[color:var(--color-steel)]">
                    {problem}
                </p>
            )}
        </form>
    );
}
