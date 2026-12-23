/**
 * skills.sh's security audits of one skill, as ARP's API serves them (`apps/api`, `GET /skill-audits`, task 193,
 * ADR `0231`): each partner's verdict, dated and linked to its page on skills.sh.
 *
 * Somebody else's verdicts: nothing here feeds a count, an order or a score.
 */
import {flaggedAudits, type SkillAudit, type SkillAuditRead} from "@arp-protocol/core";

export type SkillAuditsAnswer = Exclude<SkillAuditRead, {kind: "failed"}>;

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isText = (value: unknown): value is string => typeof value === "string";
const STATUSES: readonly string[] = ["pass", "warn", "fail"];
const ON_SKILLS_SH = /^https:\/\/skills\.sh\//;

function auditOf(value: unknown): SkillAudit | null {
    if (!isRecord(value)) return null;
    const {provider, slug, status, riskLevel, summary, auditedAt, url} = value;
    if (!isText(provider) || !isText(slug) || !isText(status) || !STATUSES.includes(status)) return null;
    if (!isText(auditedAt) || Number.isNaN(Date.parse(auditedAt)) || !isText(url) || !ON_SKILLS_SH.test(url)) return null;
    return {
        provider,
        slug,
        status: status as SkillAudit["status"], // one of STATUSES, checked above
        riskLevel: isText(riskLevel) ? riskLevel : null,
        summary: isText(summary) ? summary : null,
        auditedAt,
        url,
    };
}

/** The API's answer, checked field by field. Throws on anything that is not that shape. */
export function parseSkillAudits(body: unknown): SkillAuditsAnswer {
    if (!isRecord(body) || !isText(body.readAt) || Number.isNaN(Date.parse(body.readAt))) {
        throw new Error("the API answered something that is not a skill's audits");
    }
    if (body.kind === "none") return {kind: "none", readAt: body.readAt};
    if (body.kind !== "read" || !Array.isArray(body.audits)) {
        throw new Error("the API answered something that is not a skill's audits");
    }
    const audits = body.audits.map(auditOf).filter((audit): audit is SkillAudit => audit !== null);
    return {kind: "read", audits, readAt: body.readAt};
}

/** `GET <base>/skill-audits?id=<owner>/<repo>/<skill>`. */
export async function fetchSkillAudits(
    baseUrl: string,
    id: string,
    fetcher: typeof fetch = fetch,
): Promise<SkillAuditsAnswer> {
    const response = await fetcher(`${baseUrl.replace(/\/+$/, "")}/skill-audits?id=${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(`${response.status} from the audits API`);
    return parseSkillAudits(await response.json());
}

/** The rows the panel shows: what did not pass first, fail before warn, then what passed, each in skills.sh's order. */
export function auditRows(answer: SkillAuditsAnswer): SkillAudit[] {
    if (answer.kind === "none") return [];
    const flagged = flaggedAudits(answer.audits);
    return [...flagged, ...answer.audits.filter((audit) => audit.status === "pass")];
}

/** The skill's page of audits on skills.sh, where a reader asks again. */
export function auditsPageOf(id: string): string {
    const parts = id.split("/");
    const skill = parts.pop() ?? "";
    return `https://skills.sh/${[...parts, encodeURIComponent(skill)].join("/")}`;
}
