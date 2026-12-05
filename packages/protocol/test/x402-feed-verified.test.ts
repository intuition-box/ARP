import {X402_LEVELS_BY_ID_QUERY, X402_PAYMENT_LEVELS_QUERY, X402_REASONS_QUERY, type GraphqlTransport} from "@arp-protocol/graphql";
import {getAddress, keccak256, pad, stringToBytes, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {describe, expect, it} from "vitest";

import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {signLineRequest, type LineRequest, type SignedLineRequest} from "../src/sponsor/line.js";
import {
    assembleX402Feed,
    buildX402Feed,
    x402RecordEndpoints,
    x402RecordOfSponsoredLine,
    x402RecordReason,
    type X402FeedRecord,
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
async function appended(signed: SignedLineRequest, lineId: Hex): Promise<X402FeedRecord> {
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
    });
    if ("skip" in record) throw new Error(record.skip);
    return record;
}

/** The same lines, rebuilt from the chain with only the sponsor's payment levels. */
async function rebuilt(rows: Row[], kept: SignedLineRequest) {
    return buildX402Feed({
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
