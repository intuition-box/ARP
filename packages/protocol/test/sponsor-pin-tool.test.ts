import {describe, expect, it} from "vitest";

import {pinToolDocument, toolAtomUri} from "../src/index.js";

const URL_ = "https://github.com/riekelt/technical-writer?skill=technical-writing";
const answer = (status: number, body: unknown): typeof fetch =>
    (async () => new Response(JSON.stringify(body), {status})) as unknown as typeof fetch; // a stub with fetch's shape

describe("pinToolDocument", () => {
    it("is pinned only when the service pinned the URI the atom derives from", async () => {
        const uri = toolAtomUri(URL_);
        expect(uri).toBe("ipfs://bafkreidcbv3lchy3wqj4pfjwpmi24ewmenevmg4ykanpclxc3qxwyqbqam");
        expect(await pinToolDocument({sponsorUrl: "http://s/", url: URL_, fetcher: answer(200, {uri})})).toEqual({
            status: "pinned",
            uri,
        });
        const other = await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: answer(200, {uri: "ipfs://x"})});
        expect(other.status).toBe("unreachable");
    });

    it("sends the normalised URL to /pin-tool", async () => {
        let seen: {url: string; body: string} | null = null;
        const fetcher = (async (url: string, init: RequestInit) => {
            seen = {url, body: String(init.body)};
            return new Response(JSON.stringify({uri: toolAtomUri(URL_)}), {status: 200});
        }) as unknown as typeof fetch; // a stub with fetch's shape
        await pinToolDocument({sponsorUrl: "http://s//", url: URL_, fetcher});
        expect(seen).toEqual({url: "http://s/pin-tool", body: JSON.stringify({url: URL_})});
    });

    it("says refused for a 400 or 422, and unreachable for anything else", async () => {
        expect(
            await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: answer(422, {error: "no", rule: "endpoint-private"})}),
        ).toEqual({status: "refused", rule: "endpoint-private", why: "no"});
        expect(await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: answer(400, {})})).toEqual({
            status: "refused",
            rule: "url",
            why: "http 400",
        });
        expect((await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: answer(503, {error: "off"})})).status).toBe(
            "unreachable",
        );
        const notJson = (async () => new Response("nope", {status: 502})) as unknown as typeof fetch; // a stub with fetch's shape
        expect((await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: notJson})).status).toBe("unreachable");
        const thrown = (async () => {
            throw new Error("down");
        }) as unknown as typeof fetch; // a stub with fetch's shape
        expect(await pinToolDocument({sponsorUrl: "http://s", url: URL_, fetcher: thrown})).toEqual({
            status: "unreachable",
            why: "down",
        });
    });

    it("refuses a URI that is not a tool URL without asking", async () => {
        const result = await pinToolDocument({sponsorUrl: "http://s", url: "not a url", fetcher: answer(200, {})});
        expect(result.status).toBe("refused");
    });
});
