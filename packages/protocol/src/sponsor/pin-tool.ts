import {normaliseToolUrl, toolAtomUri} from "../declare/tool-thing.js";

/**
 * Publish a tool's Thing through ARP's sponsoring service, `POST /pin-tool` (task 162, ADR `0213`).
 *
 * A tool's atom is `ipfs://<cid>` of a document that is a pure function of its URL, so anyone can
 * create the atom without publishing the document. Intuition's indexer then cannot read it, and
 * labels the atom `Unknown` until somebody pins those exact bytes. The service pins the document
 * it derives from the URL itself, so nothing but the URL is sent, and anyone may ask.
 *
 * `pinned` only when the service's URI is the one the atom id derives from: a different URI means
 * different bytes were pinned, and the atom would still be unreadable.
 */
export type PinToolAnswer =
    | {status: "pinned"; uri: string}
    /** The service refused this URL, and will refuse it again: `rule` says why. */
    | {status: "refused"; rule: string; why: string}
    /** The service did not answer, or answered something else. Worth retrying. */
    | {status: "unreachable"; why: string};

export const PIN_TOOL_TIMEOUT_MS = 20_000;

export async function pinToolDocument(params: {
    sponsorUrl: string;
    url: string;
    fetcher?: typeof fetch;
    timeoutMs?: number;
}): Promise<PinToolAnswer> {
    let expected: string;
    let normalised: string;
    try {
        normalised = normaliseToolUrl(params.url);
        expected = toolAtomUri(normalised);
    } catch (error) {
        return {status: "refused", rule: "url", why: error instanceof Error ? error.message : String(error)};
    }
    const fetcher = params.fetcher ?? fetch;
    let response: Response;
    try {
        response = await fetcher(`${params.sponsorUrl.replace(/\/+$/, "")}/pin-tool`, {
            method: "POST",
            headers: {"content-type": "application/json"},
            body: JSON.stringify({url: normalised}),
            signal: AbortSignal.timeout(params.timeoutMs ?? PIN_TOOL_TIMEOUT_MS),
        });
    } catch (error) {
        return {status: "unreachable", why: error instanceof Error ? error.message : String(error)};
    }
    let body: Record<string, unknown> = {};
    try {
        const parsed: unknown = await response.json();
        if (typeof parsed === "object" && parsed !== null) body = parsed as Record<string, unknown>; // an object, checked
    } catch {
        body = {};
    }
    if (response.status === 200) {
        return body.uri === expected
            ? {status: "pinned", uri: expected}
            : {status: "unreachable", why: `the service pinned ${String(body.uri)}, not ${expected}`};
    }
    const why = typeof body.error === "string" ? body.error : `http ${response.status}`;
    if (response.status === 400 || response.status === 422) {
        return {status: "refused", rule: typeof body.rule === "string" ? body.rule : "url", why};
    }
    return {status: "unreachable", why};
}
