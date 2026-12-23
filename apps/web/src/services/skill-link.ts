/**
 * What a person pastes to have a skill read on `/pulse` (task 185): a GitHub URL, a skills.sh page, an
 * `npx skills add` command, or `owner/repo/skill`. Only GitHub is read; anything else is named and left unread.
 *
 * The input is hostile text: it is parsed, never fetched as given. What comes out is a repository and a skill name
 * that match `[\w.-]+`, which `readPulse` turns into requests to `api.github.com` and `raw.githubusercontent.com`
 * only, or a host name to say was not read.
 */
import {skillInstallOf} from "@arp-protocol/core";

export type SkillLink =
    | {kind: "github"; repo: string; skill: string}
    /** A repository with no skill named in what was pasted. */
    | {kind: "repository"; repo: string}
    /** A source that is not GitHub: its host, or the source as the command names it. */
    | {kind: "elsewhere"; where: string}
    | {kind: "unrecognised"};

/** Beyond this, the paste is not a link. */
export const SKILL_LINK_MAX = 2048;

const PART = /^(?!\.{1,2}$)[\w.-]{1,100}$/;

function github(owner: string | undefined, repo: string | undefined, skill: string | undefined): SkillLink {
    if (owner === undefined || repo === undefined || !PART.test(owner) || !PART.test(repo.replace(/\.git$/, ""))) return {kind: "unrecognised"};
    const name = `${owner}/${repo.replace(/\.git$/, "")}`;
    if (skill === undefined || skill === "") return {kind: "repository", repo: name};
    return PART.test(skill) ? {kind: "github", repo: name, skill} : {kind: "unrecognised"};
}

function fromGithubPath(segments: readonly string[], skillParam: string | null): SkillLink {
    const [owner, repo, mode, , ...path] = segments;
    if (skillParam !== null) return github(owner, repo, skillParam);
    if (mode !== "tree" && mode !== "blob") return github(owner, repo, undefined);
    const inside = path.at(-1)?.toLowerCase() === "skill.md" ? path.slice(0, -1) : path;
    return github(owner, repo, inside.at(-1));
}

/** The skill a paste names, or why it names none that can be read here. */
export function skillLinkOf(input: string): SkillLink {
    const text = input.trim();
    if (text === "" || text.length > SKILL_LINK_MAX) return {kind: "unrecognised"};

    if (/^(?:npx|pnpx|bunx|pnpm|yarn|npm|skills)\s/.test(text)) {
        const install = skillInstallOf(text);
        if (install === null) return {kind: "unrecognised"};
        if (install.kind === "elsewhere") {
            const host = /^[a-z]+:\/\/([^/?#]+)/i.exec(install.source)?.[1];
            return {kind: "elsewhere", where: host ?? install.source};
        }
        const [owner, repo] = install.repo.split("/");
        return install.skills !== "all" && install.skills.length === 1 ? github(owner, repo, install.skills[0]) : github(owner, repo, undefined);
    }

    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : /^[\w-]+(\.[\w-]+)+\//.test(text) ? `https://${text}` : null;
    if (withScheme !== null) {
        let url: URL;
        try {
            url = new URL(withScheme);
        } catch {
            return {kind: "unrecognised"};
        }
        const host = url.hostname.toLowerCase();
        const segments = url.pathname.split("/").filter((segment) => segment !== "").map((segment) => {
            try {
                return decodeURIComponent(segment);
            } catch {
                return "\u0000";
            }
        });
        if (host === "github.com" || host === "www.github.com") return fromGithubPath(segments, url.searchParams.get("skill"));
        if (host === "skills.sh" || host === "www.skills.sh") return github(segments[0], segments[1], segments[2]);
        return {kind: "elsewhere", where: host};
    }

    const at = /^([\w.-]+)\/([\w.-]+)@([\w.-]+)$/.exec(text);
    if (at !== null) return github(at[1], at[2], at[3]);
    const parts = text.split("/");
    if (parts.length === 2 || parts.length === 3) return github(parts[0], parts[1], parts[2]);
    return {kind: "unrecognised"};
}

/** The page that reads it. */
export function pulsePath(link: Extract<SkillLink, {kind: "github"}>): string {
    return `/pulse/${link.repo}/${encodeURIComponent(link.skill)}`;
}

/** What the field says for a paste it cannot read. A source that is not GitHub is named, never fetched. */
export function skillLinkProblem(link: Exclude<SkillLink, {kind: "github"}>): string {
    switch (link.kind) {
        case "repository":
            return `${link.repo} is a repository: add the skill, as owner/repo/skill or a link with ?skill=.`;
        case "elsewhere":
            return `Not read: ARP reads skills from GitHub only, and this one is served from ${link.where}. Nothing about it is shown here, and nothing shown here vouches for it.`;
        case "unrecognised":
            return "Not a skill link: paste a github.com link to the skill, a skills.sh page, an npx skills add command, or owner/repo/skill.";
    }
}
