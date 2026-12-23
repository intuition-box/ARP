import {existsSync} from "node:fs";
import {join} from "node:path";

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {type Hex} from "viem";
import {generatePrivateKey, privateKeyToAccount} from "viem/accounts";

import {contentDigest, signContentReceipt, verifyLineRequest, type SignedContentReceipt, type SignedLineRequest} from "@arp-protocol/core";

import {answerOf} from "./helpers/fake-reads.js";

/**
 * The sponsored tools with `ARP_TARGET=mainnet` (task 197, ADR `0234`): a free receipt for 1155, then a line about the
 * key's own account through the 1155 sponsor. The content server and the sponsor are a stubbed `fetch`.
 */
const home = await vi.hoisted(async () => {
    const {mkdtempSync: makeDir} = await import("node:fs");
    const {tmpdir: temp} = await import("node:os");
    const {join: joinPath} = await import("node:path");
    const dir = makeDir(joinPath(temp(), "arp-desktop-mainnet-"));
    Object.assign(process.env, {
        ARP_NO_RECEIPTS: "1",
        ARP_TARGET: "mainnet",
        ARP_TOOLS: "desktop",
        ARP_HOME: dir,
        ARP_CONTENT: "http://content.test",
        ARP_SPONSOR: "http://sponsor1155.test",
    });
    return dir;
});

const ATOM = `0x${"ab".repeat(32)}` as Hex;
const NODE = privateKeyToAccount(generatePrivateKey());
const URL_OF_SKILL = "github.com/vercel-labs/skills?skill=find-skills";
const bytes = new TextEncoder().encode("# find skills\n");

const {desktopTool, loopConfig} = await import("../src/desktop/handlers.js");

let routes: string[];
let servedPath = "skills/find-skills/SKILL.md";
let listedAtom: Hex = ATOM;
let lines: {request: SignedLineRequest; receipt?: SignedContentReceipt}[];
beforeEach(() => {
    routes = [];
    lines = [];
    vi.stubGlobal("fetch", vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(String(input));
        routes.push(`${init?.method ?? "GET"} ${url.host}${url.pathname}${url.searchParams.has("chain") ? `?chain=${url.searchParams.get("chain")}` : ""}`);
        if (url.host === "content.test") {
            const to = url.searchParams.get("by") as Hex; // the agent's address, which the loop signed for
            const signed = await signContentReceipt(
                {atom: ATOM, url: URL_OF_SKILL, path: servedPath, digest: contentDigest(bytes), to, servedAt: 1, nonce: `0x${"00".repeat(32)}`},
                Number(url.searchParams.get("chain") ?? 13579),
                NODE,
            );
            return new Response(bytes, {headers: {"x-arp-receipt": JSON.stringify(signed)}});
        }
        if (url.pathname === "/list-tool") return Response.json({url: `https://${URL_OF_SKILL}`, atomId: listedAtom});
        if (url.pathname === "/line") {
            lines.push(JSON.parse(String(init?.body)) as {request: SignedLineRequest; receipt?: SignedContentReceipt}); // this module's own request
            return Response.json({termId: ATOM, levels: [ATOM], created: true, transactions: [], subject: {label: "caip10:eip155:1155:0x1"}});
        }
        return Response.json({error: "no route"}, {status: 404});
    }));
});
afterEach(() => vi.unstubAllGlobals());

describe("the sponsored tools on mainnet 1155", () => {
    it("asks receipts for 1155 and mints nothing", () => {
        expect(loopConfig()).toMatchObject({chainId: 1155, sponsorUrl: "http://sponsor1155.test", stateDir: home});
    });

    it("refuses to declare a skill not fetched on 1155", async () => {
        expect(await answerOf(await desktopTool(1, "arp_declare_used", {id: `0x${"cc".repeat(32)}`}))).toEqual({
            error: "this skill was not fetched through ARP on mainnet; call arp_get_skill first",
        });
    });

    it("gets a skill with a 1155 receipt, then writes a line about this key's account, the receipt beside it", async () => {
        await desktopTool(1, "arp_get_skill", {id: ATOM});
        const out = await answerOf(await desktopTool(1, "arp_declare_used", {id: ATOM}));
        expect(out).toMatchObject({declared: "find-skills", supported_by: "ARP, about this machine's own ARP address", backed_by_receipt: false, page: `https://portal.intuition.systems/explore/triple/${ATOM}`});
        expect(routes).toEqual([`GET content.test/content/${ATOM}?chain=1155`, "POST sponsor1155.test/list-tool", "POST sponsor1155.test/line"]);
        const sent = lines[0];
        expect(sent?.request.chainId).toBe(1155);
        // Chat is served SKILL.md alone: its digest is not the directory's, so no version and no receipt.
        expect(sent?.request.request).toMatchObject({agentRegistry: "", agentId: "", outcome: "worked", version: "", evidence: ""});
        expect(sent?.receipt).toBeUndefined();
        expect(await verifyLineRequest(sent?.request, Math.floor(Date.now() / 1000), {unpaidAccount: true})).toMatchObject({status: "valid"});
        expect(existsSync(join(home, "agent.json"))).toBe(false);
    });

    it("names the version and sends the receipt when it is over a directory", async () => {
        servedPath = "skills/find-skills";
        try {
            await desktopTool(1, "arp_get_skill", {id: ATOM});
            expect(await answerOf(await desktopTool(1, "arp_declare_used", {id: ATOM}))).toMatchObject({backed_by_receipt: true});
        } finally {
            servedPath = "skills/find-skills/SKILL.md";
        }
        expect(lines[0]?.request.request).toMatchObject({version: contentDigest(bytes)});
        expect(lines[0]?.receipt?.chainId).toBe(1155);
    });

    it("says when 1155 lists the skill under another atom, and sends no receipt for it", async () => {
        servedPath = "skills/find-skills";
        listedAtom = `0x${"ee".repeat(32)}`;
        try {
            await desktopTool(1, "arp_get_skill", {id: ATOM});
            expect(await answerOf(await desktopTool(1, "arp_declare_used", {id: ATOM}))).toMatchObject({
                backed_by_receipt: false,
                listed_as: listedAtom,
                listed_url: `https://${URL_OF_SKILL}`,
            });
        } finally {
            servedPath = "skills/find-skills/SKILL.md";
            listedAtom = ATOM;
        }
        expect(lines[0]?.receipt).toBeUndefined();
    });

    it("writes the line through ARP_SPONSOR, or the record's hosted 1155 sponsor when it is unset (task 205)", async () => {
        await desktopTool(1, "arp_get_skill", {id: ATOM});
        const named = process.env["ARP_SPONSOR"];
        delete process.env["ARP_SPONSOR"];
        try {
            expect(await answerOf(await desktopTool(1, "arp_declare_used", {id: ATOM}))).toMatchObject({declared: "find-skills"});
        } finally {
            process.env["ARP_SPONSOR"] = named;
        }
        expect(routes.filter((route) => route.endsWith("/line"))).toEqual(["POST sponsor.arp.intuition.box/line"]);
        expect(lines).toHaveLength(1);
    });

    it("files no category on mainnet", async () => {
        expect(await answerOf(await desktopTool(1, "arp_file_category", {id: ATOM, category: "video"}))).toMatchObject({refused: "not_on_mainnet"});
        expect(routes).toEqual([]);
    });
});
