import type {GraphqlTransport} from "@arp-protocol/graphql";
import {describe, expect, it} from "vitest";

import {readHeldTags, readSkillPins} from "../src/skill-catalogue-reads.js";

describe("readSkillPins", () => {
    it("asks for the newest commit at the listing time, and names each repository it got none for", async () => {
        const asked: {url: string; auth?: string}[] = [];
        const {pins, failed} = await readSkillPins(
            ["a/ok", "a/gone", "a/empty"],
            "2026-10-29T12:30:21.574Z",
            async (url, init) => {
                asked.push({url, auth: (init?.headers as Record<string, string>)["authorization"]}); // the reader passes a plain record
                if (url.includes("a/gone")) return new Response("", {status: 404});
                if (url.includes("a/empty")) return Response.json([]);
                return Response.json([{sha: "abc", commit: {committer: {date: "2026-10-28T00:00:00Z"}}}]);
            },
            "tok",
        );
        expect(asked[0]).toEqual({url: "https://api.github.com/repos/a/ok/commits?until=2026-10-29T12%3A30%3A21.574Z&per_page=1", auth: "Bearer tok"});
        expect(pins).toEqual({"a/ok": {commit: "abc", committedAt: "2026-10-28T00:00:00Z"}});
        expect(failed).toEqual(["a/gone: HTTP 404", "a/empty: no commit at or before 2026-10-29T12:30:21.574Z"]);
    });

    it("sends no authorization without a token", async () => {
        let headers: Record<string, string> = {};
        await readSkillPins(["a/b"], "t", async (_url, init) => {
            headers = init?.headers as Record<string, string>; // the reader passes a plain record
            return Response.json([]);
        });
        expect(headers["authorization"]).toBeUndefined();
        expect(headers["user-agent"]).toBe("arp-pins");
    });
});

describe("readHeldTags", () => {
    it("pages by 100 until a short page, with the attestor and the predicate", async () => {
        const calls: Record<string, unknown>[] = [];
        const transport: GraphqlTransport = {
            async request(_query, variables) {
                calls.push(variables ?? {});
                const offset = Number(variables?.["offset"]);
                const size = offset === 0 ? 100 : 3;
                return {positions: Array.from({length: size}, (_, i) => ({term_id: `0x${offset + i}`, term: null}))};
            },
        };
        const held = await readHeldTags(transport, "0xA", "0xP");
        expect(held).toHaveLength(103);
        expect(calls).toEqual([
            {who: "0xA", pid: "0xP", limit: 100, offset: 0},
            {who: "0xA", pid: "0xP", limit: 100, offset: 100},
        ]);
    });

    it("reads an answer with no positions as none", async () => {
        const transport: GraphqlTransport = {request: async () => ({})};
        expect(await readHeldTags(transport, "0xA", "0xP")).toEqual([]);
    });
});
