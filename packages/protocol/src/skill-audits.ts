/**
 * skills.sh's security audits of one skill (task 193, ADR `0231`): what Gen Agent Trust Hub, Socket, Snyk, Runlayer
 * and ZeroLeaks said about it, each verdict theirs, dated and linked to its page on skills.sh.
 *
 * Read from `GET https://skills.sh/api/v1/skills/audit/{source}/{skill}` (skills.sh's API reference, `/docs/api`,
 * read 2026-12-23). The reference says the route needs a Vercel OIDC token; it answered without one on 2026-12-23,
 * and a refusal reads here as "not read", never as "no audit". A `404` is skills.sh's own "no partner has audited
 * this skill yet".
 *
 * What leaves the machine: the skill's `source/skill`, the id skills.sh already shows in its search and the one an
 * install of it names. Nothing else.
 *
 * Shown, never scored, never a verdict of ARP's, and nothing is blocked on it (ADR `0165`). Pure apart from the one
 * `fetch`, and dependency-free: the hook imports it by path.
 */

export const SKILLS_AUDIT_BASE = "https://skills.sh";

/** skills.sh's normalised verdict: "pass" (safe), "warn" (review recommended), "fail" (likely dangerous). */
export type AuditStatus = "pass" | "warn" | "fail";

export type SkillAudit = {
    /** The partner's name, as skills.sh writes it: `Snyk`. */
    provider: string;
    /** The partner's slug, which names its page: `snyk`. */
    slug: string;
    status: AuditStatus;
    /** `NONE`, `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, or another word a partner uses (`SAFE`); `null` when none. */
    riskLevel: string | null;
    /** The partner's one-line summary, cut to {@link SUMMARY_MAX} characters. */
    summary: string | null;
    /** ISO 8601, when that partner audited it. */
    auditedAt: string;
    /** Its page on skills.sh, where the full analysis is. */
    url: string;
};

export type SkillAuditRead =
    | {kind: "read"; audits: SkillAudit[]; readAt: string}
    /** skills.sh answered 404: no partner has audited this skill yet. */
    | {kind: "none"; readAt: string}
    | {kind: "failed"; detail: string};

export const SUMMARY_MAX = 200;

/** A partner's words reach a terminal and an agent: no control character, no line break, bounded. */
const clean = (value: unknown, max: number): string | null => {
    if (typeof value !== "string") return null;
    const text = value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
    if (text === "") return null;
    return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const STATUSES: readonly string[] = ["pass", "warn", "fail"];

/** The id's path on skills.sh: `owner/repo/skill`, each part kept to what an id holds. `null` otherwise. */
export function auditIdOf(source: string, skill: string): string | null {
    const part = /^[\w.-]+$/;
    const pieces = source.trim().replace(/^https?:\/\//, "").replace(/^github\.com\//, "").replace(/\/+$/, "").split("/");
    if (pieces.length < 1 || pieces.length > 2 || !pieces.every((piece) => part.test(piece) && piece !== "." && piece !== "..")) return null;
    if (!part.test(skill) || skill === "." || skill === "..") return null;
    return `${pieces.join("/")}/${skill}`;
}

/** The audits in a body of that route, in its order; a row that does not parse is left out. */
export function parseSkillAudits(body: unknown, id: string, base = SKILLS_AUDIT_BASE): SkillAudit[] {
    if (body === null || typeof body !== "object") return [];
    // Safe: `audits` is read as `unknown` and every field of every row is checked below.
    const rows = (body as {audits?: unknown}).audits;
    if (!Array.isArray(rows)) return [];
    const out: SkillAudit[] = [];
    for (const row of rows) {
        if (row === null || typeof row !== "object") continue;
        const entry = row as Record<string, unknown>;
        const provider = clean(entry["provider"], 60);
        const slug = typeof entry["slug"] === "string" ? entry["slug"].toLowerCase() : "";
        const status = typeof entry["status"] === "string" ? entry["status"].toLowerCase() : "";
        const auditedAt = typeof entry["auditedAt"] === "string" ? entry["auditedAt"] : "";
        if (provider === null || !SLUG.test(slug) || !STATUSES.includes(status) || Number.isNaN(Date.parse(auditedAt))) continue;
        const risk = clean(entry["riskLevel"], 20);
        out.push({
            provider,
            slug,
            status: status as AuditStatus, // one of STATUSES, checked above
            riskLevel: risk === null ? null : risk.toUpperCase(),
            summary: clean(entry["summary"], SUMMARY_MAX),
            auditedAt: new Date(Date.parse(auditedAt)).toISOString(),
            url: `${base.replace(/\/+$/, "")}/${id}/security/${slug}`,
        });
    }
    return out;
}

export type ReadAuditsOptions = {
    fetch?: typeof fetch;
    timeoutMs: number;
    signal?: AbortSignal;
    base?: string;
    now?: () => Date;
};

/** One read of a skill's audits. Never throws: a failure is a `failed` read. */
export async function readSkillAudits(source: string, skill: string, options: ReadAuditsOptions): Promise<SkillAuditRead> {
    const id = auditIdOf(source, skill);
    if (id === null) return {kind: "failed", detail: "not a skills.sh id"};
    const base = options.base ?? SKILLS_AUDIT_BASE;
    const get = options.fetch ?? fetch;
    const stop = AbortSignal.timeout(options.timeoutMs);
    const now = options.now ?? (() => new Date());
    try {
        const response = await get(`${base.replace(/\/+$/, "")}/api/v1/skills/audit/${id}`, {
            headers: {accept: "application/json"},
            signal: options.signal === undefined ? stop : AbortSignal.any([options.signal, stop]),
        });
        if (response.status === 404) return {kind: "none", readAt: now().toISOString()};
        if (!response.ok) return {kind: "failed", detail: `skills.sh answered ${response.status}`};
        return {kind: "read", audits: parseSkillAudits(await response.json(), id, base), readAt: now().toISOString()};
    } catch (error) {
        return {kind: "failed", detail: `skills.sh did not answer (${error instanceof Error ? error.name : "error"})`};
    }
}

/** The audits that did not pass: `fail` first, then `warn`, each kept in skills.sh's order. */
export function flaggedAudits(audits: readonly SkillAudit[]): SkillAudit[] {
    return [...audits.filter((audit) => audit.status === "fail"), ...audits.filter((audit) => audit.status === "warn")];
}

const day = (iso: string) => iso.slice(0, 10);

/** `Snyk: fail, CRITICAL (2026-12-22) https://skills.sh/…/security/snyk` */
export function auditLine(audit: SkillAudit): string {
    return `${audit.provider}: ${audit.status}${audit.riskLevel === null ? "" : `, ${audit.riskLevel}`} (${day(audit.auditedAt)}) ${audit.url}`;
}

/**
 * The block the hook, `arp check` and `arp_get_skill` print for one skill: every audit that did not pass, one line
 * each, and how many passed. `label` names the skill when an install covers several.
 */
export function auditsSentence(read: SkillAuditRead, label: string): string {
    if (read.kind === "failed") return `Security audits of ${label} on skills.sh: not read (${read.detail}).`;
    if (read.kind === "none" || read.audits.length === 0) return `Security audits of ${label} on skills.sh: none published yet.`;
    const flagged = flaggedAudits(read.audits);
    const passed = read.audits.length - flagged.length;
    const head = `Security audits of ${label} on skills.sh (their verdicts, read ${day(read.readAt)}):`;
    if (flagged.length === 0) return `${head} all ${read.audits.length} pass (${read.audits.map((audit) => audit.provider).join(", ")}).`;
    return [head, ...flagged.map((audit) => `  ${auditLine(audit)}`), ...(passed === 0 ? [] : [`  ${passed} other${passed === 1 ? "" : "s"} pass.`])].join("\n");
}

/** The same read, as a JSON answer carries it (`arp_pulse`, `arp_get_skill`). */
export function auditsFact(read: SkillAuditRead): Record<string, unknown> {
    if (read.kind === "failed") return {per: "skills.sh", not_read: read.detail};
    if (read.kind === "none") return {per: "skills.sh", on: day(read.readAt), none_published: true};
    const flagged = flaggedAudits(read.audits);
    return {
        per: "skills.sh",
        on: day(read.readAt),
        ...(flagged.length === 0
            ? {}
            : {
                  did_not_pass: flagged.map((audit) => ({
                      by: audit.provider,
                      status: audit.status,
                      ...(audit.riskLevel === null ? {} : {risk: audit.riskLevel}),
                      audited_on: day(audit.auditedAt),
                      check: audit.url,
                  })),
              }),
        passed: read.audits.filter((audit) => audit.status === "pass").map((audit) => audit.provider),
    };
}
