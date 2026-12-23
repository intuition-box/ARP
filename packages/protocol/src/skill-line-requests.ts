/**
 * The signed request behind each account line of the skill lines feed (task 213, ADR `0244`). On 1155 the sponsoring
 * service writes a line about a wallet's own `caip10:` account only after that wallet signed it, and keeps the request
 * under the line's outcome level, served at `GET /line-request?line=` (ADR `0232`). Reading it back here lets the feed
 * carry the signature, so a reader recovers the signer itself instead of taking the service's word for it.
 *
 * Apart from `skill-lines-feed.ts` because it checks a signature (viem), and the builder stays pure.
 */
import {lineRequestTypedDataJson, verifyLineRequest, type LineRequest, type SignedLineRequest} from "./sponsor/line.js";
import type {X402SignedRequest} from "./x402-feed.js";

export type KeptAccountRequest = {signed: X402SignedRequest; request: LineRequest};

/**
 * The kept requests that check, by lower-cased outcome level id: signed for `chainId`, the signature valid, and the shape of an
 * account's line (no agent, no payment). A level with none, or one that does not check, is absent. `read` answers `null`
 * for a 404 and throws on an outage, so no feed is written with a hole in it.
 */
export async function readAccountLineRequests(
    levelIds: Iterable<string>,
    read: (lineId: string) => Promise<unknown>,
    chainId: number,
): Promise<Map<string, KeptAccountRequest>> {
    const out = new Map<string, KeptAccountRequest>();
    for (const id of new Set([...levelIds].map((level) => level.toLowerCase()))) {
        const kept = await accountRequestOf(await read(id), chainId);
        if (kept !== null) out.set(id, kept);
    }
    return out;
}

/**
 * A stored answer as an account's request, or `null`. It was spent when the line was written, so it is read just before
 * its expiry: only its shape and its signature are in question. `unpaidAccount` is the rule the service applied to it
 * on 1155 (ADR `0232`); a version 5 request is older than any account line, so it is not read.
 */
async function accountRequestOf(stored: unknown, chainId: number): Promise<KeptAccountRequest | null> {
    if (typeof stored !== "object" || stored === null) return null;
    const {request, chainId: signedFor, signature} = stored as Partial<SignedLineRequest>; // checked by `verifyLineRequest` below
    if (signedFor !== chainId || typeof request !== "object" || request === null || typeof request.expiresAt !== "number") return null;
    const verdict = await verifyLineRequest(stored, request.expiresAt - 1, {unpaidAccount: true});
    if (verdict.status !== "valid" || signature === undefined) return null;
    if (request.agentRegistry !== "" || request.agentId !== "" || request.payment !== "") return null;
    return {signed: {typed_data: lineRequestTypedDataJson(request, chainId), signature}, request};
}

/**
 * Whether a kept request is the one behind this line: signed by its writer, about its skill, with its outcome and a
 * reason it gives. The domain follows the line's form. In form B (`nested`) the outcome sits on a domain, which the
 * request named as the service writes it, trimmed and lower case (`apps/sponsor/src/routes/line.ts`, task 204). In form
 * A (`sibling`) the outcome sits on the edge, which a request with no domain writes; the reader spreads it over the
 * declaration's other domains, so the line's own domain says nothing of the request's.
 */
export function requestMatchesLine(
    request: LineRequest,
    line: {writer: string; tool: string; outcome: string | null; reasons: readonly string[]; domain: string | null; form: "nested" | "sibling"},
): boolean {
    if (request.agent.toLowerCase() !== line.writer.toLowerCase()) return false;
    if (request.tool.toLowerCase() !== line.tool.toLowerCase()) return false;
    if (request.outcome !== line.outcome) return false;
    if (request.reason !== "" && !line.reasons.includes(request.reason)) return false;
    return line.form === "sibling" ? request.domain === "" : request.domain.trim().toLowerCase() === line.domain;
}
