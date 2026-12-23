import {keccak256, stringToBytes, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {describe, expect, it} from "vitest";

import {readAccountLineRequests, requestMatchesLine} from "../src/skill-line-requests.js";
import {signLineRequest, type LineRequest} from "../src/sponsor/line.js";

const WALLET = privateKeyToAccount(`0x${"68".repeat(32)}`);
const SKILL = `0x${"77".repeat(32)}` as Hex;
const LEVEL = `0x${"ab".repeat(32)}`;

const request = (over: Partial<LineRequest> = {}): LineRequest => ({
    agent: WALLET.address,
    agentRegistry: "",
    agentId: "",
    tool: SKILL,
    domain: "",
    outcome: "failed",
    reason: "missing-key",
    payment: "",
    endpoint: "",
    need: "",
    payTo: "",
    asset: "",
    price: "",
    termsAt: 0,
    version: "",
    evidence: "",
    nonce: keccak256(stringToBytes("n")),
    expiresAt: 1_800_000_600,
    ...over,
});

const reader = (stored: Record<string, unknown>) => async (lineId: string) => stored[lineId] ?? null;

describe("readAccountLineRequests (task 213, ADR 0244)", () => {
    it("keeps a request the account signed for 1155, by the level it was asked for", async () => {
        const signed = await signLineRequest(request(), 1155, WALLET);
        const kept = await readAccountLineRequests([LEVEL.toUpperCase().replace("0X", "0x")], reader({[LEVEL]: signed}), 1155);
        expect(kept.get(LEVEL)?.request.agent).toBe(WALLET.address);
        expect(kept.get(LEVEL)?.signed.signature).toBe(signed.signature);
    });

    it("drops a request signed for another chain, a forged signature, an agent's request and a 404", async () => {
        const testnet = await signLineRequest(request(), 13579, WALLET);
        const good = await signLineRequest(request(), 1155, WALLET);
        const forged = {...good, request: {...good.request, outcome: "worked"}};
        const agent = await signLineRequest(request({agentRegistry: `eip155:13579:0x${"11".repeat(20)}`, agentId: "9"}), 1155, WALLET);
        const stored = {"0x01": testnet, "0x02": forged, "0x03": agent, "0x04": "not a request"};
        const kept = await readAccountLineRequests(["0x01", "0x02", "0x03", "0x04", "0x05"], reader(stored), 1155);
        expect([...kept.keys()]).toEqual([]);
    });

    it("lets an outage throw, so no feed is written with a hole in it", async () => {
        const failing = async () => {
            throw new Error("503");
        };
        await expect(readAccountLineRequests(["0x01"], failing, 1155)).rejects.toThrow("503");
    });
});

describe("requestMatchesLine", () => {
    const line = {writer: WALLET.address.toLowerCase(), tool: SKILL.toUpperCase().replace("0X", "0x"), outcome: "failed", reasons: ["missing-key"], domain: null, form: "sibling" as const};

    it("matches its writer, skill, outcome and reason, in any case", () => {
        expect(requestMatchesLine(request(), line)).toBe(true);
        expect(requestMatchesLine(request({reason: ""}), {...line, reasons: []})).toBe(true);
    });

    it("refuses another signer, skill, outcome or reason", () => {
        expect(requestMatchesLine(request(), {...line, writer: `0x${"22".repeat(20)}`})).toBe(false);
        expect(requestMatchesLine(request(), {...line, tool: `0x${"78".repeat(32)}`})).toBe(false);
        expect(requestMatchesLine(request(), {...line, outcome: "worked"})).toBe(false);
        expect(requestMatchesLine(request(), {...line, reasons: ["no-delivery"]})).toBe(false);
    });

    it("reads a nested line's domain as the service wrote it", () => {
        const nested = {...line, form: "nested" as const};
        expect(requestMatchesLine(request({domain: " Video "}), {...nested, domain: "video"})).toBe(true);
        expect(requestMatchesLine(request({domain: "audio"}), {...nested, domain: "video"})).toBe(false);
        expect(requestMatchesLine(request(), {...nested, domain: "video"})).toBe(false);
    });

    it("matches a line on the edge to a request with no domain, whatever domain the reader spread it over", () => {
        expect(requestMatchesLine(request(), {...line, domain: "video"})).toBe(true);
        expect(requestMatchesLine(request({domain: "video"}), {...line, domain: "video"})).toBe(false);
    });
});
