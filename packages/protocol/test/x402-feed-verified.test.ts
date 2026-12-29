import {X402_LEVELS_BY_ID_QUERY, X402_PAYMENT_LEVELS_QUERY, X402_REASONS_QUERY, X402_REFUSED_LEVELS_QUERY, type GraphqlTransport} from "@arp-protocol/graphql";
import {getAddress, keccak256, pad, stringToBytes, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {signLineRequest, type LineRequest, type SignedLineRequest} from "../src/sponsor/line.js";
import {
    assembleX402Feed,
    buildX402Feed,
    x402RecordEndpoints,
    x402RecordOfRefusedLine,
    x402RecordOfSponsoredLine,
    x402RecordReason,
    type X402FeedRecord,
    type X402RefusedRecord,
} from "../src/x402-feed.js";
import {checkX402Payment, x402Policy} from "../src/x402-payment.js";
import {FIXTURE, PAYER, PAY_TO, recordedReads, TX, type Fixture} from "./x402-fixture.js";

/**
 * Task 154, ADR `0206`: the feed ARP's sponsoring service appends as it writes x402 lines, and a rebuild from the
 * chain filtered on the payment level's creator, give the same records. The chain below is what the service writes
 * for one line (form B, the payment level last), in the index's shape; the service's side is what it holds when it
 * writes: the request it verified, the transfer it read, its payee check, the level it created and that block's time.
 */
const id = (n: number) => `0x${n.toString(16).padStart(64, "0")}`;
const PRED = {paidWith: id(1), hasOutcome: id(2), because: id(3), inContextOf: id(4), uses: id(5)};
const SPONSOR = "0x77939a4c276f3e549276ceb3a09cda1ff58b7ec9";
const STRANGER = "0x4444444444444444444444444444444444444444";
const ENDPOINT = "https://api.example.com/x402/weather";
const CALLED = "http://www.api.example.com/x402/weather/";
// Fixed test key, generated for nothing and holding nothing.
const AGENT = privateKeyToAccount(`0x${"68".repeat(32)}`);
const WRITTEN = "2026-11-09T20:00:00.000";
const WRITTEN_AT = Date.parse(`${WRITTEN}Z`) / 1000;
const CHECKED_AT = 1_762_718_100;

type Row = {
    term_id: string;
    subject_id: string | null;
    predicate_id: string;
    creator_id: string;
    created_at: string;
    subject: {term_id: string; label: string | null} | null;
    object: {term_id: string; label: string | null; data?: string | null; value: {thing: {url: string} | null} | null};
    positions: {account_id: string}[];
};

/** The recorded settlement, its payer replaced by the test agent, so its key signed the request and made the payment. */
const PAID_BY_AGENT: Fixture = {
    ...FIXTURE,
    receipt: {
        ...FIXTURE.receipt,
        logs: FIXTURE.receipt.logs.map((log) => ({
            ...log,
            topics: log.topics.map((topic) => (topic.toLowerCase() === pad(PAYER.toLowerCase() as Hex) ? pad(AGENT.address.toLowerCase() as Hex) : topic)),
        })),
    },
};

const row = (term: number, subject: number | null, predicate: string, label: string, creator: string, extra: Partial<Row> = {}): Row => ({
    term_id: id(term),
    subject_id: subject === null ? null : id(subject),
    predicate_id: predicate,
    creator_id: getAddress(creator),
    created_at: WRITTEN,
    subject: null,
    object: {term_id: id(term + 1000), label, data: label, value: null},
    // The creator's opening position, and the agent's deposit on every level (`/line`).
    positions: [{account_id: getAddress(creator)}, {account_id: AGENT.address}],
    ...extra,
});

/** One line as the service writes it: uses → in context of `data` → outcome → because `reason`, paid with the payment. */
function chainLine(base: number, request: LineRequest, creator = SPONSOR): Row[] {
    const rows = [
        row(base + 1, base + 2, PRED.paidWith, `${request.payment} ${request.endpoint}`, creator),
        row(base + 2, base + 3, PRED.hasOutcome, request.outcome, SPONSOR),
        row(base + 3, base + 4, PRED.inContextOf, request.domain, SPONSOR),
        row(base + 4, null, PRED.uses, "weather", SPONSOR, {
            subject: {term_id: id(base + 900), label: "Agent 13579:9"},
            object: {term_id: id(base + 901), label: "weather", value: {thing: {url: ENDPOINT}}},
        }),
    ];
    return request.reason === "" ? rows : [...rows, row(base + 5, base + 2, PRED.because, request.reason, SPONSOR)];
}

function graph(rows: Row[]): GraphqlTransport {
    return {
        async request(query, variables) {
            const ids = new Set(((variables["ids"] as string[] | undefined) ?? []).map((value) => value.toLowerCase()));
            if (query === X402_PAYMENT_LEVELS_QUERY) {
                const offset = Number(variables["offset"]);
                return {triples: rows.filter((r) => r.predicate_id === PRED.paidWith).slice(offset, offset + Number(variables["limit"]))};
            }
            if (query === X402_LEVELS_BY_ID_QUERY) return {triples: rows.filter((r) => ids.has(r.term_id))};
            if (query === X402_REASONS_QUERY) return {triples: rows.filter((r) => r.predicate_id === PRED.because && r.subject_id !== null && ids.has(r.subject_id))};
            throw new Error("unexpected query");
        },
    };
}

const request = (over: Partial<LineRequest> = {}): LineRequest => ({
    agent: AGENT.address,
    agentRegistry: `eip155:13579:0x${"11".repeat(20)}`,
    agentId: "9",
    tool: id(901) as Hex,
    domain: "data",
    outcome: "worked",
    reason: "",
    payment: `eip155:8453/tx/${TX.toLowerCase()}`,
    endpoint: CALLED,
    need: "",
    payTo: PAY_TO,
    asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
    price: "20000",
    termsAt: 1_762_716_700,
    version: "",
    evidence: "",
    nonce: keccak256(stringToBytes("n")),
    expiresAt: 1_762_718_000,
    ...over,
});

const TRACE = {chain: "eip155:13579", graphql: "https://testnet.intuition.sh/v1/graphql"};
const policy = x402Policy(X402_DEFAULT_NETWORKS);

/** What the service appends for `signed`, written as payment level `lineId`: the same steps as `/line`. */
async function appended(signed: SignedLineRequest, lineId: Hex, backedBy?: "signature"): Promise<X402FeedRecord> {
    const checked = await checkX402Payment({
        ref: {network: "eip155:8453", txHash: TX},
        payers: [AGENT.address],
        policy,
        reads: recordedReads(PAID_BY_AGENT),
        terms: {network: "eip155:8453", asset: signed.request.asset, payTo: signed.request.payTo, amount: BigInt(signed.request.price)},
    });
    if (checked.status !== "paid") throw new Error(`the recorded payment does not check: ${checked.reason}`);
    const record = await x402RecordOfSponsoredLine({
        signed,
        toolUrl: ENDPOINT,
        transfer: checked.transfer,
        paidAt: checked.paidAt,
        writer: AGENT.address,
        lineId,
        writtenAt: WRITTEN_AT,
        payee: {check: "live", checkedAt: CHECKED_AT},
        ...(backedBy === undefined ? {} : {backedBy}),
    });
    if ("skip" in record) throw new Error(record.skip);
    return record;
}

/** The same lines, rebuilt from the chain with only the sponsor's payment levels. */
async function rebuilt(rows: Row[], kept: SignedLineRequest, extra: Partial<Parameters<typeof buildX402Feed>[0]> = {}) {
    return buildX402Feed({
        ...extra,
        transport: graph(rows),
        trace: TRACE,
        predicates: PRED,
        payers: [SPONSOR],
        policy,
        readsFor: () => recordedReads(PAID_BY_AGENT),
        signedRequests: {
            source: "https://sponsor.arp.intuition.box/line-request",
            read: async (payment) => (payment === kept.request.payment ? {...kept, payee_check: "live", payee_checked_at: CHECKED_AT} : null),
        },
        verifiers: [SPONSOR],
        generatedAt: "2026-12-05T00:00:00.000Z",
    });
}

describe("the sponsoring service's feed and a rebuild from the chain (task 154, ADR 0206)", () => {
    for (const over of [{}, {outcome: "failed", reason: "no-delivery"}, {outcome: "failed", reason: "proof-only"}] as const) {
        it(`give the same record and the same counts, ${over.reason ?? "worked"}`, async () => {
            const signed = await signLineRequest(request(over), 13579, AGENT);
            const record = await appended(signed, id(1) as Hex);
            const service = assembleX402Feed({
                records: [record],
                generatedAt: "2026-12-05T00:00:00.000Z",
                trace: TRACE,
                policy,
                signedRequestsFrom: "https://sponsor.arp.intuition.box/line-request",
                verifiedBy: [SPONSOR],
            });
            const chain = await rebuilt(chainLine(0, signed.request), signed);
            expect(chain.records).toEqual(service.records);
            expect(chain.by_endpoint).toEqual(service.by_endpoint);
            // Task 156, ADR 0208: and the same aggregate by payee.
            expect(chain.by_payee).toEqual(service.by_payee);
            expect(Object.keys(chain.by_payee)).toEqual([getAddress(PAY_TO)]);
            expect(chain.by_payee[getAddress(PAY_TO)]?.endpoints).toEqual([ENDPOINT]);
            expect(chain.verified_by).toEqual(service.verified_by);
            expect(record).toMatchObject({endpoint: CALLED, endpoint_canonical: ENDPOINT, payer: AGENT.address, signed_by_payer: true, payee_check: "live"});
        });
    }

    it("reads each endpoint's offers once, given every endpoint the feed keys (task 170, ADR 0219)", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        const asked: string[][] = [];
        const reading = {at: 1_765_000_000, offers: [{network: "eip155:8453", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", payTo: getAddress(PAY_TO), amount: "1000", scheme: "exact"}]};
        const chain = await rebuilt(chainLine(0, signed.request), signed, {
            offers: async (endpoints) => {
                asked.push([...endpoints]);
                return {byEndpoint: {[ENDPOINT]: reading}};
            },
        });
        expect(asked).toEqual([[ENDPOINT]]);
        expect(chain.by_endpoint[ENDPOINT]?.offers?.[0]).toMatchObject({recipient: getAddress(PAY_TO), offered: true, keyed: true, payers: 1});
    });

    it("leaves out a payment level anyone else created, even naming the same payment", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        const theirs = chainLine(100, signed.request, STRANGER);
        const chain = await rebuilt([...chainLine(0, signed.request), ...theirs], signed);
        expect(chain.records.map((r) => r.line_id)).toEqual([id(1)]);
        expect(chain.skipped.reasons).toEqual({"the payment level was not written by ARP's sponsoring service": 1});
        const alone = await rebuilt(theirs, signed);
        expect(alone.records).toEqual([]);
    });

    it("leaves out a level the index names no creator for", async () => {
        const signed = await signLineRequest(request(), 13579, AGENT);
        const rows = chainLine(0, signed.request).map((r) => (r.predicate_id === PRED.paidWith ? {...r, creator_id: null as unknown as string} : r)); // the index's null
        expect((await rebuilt(rows, signed)).records).toEqual([]);
    });

    it("keeps a private endpoint out on both sides", async () => {
        const signed = await signLineRequest(request({endpoint: "http://127.0.0.1:4021/x402"}), 13579, AGENT);
        const transfer = {asset: getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"), payer: AGENT.address, payTo: PAY_TO, amount: 20000n};
        const record = await x402RecordOfSponsoredLine({
            signed,
            toolUrl: "http://127.0.0.1:4021/x402",
            transfer,
            paidAt: 1,
            writer: AGENT.address,
            lineId: id(1) as Hex,
            writtenAt: 2,
            payee: {check: "unchecked", checkedAt: null},
        });
        expect(record).toEqual({skip: "the endpoint is a loopback or private address"});
        const named = await x402RecordOfSponsoredLine({signed: {...signed, request: {...signed.request, payment: ""}}, toolUrl: ENDPOINT, transfer, paidAt: 1, writer: AGENT.address, lineId: id(1) as Hex, writtenAt: 2, payee: {check: "unchecked", checkedAt: null}});
        expect(named).toEqual({skip: "the line names no payment"});
    });
});

describe("a buyer's line, backed by its signature, about its account (task 163, ADR 0214, ADR 0215)", () => {
    const ACCOUNT = `caip10:eip155:8453:${getAddress(AGENT.address)}`;
    /** As `/line` writes a buyer's: every position the service's own, the line about the payer's account atom. */
    const buyerChain = (request: LineRequest, subject: string = ACCOUNT) =>
        chainLine(0, request).map((r) => ({
            ...r,
            positions: [{account_id: getAddress(SPONSOR)}],
            ...(r.subject === null ? {} : {subject: {...r.subject, label: subject}}),
        }));
    const buyer = (over: Partial<LineRequest> = {}) => signLineRequest(request({agentRegistry: "", agentId: "", ...over}), 13579, AGENT);

    it("gives the same record on both sides, backed_by signature, its writer the payer", async () => {
        const signed = await buyer();
        const record = await appended(signed, id(1) as Hex, "signature");
        const service = assembleX402Feed({records: [record], generatedAt: "2026-12-05T00:00:00.000Z", trace: TRACE, policy, signedRequestsFrom: "https://sponsor.arp.intuition.box/line-request", verifiedBy: [SPONSOR]});
        const chain = await rebuilt(buyerChain(signed.request), signed);
        expect(chain.records).toEqual(service.records);
        expect(chain.by_endpoint).toEqual(service.by_endpoint);
        expect(record).toMatchObject({payer: AGENT.address, writer: AGENT.address, backed_by: "signature", signed_by_payer: true});
    });

    it("leaves it out when the kept request names an agent, or the line is about anything but the payer's account on the network it paid on", async () => {
        const skipped = "no wallet stands behind every level";
        const named = await signLineRequest(request(), 13579, AGENT);
        expect((await rebuilt(buyerChain(named.request), named)).skipped.reasons).toEqual({[skipped]: 1});
        const signed = await buyer();
        for (const subject of [
            `caip10:eip155:8453:${getAddress(STRANGER)}`,
            `caip10:eip155:1:${getAddress(AGENT.address)}`,
            `caip10:eip155:8453:${AGENT.address.toLowerCase()}`,
            "Agent 13579:9",
        ]) {
            expect((await rebuilt(buyerChain(signed.request, subject), signed)).skipped.reasons, subject).toEqual({[skipped]: 1});
        }
    });

    it("is still the buyer's when a stranger holds every level of it (task 219, ADR 0247)", async () => {
        // On 1155 one wallet takes a position on every new term within the block that creates it.
        const signed = await buyer();
        const held = buyerChain(signed.request).map((r) => ({...r, positions: [{account_id: getAddress(SPONSOR)}, {account_id: getAddress(STRANGER)}]}));
        const feed = await rebuilt(held, signed);
        expect(feed.records).toHaveLength(1);
        expect(feed.records[0]).toMatchObject({payer: AGENT.address, writer: AGENT.address, backed_by: "signature"});
    });

    it("the service keeps no signature-backed record whose payer did not sign its words", async () => {
        const signed = await buyer();
        const transfer = {asset: getAddress("0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"), payer: getAddress(STRANGER), payTo: PAY_TO, amount: 20000n};
        const record = await x402RecordOfSponsoredLine({signed, toolUrl: ENDPOINT, transfer, paidAt: 1, writer: getAddress(STRANGER), lineId: id(1) as Hex, writtenAt: 2, payee: {check: "live", checkedAt: 1}, backedBy: "signature"});
        expect(record).toEqual({skip: "a buyer's line whose payer did not sign it"});
    });
});

describe("a refused attempt, appended and rebuilt (task 158, ADR 0210)", () => {
    const REFUSED_ATOM = id(6);
    const REFUSED_TERMS = {payTo: `eip155:8453:${PAY_TO}`, asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", price: "20000", termsAt: 1_762_716_700};
    const refusal = (over: Partial<LineRequest> = {}) => request({outcome: "failed", reason: "payment-refused", payment: "", ...REFUSED_TERMS, ...over});

    /** One refused line as the service writes it: uses → in context of → failed → because payment-refused, no payment level. */
    function chainRefused(base: number, req: LineRequest, creator = SPONSOR): Row[] {
        return [
            row(base + 1, base + 2, PRED.because, "payment-refused", creator, {object: {term_id: REFUSED_ATOM, label: "payment-refused", data: "payment-refused", value: null}}),
            row(base + 2, base + 3, PRED.hasOutcome, "failed", SPONSOR),
            row(base + 3, base + 4, PRED.inContextOf, req.domain, SPONSOR),
            row(base + 4, null, PRED.uses, "weather", SPONSOR, {
                subject: {term_id: id(base + 900), label: "Agent 13579:9"},
                object: {term_id: id(base + 901), label: "weather", value: {thing: {url: ENDPOINT}}},
            }),
        ];
    }

    function refusedGraph(rows: Row[]): GraphqlTransport {
        const paid = graph(rows);
        return {
            async request(query, variables) {
                if (query === X402_REFUSED_LEVELS_QUERY) {
                    const offset = Number(variables["offset"]);
                    const found = rows.filter((r) => r.predicate_id === variables["because"] && r.object.term_id === variables["refused"]);
                    return {triples: found.slice(offset, offset + Number(variables["limit"]))};
                }
                return paid.request(query, variables);
            },
        };
    }

    async function rebuiltRefused(rows: Row[], kept: Record<string, SignedLineRequest>, over: Partial<Parameters<typeof buildX402Feed>[0]> = {}) {
        return buildX402Feed({
            transport: refusedGraph(rows),
            trace: TRACE,
            predicates: PRED,
            payers: [SPONSOR],
            policy,
            readsFor: () => recordedReads(PAID_BY_AGENT),
            signedRequests: {
                source: "https://sponsor.arp.intuition.box/line-request",
                read: async () => null,
                readRefused: async (lineId) => (kept[lineId] === undefined ? null : {...kept[lineId], payee_check: "probe", payee_checked_at: CHECKED_AT}),
            },
            verifiers: [SPONSOR],
            refusedReason: REFUSED_ATOM,
            generatedAt: "2026-12-05T00:00:00.000Z",
            ...over,
        });
    }

    const serviceFeed = (refused: X402RefusedRecord[]) =>
        assembleX402Feed({
            records: [],
            refused,
            generatedAt: "2026-12-05T00:00:00.000Z",
            trace: TRACE,
            policy,
            signedRequestsFrom: "https://sponsor.arp.intuition.box/line-request",
            verifiedBy: [SPONSOR],
        });

    async function appendedRefused(signed: SignedLineRequest, lineId: Hex, check: "probe" | "unchecked" = "probe"): Promise<X402RefusedRecord> {
        const record = await x402RecordOfRefusedLine({
            signed,
            toolUrl: ENDPOINT,
            writer: AGENT.address,
            lineId,
            writtenAt: WRITTEN_AT,
            payee: check === "probe" ? {check, checkedAt: CHECKED_AT} : {check, checkedAt: null},
        });
        if ("skip" in record) throw new Error(record.skip);
        return record;
    }

    it("gives the same refused record, by_endpoint and by_payee, counted in refused and nowhere else", async () => {
        const signed = await signLineRequest(refusal(), 13579, AGENT);
        const record = await appendedRefused(signed, id(1) as Hex);
        const service = serviceFeed([record]);
        const chain = await rebuiltRefused(chainRefused(0, signed.request), {[id(1)]: signed});
        expect(chain.refused_records).toEqual(service.refused_records);
        expect(chain.records).toEqual([]);
        expect(chain.by_endpoint).toEqual(service.by_endpoint);
        expect(chain.by_payee).toEqual(service.by_payee);
        expect(chain.by_endpoint[ENDPOINT]).toEqual({records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 0, refused: 1, funding: null, funding_unread: "not read by this build", offers: null, offers_read_at: null, offers_unread: "not read by this build", declared: null});
        expect(chain.by_payee[getAddress(PAY_TO)]).toEqual({records: 0, worked: 0, failed: 0, no_delivery: 0, buyer_side: 0, payers: 0, unchecked: 0, refused: 1, funding: null, funding_unread: "not read by this build", endpoints: [ENDPOINT]});
        expect(record).toMatchObject({
            endpoint: CALLED,
            endpoint_canonical: ENDPOINT,
            payment: null,
            network: "eip155:8453",
            pay_to: getAddress(PAY_TO),
            price: "20000",
            terms_at: new Date(REFUSED_TERMS.termsAt * 1000).toISOString(),
            writer: AGENT.address,
            signed_by_writer: true,
            payee_check: "probe",
        });
    });

    it("a refused attempt with no terms is listed by endpoint only, unchecked, and not in the test feed", async () => {
        const signed = await signLineRequest(refusal({payTo: "", asset: "", price: "", termsAt: 0}), 13579, AGENT);
        const record = await appendedRefused(signed, id(1) as Hex, "unchecked");
        const chain = await rebuiltRefused(chainRefused(0, signed.request), {[id(1)]: signed});
        expect(chain.refused_records).toEqual(serviceFeed([record]).refused_records);
        expect(record).toMatchObject({network: null, pay_to: null, payee_check: "unchecked", signed_by_writer: true});
        expect(chain.by_endpoint[ENDPOINT]?.refused).toBe(1);
        expect(chain.by_payee).toEqual({});
        const test = await rebuiltRefused(chainRefused(0, signed.request), {[id(1)]: signed}, {listRefusedWithoutTerms: false});
        expect(test.refused_records).toEqual([]);
        expect(test.skipped.reasons).toEqual({"refused attempt: it names no network": 1});
    });

    it("an unchecked payee is not counted by payee, and a network the feed does not read is left out", async () => {
        const signed = await signLineRequest(refusal(), 13579, AGENT);
        expect(serviceFeed([await appendedRefused(signed, id(1) as Hex, "unchecked")]).by_payee).toEqual({});
        const sepolia = await signLineRequest(refusal({payTo: `eip155:84532:${PAY_TO}`}), 13579, AGENT);
        const chain = await rebuiltRefused(chainRefused(0, sepolia.request), {[id(1)]: sepolia});
        expect(chain.refused_records).toEqual([]);
        expect(chain.skipped.reasons).toEqual({"refused attempt: network eip155:84532 is not read": 1});
    });

    it("leaves out a reason level anyone else created, one not on a failure, and ignores a request another wallet signed", async () => {
        const signed = await signLineRequest(refusal(), 13579, AGENT);
        const theirs = await rebuiltRefused(chainRefused(0, signed.request, STRANGER), {[id(1)]: signed});
        expect(theirs.refused_records).toEqual([]);
        expect(theirs.skipped.reasons).toEqual({"refused attempt: the reason level was not written by ARP's sponsoring service": 1});
        const worked = chainRefused(0, signed.request).map((r) => (r.predicate_id === PRED.hasOutcome ? {...r, object: {...r.object, label: "worked"}} : r));
        expect((await rebuiltRefused(worked, {})).skipped.reasons).toEqual({"refused attempt: the reason is not on a failure": 1});
        const stranger = privateKeyToAccount(`0x${"69".repeat(32)}`);
        const notTheirs = await signLineRequest(refusal({agent: stranger.address}), 13579, stranger);
        const chain = await rebuiltRefused(chainRefused(0, signed.request), {[id(1)]: notTheirs});
        expect(chain.refused_records[0]).toMatchObject({endpoint: null, network: null, signed_request: null, signed_by_writer: false, payee_check: "unchecked"});
        expect(await x402RecordOfRefusedLine({signed: await signLineRequest(request(), 13579, AGENT), toolUrl: ENDPOINT, writer: AGENT.address, lineId: id(1) as Hex, writtenAt: 1, payee: {check: "unchecked", checkedAt: null}})).toEqual({
            skip: "the line is not a refused attempt",
        });
    });
});

describe("x402RecordReason", () => {
    it("takes the signed reason when the chain holds it, none when the request names none, the chain's otherwise", () => {
        expect(x402RecordReason("no-delivery", ["no-delivery", "timed-out"], "no-delivery,timed-out")).toBe("no-delivery");
        expect(x402RecordReason("", ["timed-out"], "timed-out")).toBeNull();
        expect(x402RecordReason("proof-only", ["timed-out"], "timed-out")).toBe("timed-out");
        expect(x402RecordReason(null, ["timed-out"], "timed-out")).toBe("timed-out");
    });
});

describe("x402RecordEndpoints", () => {
    it("refuses a URL with credentials and one that no longer reduces to the tool's", () => {
        expect(x402RecordEndpoints("https://user:pw@api.example.com/x402/weather", ENDPOINT)).toEqual({skip: "the URL carries credentials or has no redacted form"});
        expect(x402RecordEndpoints(null, ENDPOINT)).toEqual({endpoint: null, endpoint_canonical: ENDPOINT});
    });
});
