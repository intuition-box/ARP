/** Dated readings of somebody else's figures, shaped into the files the MCP server and the site bundle (moved from
 *  `scripts/build/build-repo-facts.ts`, `build-pulse-readings.ts` and `build-outside-signals.ts` by task 226, ADR
 *  `0249`). Pure: each function takes what its script read and returns the document. No file, no network. */
import {
    failureIssueQuery,
    RECENT_ISSUES,
    TRUST_INDEX_CREDIT,
    TRUST_INDEX_DATASET,
    TRUST_INDEX_LICENCE,
    type IssueRef,
    type OutsideSignals,
    type RepoSignals,
    type SkillIssues,
    type TrustEntry,
    type TrustHost,
} from "./outside-signals.js";
import type {SkillPulse} from "./pulse.js";

/** What `apps/web/src/data/repo-facts.json` holds per repository. */
export type RepoFact = {stars: number; days: number | null; archived: boolean; gone: boolean; description: string | null};

/** `apps/web/src/data/repo-facts.json`: a repository-liveness reading, keyed by the repository atom's label. */
export function repoFactsFile(liveness: {rows: readonly (RepoFact & {slug: string})[]}, measuredOn: string) {
    const facts: Record<string, RepoFact> = {};
    for (const row of liveness.rows) {
        facts[`github.com/${row.slug}`] = {
            stars: row.stars,
            days: row.days,
            archived: row.archived,
            gone: row.gone,
            description: row.description,
        };
    }
    return {
        _note:
            "Signals about a repository, built by scripts/build/build-repo-facts.ts from a committed " +
            "measurement — do not edit by hand. Keyed by the repository atom's label.",
        _measuredOn: measuredOn,
        _source: "api.github.com/repos",
        _limits:
            "A dated copy, not a live read: the GitHub API answers CORS but at 60 requests an hour per " +
            "visitor's IP, and a token must never ship to a browser. `stars` measure interest in " +
            "reading a repository, are free to give and never fall; `days` and `archived` are the two " +
            "that decay or are the owner's own word, and they are the only two ARP puts on chain.",
        facts,
    };
}

/** A row of a pulse-readings measurement (`scripts/measure/pulse-readings.ts`). */
export type PulseReadingRow = {label: string} & SkillPulse;

/**
 * `data/catalogue/pulse-readings.json`: what `arp_pulse`'s reader returned per skill, keyed by the label in lower
 * case. Only `read` rows; the search's own fields are left out, and so is `requires.description`, which no answer prints.
 */
export function pulseReadingsFile(measured: {measuredAt: string; rows: readonly PulseReadingRow[]}, source: string) {
    const skills: Record<string, unknown> = {};
    for (const row of measured.rows) {
        if (row.status !== "read") continue;
        const {label, source: _source, skill: _skill, installs: _installs, installsText: _text, url: _url, status: _status, listingReadAt: _at, ...kept} = row;
        skills[label.toLowerCase()] = {...kept, requires: {...kept.requires, description: null}};
    }
    return {
        _note:
            "What arp_pulse's reader returned for each catalogued skill, read at HEAD on one date (task 113). " +
            `Built by scripts/build/build-pulse-readings.ts from ${source}; do not edit by hand. Keyed by the skill atom's label, lower case.`,
        measuredAt: measured.measuredAt,
        by: "scripts/measure/pulse-readings.ts",
        skills,
    };
}

/** A repo-liveness reading, as `outsideSignalsFile` reads it. */
export type LivenessReading = {measuredAt: string; rows: readonly {slug: string; archived: boolean; gone: boolean}[]};
/** A repo-failure-issues reading. */
export type FailureIssuesReading = {
    measuredAt: string;
    rows: readonly (
        | {repo: string; status: "read"; total: number; open: number; read: IssueRef[]; skillsNamed: Record<string, number[]>}
        | {repo: string; status: "unread"}
    )[];
};
/** An x402 Trust Index reading. */
export type TrustIndexReading = {
    measuredAt: string;
    revision: string;
    scan: string | null;
    licence: string;
    asked: {hosts: string[]};
    urls: Record<string, TrustEntry>;
    hosts: Record<string, TrustHost>;
};

/**
 * `data/catalogue/outside-signals.json`: three readings, each with its own date, never merged into one figure (ADR
 * `0170`). Throws when the Trust Index reading was taken under another licence than the one ARP credits.
 */
export function outsideSignalsFile(input: {
    liveness: LivenessReading;
    issues: FailureIssuesReading;
    trust: TrustIndexReading;
    paths: {liveness: string; issues: string; trust: string};
}): OutsideSignals {
    const {liveness, issues, trust, paths} = input;
    if (trust.licence !== TRUST_INDEX_LICENCE) throw new Error(`${paths.trust} was read under ${trust.licence}`);

    const repos: Record<string, RepoSignals> = {};
    const at = (slug: string) => (repos[`github.com/${slug.toLowerCase()}`] ??= {status: null, issues: null});
    for (const row of liveness.rows) at(row.slug).status = row.gone ? "gone" : row.archived ? "archived" : "active";

    const skills: Record<string, SkillIssues> = {};
    for (const row of issues.rows) {
        if (row.status !== "read") continue;
        at(row.repo).issues = {total: row.total, open: row.open, recent: row.read.slice(0, RECENT_ISSUES)};
        const byNumber = new Map(row.read.map((issue) => [issue.number, issue]));
        if (Object.keys(row.skillsNamed).length > 0) at(row.repo).perSkill = true;
        for (const [label, numbers] of Object.entries(row.skillsNamed)) {
            // Absent means named by none, under a `perSkill` repository: 466 entries of zero were most of the file.
            if (numbers.length === 0) continue;
            skills[label] = {
                named: numbers.length,
                recent: numbers.slice(0, RECENT_ISSUES).flatMap((number) => {
                    const issue = byNumber.get(number);
                    return issue === undefined ? [] : [issue];
                }),
            };
        }
    }

    const day = (iso: string) => iso.slice(0, 10);
    return {
        _note:
            "Somebody else's public figures, each with its source and the day it was read (task 101, ADR 0170). Never on " +
            "chain, never ARP's figure, never an input to a score or an order. Built by scripts/build/build-outside-signals.ts " +
            `from ${paths.liveness}, ${paths.issues} and ${paths.trust}; do not edit by hand. The x402 part is from the ` +
            `${TRUST_INDEX_CREDIT}, ${TRUST_INDEX_LICENCE}.`,
        sources: {
            github: {read: day(liveness.measuredAt), issuesRead: day(issues.measuredAt), query: failureIssueQuery("<owner/name>")},
            trustIndex: {
                read: day(trust.measuredAt),
                scan: trust.scan,
                revision: trust.revision,
                credit: TRUST_INDEX_CREDIT,
                licence: TRUST_INDEX_LICENCE,
                dataset: TRUST_INDEX_DATASET,
            },
        },
        repos,
        skills,
        x402: {urls: trust.urls, hostsAsked: trust.asked.hosts, hosts: trust.hosts},
    };
}
