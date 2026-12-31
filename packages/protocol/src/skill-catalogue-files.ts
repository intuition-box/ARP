/** The skill catalogue's committed files, built from a committed measurement or record (moved from
 *  `scripts/build/build-skill-*.ts` and `scripts/seed/record-skills-catalogue.ts` by task 225, ADR `0249`).
 *
 *  Pure: each function takes what its script read and returns the document it writes. No file, no network, no chain
 *  named: where a note quotes a chain or a source file, the caller passes it in. Each script keeps its own JSON
 *  formatting, so the bytes on disk are its business.
 *
 *  A skill's key is its atom's label, the normalised URL without its scheme. Four of the files encode the skill's
 *  name in it and two do not, as they always have: a name with no reserved character gives the same label either way.
 */
import {normaliseCategoryLabel} from "./declare/category.js";
import {beforeInstall} from "./before-install.js";
import type {SkillContents} from "./skill-contents.js";
import {classifySkill} from "./skill-domains.js";

const labelOf = (repo: string, skill: string): string => `github.com/${repo}?skill=${encodeURIComponent(skill)}`;
const rawLabelOf = (repo: string, skill: string): string => `github.com/${repo}?skill=${skill}`;

/** A row of `data/catalogue/skills-<chainId>.json`. */
export type SkillRecordRow = {
    repo: string;
    skill: string;
    url: string;
    atom: string | null;
    domain: string | null;
    tagTriple: string | null;
    untagged: boolean;
};

/** `apps/web/src/data/skill-catalogue.json`: each skill's atom id and the domain ARP tagged it with. */
export function skillCatalogueFile(
    record: {recordedAt: string; skills: readonly Pick<SkillRecordRow, "repo" | "skill" | "atom" | "domain">[]},
    source: string,
) {
    const skills: Record<string, {atom: string | null; domain: string | null}> = {};
    for (const row of record.skills) skills[rawLabelOf(row.repo, row.skill)] = {atom: row.atom, domain: row.domain};
    return {
        _note:
            "Each skill's atom id and ARP's domain tag, built by scripts/build/build-skill-catalogue.ts from " +
            `${source} — do not edit by hand. Keyed by the skill atom's label. ` +
            "Audited against the chain by scripts/verify/audit-skill-tags.ts.",
        _recordedAt: record.recordedAt,
        skills,
    };
}

/** `data/catalogue/skill-gone.json`: every catalogued skill the content server refused. */
export function skillGoneFile(measured: {measuredAt: string; rows: readonly {repo: string; skill: string; status: number; reason?: string}[]}) {
    const gone: Record<string, {status: number; reason: string}> = {};
    for (const row of measured.rows) {
        // A server that did not answer says nothing about the skill: kept, not hidden.
        if (row.status === 200 || row.status === 0) continue;
        gone[labelOf(row.repo, row.skill)] = {status: row.status, reason: row.reason ?? ""};
    }
    return {
        _note:
            "Catalogued skills ARP's content server refused: 404 gone at HEAD, 409 found at several paths with " +
            "different content. Built by scripts/build/build-skill-gone.ts from a committed measurement; do " +
            "not edit by hand. Keyed by the atom's label. arp_find_tools does not offer these.",
        _measuredOn: measured.measuredAt.slice(0, 10),
        gone,
    };
}

/** A skill-layouts measurement: where each SKILL.md was found. */
export type SkillLayouts = {
    measuredAt: string;
    located: readonly {repo: string; skill: string; path: string}[];
    ambiguous: readonly {repo: string; skill: string; paths: readonly string[]; sameContent: boolean}[];
};

/**
 * `apps/web/src/data/skill-paths.json`: where each skill's SKILL.md sits in its repository. A skill with one file,
 * or with several byte-identical files (the first is taken), gets an entry; one whose files differ does not.
 */
export function skillPathsFile(layouts: SkillLayouts) {
    const paths: Record<string, string> = {};
    for (const row of layouts.located) paths[rawLabelOf(row.repo, row.skill)] = row.path;
    let identical = 0;
    for (const row of layouts.ambiguous) {
        const first = row.paths[0];
        if (!row.sameContent || first === undefined) continue;
        paths[rawLabelOf(row.repo, row.skill)] = first;
        identical += 1;
    }
    return {
        identical,
        file: {
            _note:
                "Where each skill's SKILL.md sits in its repository, built by scripts/build/build-skill-paths.ts " +
                "from a committed measurement — do not edit by hand. Keyed by the skill atom's label.",
            _measuredAt: layouts.measuredAt,
            _source: "api.github.com/repos/{repo}/git/trees/HEAD?recursive=1",
            paths,
        },
    };
}

/** A row of a skill-contents measurement (`scripts/measure/skill-contents.ts`). */
export type SkillContentsRow = {label: string; status: "read" | "unread"; commit?: string; directory?: string; contents?: SkillContents};

const QUOTE = 120;
const cutQuote = (text: string): string => (text.length > QUOTE ? `${text.slice(0, QUOTE - 1)}…` : text);

/** `apps/web/src/data/skill-contents.json`: what each read skill's files contain, each quoted line cut to 120. */
export function skillContentsFile(measured: {measuredAt: string; rows: readonly SkillContentsRow[]}, source: string) {
    const skills: Record<string, unknown> = {};
    for (const row of measured.rows) {
        if (row.status !== "read" || row.contents === undefined || row.commit === undefined) continue;
        const c = row.contents;
        skills[row.label] = {
            commit: row.commit,
            directory: row.directory ?? "",
            programs: c.programs,
            packages: c.packages,
            settings: c.settings,
            keys: c.keys,
            scripts: c.scripts,
            fetchAndRun: c.fetchAndRun.map((m) => ({...m, text: cutQuote(m.text)})),
            domains: c.domains,
            hidden: c.hidden.map((m) => ({...m, text: cutQuote(m.text)})),
            // Only the text files skipped: a font or an image is nobody's question (task 112).
            skipped: beforeInstall({...c, skipped: c.read.skipped}).notRead,
            cut: c.cut,
        };
    }
    return {
        _note:
            "What each skill's files contain: facts from the files, never a verdict (task 96, ADR 0165). " +
            `Built by scripts/build/build-skill-contents.ts from ${source}; do not edit by hand. Keyed by the skill atom's label.`,
        measuredAt: measured.measuredAt,
        skills,
    };
}

/** A node of the pinned OASF skill taxonomy. */
export type OasfNode = {id: number; name: string; caption: string; parent: string | null};
/** A row of the OASF tag proposal. */
export type OasfTagRow = {skill: string; oasfId: number; arpNode: string | null; reviewed?: string};

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * `data/catalogue/skill-nodes-<chainId>.json`, the hook's local copy of the tree: every node a reviewed row reaches
 * with its OASF ancestors, and each skill name filed at exactly one node. Throws on a row whose OASF id is not pinned.
 */
export function skillNodesFile(oasf: readonly OasfNode[], rows: readonly OasfTagRow[], chain: {id: number; name: string}) {
    const byId = new Map(oasf.map((n) => [n.id, n]));
    const byName = new Map(oasf.map((n) => [n.name, n]));
    const nodes = new Set<string>(["design"]);
    const names = new Map<string, Set<string>>();
    for (const row of rows.filter((r) => r.reviewed !== "skip")) {
        let node = byId.get(row.oasfId);
        if (node === undefined) throw new Error(`${row.skill}: OASF id ${row.oasfId} is not in the pin`);
        const label = row.arpNode === "design" ? "design" : normaliseCategoryLabel(node.caption);
        names.set(row.skill, new Set([...(names.get(row.skill) ?? []), label]));
        while (node !== undefined) {
            nodes.add(normaliseCategoryLabel(node.caption));
            node = node.parent === null ? undefined : byName.get(node.parent);
        }
    }
    const skills = Object.fromEntries(
        [...names]
            .filter(([, labels]) => labels.size === 1)
            .sort(([a], [b]) => byCodeUnit(a, b))
            .map(([name, labels]) => [name, [...labels][0]]),
    );
    return {
        _note: `For the hook's failure record, which reads no network (task 84): the nodes of ARP's ${chain.name} tree as written by task 79 (data/catalogue/oasf-tree-${chain.id}.json), and the node each skill name is filed at, when the name is filed at one node only. Built by scripts/build/build-skill-nodes.ts from data/catalogue/oasf-skill-tags-proposal-${chain.id}.json, rows not reviewed out.`,
        chainId: chain.id,
        oasfVersion: "1.1.0",
        nodes: [...nodes].sort(byCodeUnit),
        skills,
    };
}

/**
 * Where a description is cut. Measured over the 662 of 2026-10-29: median 448 characters, p90 807, longest 1,068.
 * 200 is a judgement, about two lines at the width a list row has; the full text is on the detail page.
 */
const CUT_AT = 200;

/** Cut on a word, with an ellipsis, so a row never ends mid-word. */
function shorten(text: string): string {
    if (text.length <= CUT_AT) return text;
    const head = text.slice(0, CUT_AT);
    const space = head.lastIndexOf(" ");
    return `${(space > CUT_AT - 40 ? head.slice(0, space) : head).trimEnd()}…`;
}

/** One of ARP's own skills, which skills.sh does not list: its repository, its name and its SKILL.md's text. */
export type FirstPartySkill = {repo: string; skill: string; file: string; text: string};

/**
 * `data/catalogue/skill-facts.json`: a description and an install count per skill, what a skill atom cannot carry.
 * skills.sh's rows first; a skill listed after it was read takes its own file's description, with no count; ARP's
 * own skills take their SKILL.md's `description:` line. Throws on an own SKILL.md with no such line.
 */
export function skillFactsFile(input: {
    measuredOn: string;
    installs: readonly {repo: string; skill: string; installs: number | null}[];
    domains: readonly {repo: string; skill: string; description: string}[];
    files: readonly {repo: string; skill: string; status: string; description?: string | null}[];
    firstParty: readonly FirstPartySkill[];
}) {
    const installsByKey = new Map<string, number>();
    for (const row of input.installs) if (row.installs !== null) installsByKey.set(`${row.repo}/${row.skill}`, row.installs);

    const facts: Record<string, {description: string; installs: number | null}> = {};
    for (const row of input.domains) {
        facts[labelOf(row.repo, row.skill)] = {
            description: shorten(row.description),
            installs: installsByKey.get(`${row.repo}/${row.skill}`) ?? null,
        };
    }
    for (const row of input.files) {
        const label = labelOf(row.repo, row.skill);
        if (facts[label] !== undefined || row.status !== "read" || !row.description) continue;
        facts[label] = {description: shorten(row.description), installs: null};
    }
    for (const own of input.firstParty) {
        const line = own.text.split("\n").find((text) => text.startsWith("description: "));
        if (line === undefined) throw new Error(`${own.file} has no description: line`);
        facts[labelOf(own.repo, own.skill)] = {description: shorten(line.slice("description: ".length).trim()), installs: null};
    }
    return {
        _note:
            "What a skill atom cannot carry: a description and an install count. Built by " +
            "scripts/build/build-skill-facts.ts from three committed measurements and ARP's own SKILL.md — do not edit by hand. " +
            "Keyed by the atom's label, which is its normalised URL without the scheme.",
        _measuredOn: input.measuredOn,
        _source: "skills.sh, read from the JSON-LD its own pages publish for machines; for a skill listed after that, its own SKILL.md",
        _limits:
            "A dated copy, not a live read: skills.sh sends no CORS header, so a browser cannot fetch " +
            "it, and a description is cut at 200 characters — the full text is on the detail page, " +
            "which reads the SKILL.md itself. The install count is somebody else's number and cannot " +
            "tell two identical files apart: six repositories named `superpowers` carry 86 " +
            "byte-identical SKILL.md files between them and the counter reports six separate " +
            "successes. It ranks; it never tags.",
        facts,
    };
}

/** A row of a skill-requires measurement. */
export type SkillRequiresRow = {
    repo: string;
    skill: string;
    status: "read" | "unread";
    cli?: readonly string[];
    runs?: readonly string[];
    login?: {line: number; text: string} | null;
    description?: string | null;
};

// A file can name a dozen; an agent choosing needs to see that it runs something, not the list.
const RUNS_SHOWN = 5;

/**
 * `data/catalogue/skill-requires.json`: what each read skill's SKILL.md says it needs, every label read, each whole
 * description, and the skills found at several paths with different content. `moved` copies a measured label's
 * entries to the label it moved to, when the measured one was read.
 */
export function skillRequiresFile(input: {
    measured: {measuredAt: string; rows: readonly SkillRequiresRow[]};
    ambiguous: SkillLayouts["ambiguous"];
    moved: Readonly<Record<string, string>>;
}) {
    const requires: Record<string, {cli?: string[]; runs?: string[]; mentions_login?: string}> = {};
    const read: string[] = [];
    // Whole, for matching a search: `skill-facts.json` cuts at 200 characters (ADR `0132`).
    const about: Record<string, string> = {};
    for (const row of input.measured.rows) {
        if (row.status !== "read") continue;
        const label = labelOf(row.repo, row.skill);
        read.push(label);
        if (row.description) about[label] = row.description;
        const cli = [...(row.cli ?? [])];
        const runs = (row.runs ?? []).slice(0, RUNS_SHOWN);
        const login = row.login ?? null;
        if (cli.length === 0 && runs.length === 0 && login === null) continue;
        requires[label] = {
            ...(cli.length > 0 ? {cli} : {}),
            ...(runs.length > 0 ? {runs} : {}),
            ...(login === null ? {} : {mentions_login: login.text}),
        };
    }
    for (const [from, to] of Object.entries(input.moved)) {
        if (!read.includes(from)) continue;
        read.push(to);
        const entry = requires[from];
        if (entry !== undefined) requires[to] = entry;
        const text = about[from];
        if (text !== undefined) about[to] = text;
    }
    const notFetchable = input.ambiguous.filter((row) => !row.sameContent).map((row) => labelOf(row.repo, row.skill));
    return {
        _note:
            "What a skill's own SKILL.md says it needs. Built by scripts/build/build-skill-requires.ts from " +
            "a committed measurement; do not edit by hand. Keyed by the atom's label.",
        _measuredOn: input.measured.measuredAt.slice(0, 10),
        _limits:
            "`cli` is what the author declared in the frontmatter. `mentions_login` is the first body line " +
            "matching login, sign up, API key or access token: a keyword match, so it can name a line " +
            "that says no key is needed. `runs` is what its shell instructions run beyond the common commands, " +
            "at most five: a reading of the text, which can take a stray word for a command. A skill in `read` " +
            "with no entry showed nothing. A skill not in `read` was not read. `not_fetchable` lists the skills " +
            "found at several paths with different content, which the content server refuses.",
        requires,
        read,
        about,
        not_fetchable: notFetchable,
    };
}

/**
 * The commit a skill repository is served at. `listedAt` is there when the repository was listed after the file's own
 * `listedAt`, and is the time it was pinned at (task 232, ADR `0253`).
 */
export type SkillPin = {commit: string; committedAt: string; listedAt?: string};

/** `data/catalogue/skill-pins-<chainId>.json`: the commit each catalogued repository was listed at. */
export function skillPinsFile(pins: Readonly<Record<string, SkillPin>>, catalogue: {chainId: number; recordedAt: string}) {
    return {
        _note:
            "The commit each catalogued skill repository is served at (task 61, deliverable A). Built by " +
            "scripts/build/build-skill-pins.ts; do not edit by hand. A newer upstream commit is a new version " +
            "and needs a new listing, never an edit here. A rebuild keeps every pin held and adds the repositories " +
            "missing, each at its own listing time, which a pin then carries as its listedAt (ADR 0253).",
        _query: "GET /repos/{repo}/commits?until=<listedAt>&per_page=1 — the newest commit on the default branch at the listing time",
        _limits:
            "GitHub filters `until` on the committer date, which whoever commits sets, not on when the commit " +
            "was pushed. So a pin is the commit GitHub dates at or before the listing, not a record of what " +
            "the branch held at that second.",
        chainId: catalogue.chainId,
        listedAt: catalogue.recordedAt,
        repos: pins,
    };
}

/** A `has tag` position ARP's attestor holds, as {@link readHeldTags} returns it. */
export type HeldTag = {term_id: string; term: {triple: {subject: {term_id: string; label: string}; object: {label: string}} | null} | null};

/**
 * `data/catalogue/skills-<chainId>.json`, the record of what ARP wrote on chain for the skills: one row per measured
 * skill, with the atom and the tag ARP's attestor holds a position on, and whether the keyword table abstains.
 */
export function skillsRecord(input: {
    rows: readonly {repo: string; skill: string; description: string}[];
    held: readonly HeldTag[];
    chainId: number;
    attestor: string;
    recordedAt: string;
}) {
    const onChain = new Map<string, {atom: string; domain: string; triple: string}>();
    for (const position of input.held) {
        const triple = position.term?.triple;
        if (triple === undefined || triple === null) continue;
        onChain.set(triple.subject.label, {atom: triple.subject.term_id, domain: triple.object.label, triple: position.term_id});
    }
    const skills: SkillRecordRow[] = input.rows.map((row) => {
        const label = labelOf(row.repo, row.skill);
        const got = onChain.get(label);
        return {
            repo: row.repo,
            skill: row.skill,
            url: `https://${label}`,
            atom: got?.atom ?? null,
            domain: got?.domain ?? null,
            tagTriple: got?.triple ?? null,
            // Named rather than inferred: a skill the table cannot place carries no tag on purpose.
            untagged: classifySkill(row.skill, row.description) === null,
        };
    });
    const tagged = skills.filter((row) => row.domain !== null).length;
    const untagged = skills.filter((row) => row.untagged).length;
    return {
        _note:
            "What ARP wrote on chain for the skill catalogue. A RECORD, not a source of truth: every id " +
            "here is a pure function of the URL or the word (ADR 0077, 0054), so the whole set is " +
            "re-derivable with no credential and no network. What is not re-derivable is which ones ARP " +
            "asserted, and which it later withdrew.",
        _authorisation:
            "Signed by the agent session using AGENT_PRIVATE_KEY on the user's explicit instruction on " +
            "2026-10-29 (« je veut noté les skills », « on a cas creer toute les arrete necessaire », " +
            "« oui il faut faire juste »). ADR 0037's three conditions: the key was never read into the " +
            "agent's context, the signer address was checked against AGENT_ADDRESS before signing, and " +
            "this file is the record. security.md scopes its automation prohibition to mainnet.",
        _unit:
            "One row per SKILL, not per repository (ADR 0077). The URL is the install command's two " +
            "arguments: `npx skills add <repo> --skill <name>`. `…#<name>` was rejected before anything " +
            "was written — normaliseToolUrl drops the fragment, so 55 skills would have hashed to one atom.",
        _retired:
            "203 `has tag` positions were retired on 2026-10-29, not deleted — Intuition has no deletion. " +
            "A keyword table ordered general before specific and `blockchain` matched `token` in 'cuts " +
            "token usage' and in 'design tokens'. Redeeming the position removes the claim from ARP's " +
            "index and leaves the triple on chain, unowned: ARP said it, then stopped. " +
            "scripts/verify/audit-skill-tags.ts re-derives this and returns 0 disagreements.",
        _hashes:
            "Absent for most writes, and that is a defect in the tooling rather than a choice. " +
            "send-plan-in-waves.sh wrote each wave to a mktemp file and deleted it, so the hashes of " +
            "500+ writes were gone when the wave ended. Fixed the same day — it now appends them to " +
            "<plan>.hashes.txt — but this run's are lost. The terms are re-derivable; a hash is not.",
        chainId: input.chainId,
        attestor: input.attestor,
        recordedAt: input.recordedAt,
        counts: {skills: skills.length, tagged, untagged, notTaggedButClassifiable: skills.length - tagged - untagged},
        skills,
    };
}
