import {keccak256, stringToBytes, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {describe, expect, it} from "vitest";

import {
    isBuyerLineRequest,
    buyerSubjectLabel,
    buyerOfSubjectLabel,
    isRefusedLineRequest,
    lineRequestTypedData,
    lineTermsOf,
    refusedTermsOf,
    signLineRequest,
    verifyLineRequest,
    type LineRequest,
} from "../src/sponsor/line.js";

// A fixed test key, generated for nothing and holding nothing.
const AGENT = privateKeyToAccount(`0x${"68".repeat(32)}`);
const NOW = 1_800_000_000;
const PAYMENT = `eip155:8453/tx/0x${"ef".repeat(32)}`;
const CALLED = "http://www.seller.example/api/?b=2&a=1";
/** What the seller's `402` asked: its payee, Base's USDC, 0.02 USDC. */
const TERMS = {payTo: `0x${"5e".repeat(20)}`, asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", price: "20000", termsAt: NOW - 30};
const NO_TERMS = {payTo: "", asset: "", price: "", termsAt: 0};
const SKILL_LINE = {payment: "", endpoint: "", ...NO_TERMS} as const;

const request = (over: Partial<LineRequest> = {}): LineRequest => ({
    agent: AGENT.address,
    agentRegistry: `eip155:13579:0x${"11".repeat(20)}`,
    agentId: "9",
    tool: `0x${"77".repeat(32)}` as Hex,
    domain: "",
    outcome: "failed",
    reason: "no-delivery",
    payment: PAYMENT,
    endpoint: CALLED,
    need: "",
    ...TERMS,
    version: "",
    evidence: "",
    nonce: keccak256(stringToBytes("n")),
    expiresAt: NOW + 600,
    ...over,
});

describe("the line request, version 5 (ADRs 0159, 0162, 0166, 0189)", () => {
    it("signs the payment it names", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        expect(await verifyLineRequest(signed, NOW)).toEqual({status: "valid", address: AGENT.address});
        const swapped = {...signed, request: {...signed.request, payment: `eip155:8453/tx/0x${"aa".repeat(32)}`}};
        expect((await verifyLineRequest(swapped, NOW)).status).toBe("mismatch");
        expect(lineRequestTypedData(request(), 13579).domain.version).toBe("6");
    });

    it("signs the terms the payer paid against, and reads them back", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        for (const over of [{payTo: AGENT.address}, {price: "1"}, {asset: `0x${"cd".repeat(20)}`}, {termsAt: NOW - 1}]) {
            expect((await verifyLineRequest({...signed, request: {...signed.request, ...over}}, NOW)).status).toBe("mismatch");
        }
        expect(lineTermsOf(request())).toEqual({network: "eip155:8453", asset: TERMS.asset, payTo: TERMS.payTo, amount: 20_000n});
        expect(lineTermsOf(request({...SKILL_LINE, reason: ""}))).toBeNull();
    });

    it("asks a payment for every term, and refuses terms without one", async () => {
        for (const over of [{payTo: ""}, {payTo: "0x1234"}, {asset: ""}, {price: ""}, {price: "0"}, {price: "1.5"}, {price: "020"}, {termsAt: 0}, {termsAt: NOW + 601}]) {
            expect(await verifyLineRequest(await signLineRequest(request(over), 13579, AGENT), NOW)).toMatchObject({status: "malformed"});
        }
        for (const over of [{payTo: TERMS.payTo}, {asset: TERMS.asset}, {price: "1"}, {termsAt: NOW}]) {
            expect(await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, reason: "", ...over}), 13579, AGENT), NOW)).toMatchObject({
                status: "malformed",
                reason: "terms only follow a payment or a refused one",
            });
        }
    });

    it("refuses no-delivery and proof-only without a payment: both are about a paid call", async () => {
        for (const reason of ["no-delivery", "proof-only"] as const) {
            expect(await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, reason}), 13579, AGENT), NOW)).toMatchObject({
                status: "malformed",
                reason: `${reason} is about a paid call: it names its payment`,
            });
        }
        expect((await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, reason: "missing-key"}), 13579, AGENT), NOW)).status).toBe("valid");
    });

    it("takes timed-out with or without a payment, and proof-only with one, in version 6 (ADR 0205)", async () => {
        expect((await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, reason: "timed-out"}), 13579, AGENT), NOW)).status).toBe("valid");
        for (const reason of ["timed-out", "proof-only"] as const) {
            const signed = await signLineRequest(request({reason}), 13579, AGENT);
            expect((await verifyLineRequest(signed, NOW)).status).toBe("valid");
            expect(lineRequestTypedData(signed.request, 13579).domain.version).toBe("6");
        }
    });

    it("no longer verifies a version 4 request, which signed no terms", async () => {
        const {payTo: _payTo, asset: _asset, price: _price, termsAt: _termsAt, ...v4} = request();
        const data = lineRequestTypedData(request(), 13579);
        // Widened, so viem does not ask the message for the fields version 5 added.
        const types: Record<string, {name: string; type: string}[]> = {
            LineRequest: data.types.LineRequest.filter((field) => !["payTo", "asset", "price", "termsAt"].includes(field.name)),
        };
        const signature = await AGENT.signTypedData({
            domain: {...data.domain, version: "4"},
            types,
            primaryType: "LineRequest",
            message: {...v4, expiresAt: BigInt(v4.expiresAt)},
        });
        expect(await verifyLineRequest({request: v4, chainId: 13579, signature}, NOW)).toMatchObject({status: "malformed", reason: "terms"});
        expect((await verifyLineRequest({request: request(), chainId: 13579, signature}, NOW)).status).toBe("mismatch");
    });

    it("signs the exact URL called, as typed", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        const canonical = {...signed, request: {...signed.request, endpoint: "https://seller.example/api?a=1&b=2"}};
        expect((await verifyLineRequest(canonical, NOW)).status).toBe("mismatch");
    });

    it("asks a payment for its exact URL, and refuses an endpoint without a payment", async () => {
        for (const endpoint of ["", "seller.example/api", "ftp://seller.example", "http://seller.example/a b", `https://x.example/${"a".repeat(512)}`]) {
            expect(await verifyLineRequest(await signLineRequest(request({endpoint}), 13579, AGENT), NOW)).toMatchObject({status: "malformed"});
        }
        expect(await verifyLineRequest(await signLineRequest(request({...NO_TERMS, reason: "", payment: ""}), 13579, AGENT), NOW)).toMatchObject({
            status: "malformed",
            reason: "an endpoint only follows a payment or a refused one",
        });
    });

    it("no longer verifies a version 2 request, which signed no endpoint", async () => {
        const {endpoint: _dropped, need: _need, ...v2} = request();
        const data = lineRequestTypedData(request(), 13579);
        const signature = await AGENT.signTypedData({
            domain: {...data.domain, version: "2"},
            types: {LineRequest: data.types.LineRequest.filter((field) => field.name !== "endpoint" && field.name !== "need")},
            primaryType: "LineRequest",
            message: {...v2, termsAt: BigInt(v2.termsAt), expiresAt: BigInt(v2.expiresAt)},
        });
        expect(await verifyLineRequest({request: v2, chainId: 13579, signature}, NOW)).toMatchObject({status: "malformed", reason: "endpoint"});
        const withEndpoint = {request: request(), chainId: 13579, signature};
        expect((await verifyLineRequest(withEndpoint, NOW)).status).toBe("mismatch");
    });

    it("takes an empty payment, and refuses one in another spelling", async () => {
        expect((await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, reason: ""}), 13579, AGENT), NOW)).status).toBe("valid");
        for (const payment of [PAYMENT.toUpperCase(), "eip155:8453 0xabc", "solana:mainnet/tx/abc"]) {
            expect(await verifyLineRequest(await signLineRequest(request({payment}), 13579, AGENT), NOW)).toMatchObject({status: "malformed"});
        }
    });
});

describe("the line request's need (task 97, ADR 0166)", () => {
    it("signs the name it names", async () => {
        const signed = await signLineRequest(request({...SKILL_LINE, reason: "missing-program", need: "ffmpeg"}), 13579, AGENT);
        expect((await verifyLineRequest(signed, NOW)).status).toBe("valid");
        const swapped = {...signed, request: {...signed.request, need: "sox"}};
        expect((await verifyLineRequest(swapped, NOW)).status).toBe("mismatch");
    });

    it("takes a key's name on missing-key, and a program or a key on a worked line", async () => {
        for (const over of [
            {reason: "missing-key", need: "OPENAI_API_KEY"},
            {outcome: "worked", reason: "", need: "ffmpeg"},
            {outcome: "worked", reason: "", need: "REPLICATE_API_TOKEN"},
        ] as const) {
            expect((await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, ...over}), 13579, AGENT), NOW)).status).toBe("valid");
        }
    });

    it("refuses a name of the wrong shape, on the wrong reason, or beside a payment", async () => {
        for (const over of [
            {reason: "missing-program", need: "/home/max/bin/ffmpeg"},
            {reason: "missing-program", need: "OPENAI_API_KEY"},
            {reason: "missing-key", need: "ffmpeg"},
            {reason: "missing-key", need: "sk-live-abc123"},
            {reason: "missing-file", need: "ffmpeg"},
            {reason: "", need: "ffmpeg"},
            {reason: "missing-program", need: "ffmpeg -i my-wedding.mp4"},
        ] as const) {
            expect(await verifyLineRequest(await signLineRequest(request({...SKILL_LINE, ...over}), 13579, AGENT), NOW)).toMatchObject({status: "malformed"});
        }
        expect(await verifyLineRequest(await signLineRequest(request({reason: "missing-program", need: "ffmpeg"}), 13579, AGENT), NOW)).toMatchObject({
            status: "malformed",
            reason: "a need names a skill's word, and an x402 endpoint has no SKILL.md",
        });
    });

    it("no longer verifies a version 3 request, which signed no need", async () => {
        const {need: _dropped, ...v3} = request({...SKILL_LINE, reason: ""});
        const data = lineRequestTypedData(request({...SKILL_LINE, reason: ""}), 13579);
        const signature = await AGENT.signTypedData({
            domain: {...data.domain, version: "3"},
            types: {LineRequest: data.types.LineRequest.filter((field) => field.name !== "need")},
            primaryType: "LineRequest",
            message: {...v3, termsAt: BigInt(v3.termsAt), expiresAt: BigInt(v3.expiresAt)},
        });
        expect(await verifyLineRequest({request: v3, chainId: 13579, signature}, NOW)).toMatchObject({status: "malformed", reason: "need"});
        expect((await verifyLineRequest({request: request({...SKILL_LINE, reason: ""}), chainId: 13579, signature}, NOW)).status).toBe("mismatch");
    });
});

describe("a refused payment's request, still version 6 (task 158, ADR 0210)", () => {
    const REFUSED = {reason: "payment-refused", payment: "", endpoint: CALLED} as const;
    const REFUSED_TERMS = {...TERMS, payTo: `eip155:8453:${TERMS.payTo}`};
    const verdict = async (over: Partial<LineRequest>) => verifyLineRequest(await signLineRequest(request({...REFUSED, ...over}), 13579, AGENT), NOW);

    it("names the endpoint and no payment, with the terms it was refused against or none", async () => {
        expect(await verdict(NO_TERMS)).toEqual({status: "valid", address: AGENT.address});
        expect(await verdict(REFUSED_TERMS)).toEqual({status: "valid", address: AGENT.address});
        expect(isRefusedLineRequest(request(REFUSED))).toBe(true);
        expect(isRefusedLineRequest(request())).toBe(false);
        expect(refusedTermsOf(request({...REFUSED, ...REFUSED_TERMS}))).toEqual({network: "eip155:8453", asset: TERMS.asset, payTo: TERMS.payTo, amount: 20_000n});
        expect(refusedTermsOf(request({...REFUSED, ...NO_TERMS}))).toBeNull();
        expect(refusedTermsOf(request(REFUSED_TERMS))).toBeNull();
    });

    it("refuses a payment, a missing or inexact endpoint, partial or malformed terms, a need and a version", async () => {
        const cases: [Partial<LineRequest>, string][] = [
            [{payment: PAYMENT, ...REFUSED_TERMS}, "a refused payment names no payment: nothing settled"],
            [{endpoint: "", ...NO_TERMS}, "a refused payment names the exact http(s) URL that was called"],
            [{endpoint: "seller.example/api", ...NO_TERMS}, "a refused payment names the exact http(s) URL that was called"],
            [{...REFUSED_TERMS, payTo: TERMS.payTo}, "a refused payment names the payTo it was refused against as eip155:<chain>:0x…"],
            [{...REFUSED_TERMS, asset: ""}, "a refused payment names the asset it was refused against"],
            [{...REFUSED_TERMS, price: "0"}, "a refused payment names the price it was refused against, a positive integer in the asset's smallest unit"],
            [{...REFUSED_TERMS, termsAt: 0}, "a refused payment names when its terms were received"],
            [{...NO_TERMS, need: "OPENAI_API_KEY"}, "a need follows a missing-program or missing-key failure"],
            [{...NO_TERMS, version: `0x${"ab".repeat(32)}`}, "a version names a skill's directory, and an x402 endpoint has none"],
        ];
        for (const [over, reason] of cases) expect(await verdict(over)).toMatchObject({status: "malformed", reason});
        expect(await verdict({...NO_TERMS, outcome: "worked"})).toMatchObject({status: "malformed", reason: "a reason only follows a failure"});
    });
});

describe("a buyer's request, with no agent, still version 6 (task 163, ADR 0214)", () => {
    const BUYER = {agentRegistry: "", agentId: ""};

    it("names no agent, only beside a payment, and the signer is the agent field", async () => {
        const signed = await signLineRequest(request({...BUYER, outcome: "worked", reason: ""}), 13579, AGENT);
        expect(await verifyLineRequest(signed, NOW)).toEqual({status: "valid", address: AGENT.address});
        expect(isBuyerLineRequest(signed.request)).toBe(true);
        expect(isBuyerLineRequest(request())).toBe(false);
    });

    it("is about the payer's account on the network it paid on, in one spelling (ADR 0215)", () => {
        const lower = AGENT.address.toLowerCase();
        const label = buyerSubjectLabel("eip155:8453", lower);
        expect(label).toBe(`caip10:eip155:8453:${AGENT.address}`);
        expect(buyerOfSubjectLabel(label)).toEqual({network: "eip155:8453", payer: AGENT.address});
        for (const other of [`caip10:eip155:8453:${lower}`, `caip10:solana:x:${AGENT.address}`, "Agent 13579:9", null]) {
            expect(buyerOfSubjectLabel(other)).toBeNull();
        }
    });

    it("refuses half an agent reference, and a buyer's line with no payment", async () => {
        for (const over of [{agentRegistry: ""}, {agentId: ""}]) {
            expect(await verifyLineRequest(await signLineRequest(request(over), 13579, AGENT), NOW)).toEqual({
                status: "malformed",
                reason: "agent reference: both fields, or neither",
            });
        }
        const unpaid = request({...BUYER, ...SKILL_LINE, outcome: "worked", reason: ""});
        expect(await verifyLineRequest(await signLineRequest(unpaid, 13579, AGENT), NOW)).toEqual({
            status: "malformed",
            reason: "a line without an agent is a buyer's, and names the payment it stands on",
        });
        const refused = request({...BUYER, reason: "payment-refused", payment: "", ...NO_TERMS});
        expect((await verifyLineRequest(await signLineRequest(refused, 13579, AGENT), NOW)).status).toBe("malformed");
    });

    it("accepts an account's line with no payment only when asked to (mainnet, ADR 0232)", async () => {
        const unpaid = request({...BUYER, ...SKILL_LINE, outcome: "worked", reason: ""});
        const signed = await signLineRequest(unpaid, 1155, AGENT);
        expect(await verifyLineRequest(signed, NOW, {unpaidAccount: true})).toMatchObject({status: "valid", address: AGENT.address});
        expect((await verifyLineRequest(signed, NOW)).status).toBe("malformed");
        const refused = request({...BUYER, reason: "payment-refused", payment: "", ...NO_TERMS});
        expect((await verifyLineRequest(await signLineRequest(refused, 1155, AGENT), NOW, {unpaidAccount: true})).status).toBe("malformed");
    });
});
