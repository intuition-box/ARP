import {describe, expect, it} from "vitest";

import {
    after402Sentences,
    beforeCallSentences,
    endpointKeysIn,
    endpointSentence,
    lastCheckedPayee,
    payeeChangeSentence,
    payeeSentence,
    urlsIn,
    x402EndpointKey,
    x402EndpointPage,
    x402PayViewOf,
} from "../src/x402-at-pay.js";
import {InvalidToolUrlError, normaliseToolUrl} from "../src/declare/tool-thing.js";
import {X402_DEFAULT_NETWORKS} from "../src/arp/x402-networks.js";
import {assembleX402Feed, type X402RefusedRecord} from "../src/x402-feed.js";
import {x402Policy} from "../src/x402-payment.js";

/** Task 157, ADR `0209`: what the x402 feed says about an endpoint or a payee, at pay time. */

const SITE = "https://arp.intuition.box";
const ENDPOINT = "https://api.example.com/v1/quote?city=";
const OTHER = "https://api.other.io/q";
const P1 = "0x1111111111111111111111111111111111111111";
const P2 = "0x2222222222222222222222222222222222222222";

const record = (over: Record<string, unknown>) => ({
    endpoint_canonical: ENDPOINT,
    outcome: "worked",
    reason: null,
    payer: "0xA",
    pay_to: P1,
    payee_check: "live",
    payee_checked_at: "2026-12-01T10:00:00.000Z",
    ...over,
});

const FEED = {
    schema: "arp.x402-outcomes/5",
    generated_at: "2026-12-05T09:00:00.000Z",
    records: [
        record({}),
        record({payer: "0xB", outcome: "failed", reason: "no-delivery", payee_checked_at: "2026-12-03T08:00:00.000Z"}),
        record({payer: "0xa", payee_check: "unchecked", payee_checked_at: null, pay_to: P2}),
        record({endpoint_canonical: OTHER, payer: "0xC", payee_check: "probe", payee_checked_at: "2026-11-30T00:00:00.000Z"}),
        {endpoint_canonical: 7},
        null,
    ],
    by_endpoint: {
        [ENDPOINT]: {records: 2, worked: 1, failed: 1, no_delivery: 1, buyer_side: 0, payers: 2, unchecked: 1},
        [OTHER]: {records: 1, worked: 1, failed: 0, no_delivery: 0, buyer_side: 0, payers: 1, unchecked: 0, refused: 2},
        "https://bad": "not counts",
    },
};

const view = () => {
    const parsed = x402PayViewOf(FEED);
    if (parsed === null) throw new Error("a view");
    return parsed;
};

describe("x402EndpointKey and urlsIn", () => {
    it("reduces a URL as a line does: values out, then a tool atom's form", () => {
        expect(x402EndpointKey("http://www.api.example.com/v1/quote?city=paris#x")).toBe(ENDPOINT);
        expect(x402EndpointKey("https://api.example.com/user/me@mail.com/")).toBe("https://api.example.com/user/:id");
        expect(x402EndpointKey("https://u:p@api.example.com/")).toBeNull();
        expect(x402EndpointKey("ftp://api.example.com/")).toBeNull();
    });

    it("finds URLs in a command and in nested arguments, distinct, trimmed of a sentence's punctuation", () => {
        expect(urlsIn("curl -s 'https://a.io/x?k=1'; echo https://b.io/y.")).toEqual(["https://a.io/x?k=1", "https://b.io/y"]);
        expect(urlsIn({url: "https://a.io/x", deep: [{more: "see https://a.io/x, and http://c.io/z:"}], n: 3})).toEqual(["https://a.io/x", "http://c.io/z"]);
        expect(urlsIn({a: {b: {c: {d: {e: "https://too.deep/"}}}}})).toEqual([]);
        expect(urlsIn(Array.from({length: 30}, (_, at) => `https://h${at}.io/`))).toHaveLength(20);
        expect(urlsIn(Array.from({length: 30}, (_, at) => `https://h${at}.io/`).join(" "))).toHaveLength(20);
        expect(endpointKeysIn({one: "https://API.example.com/v1/quote?city=rome", two: "https://api.example.com/v1/quote?city=oslo", bad: "https://u:p@x.io/"})).toEqual([
            "https://api.example.com/v1/quote?city=",
        ]);
    });

    it("tool-thing still exports what moved to tool-url", () => {
        expect(normaliseToolUrl("www.a.io/")).toBe("https://a.io");
        expect(() => normaliseToolUrl(" ")).toThrow(InvalidToolUrlError);
    });
});

describe("x402PayViewOf", () => {
    it("reads schema 5 and 6, and refuses anything else", () => {
        expect(view().records).toHaveLength(4);
        expect(view().byEndpoint.size).toBe(2);
        expect(x402PayViewOf({...FEED, schema: "arp.x402-outcomes/6", by_payee: {}})?.records).toHaveLength(4);
        expect(x402PayViewOf({...FEED, schema: "arp.x402-outcomes/4"})).toBeNull();
        expect(x402PayViewOf({...FEED, records: {}})).toBeNull();
        expect(x402PayViewOf({...FEED, by_endpoint: []})).toBeNull();
        expect(x402PayViewOf("nope")).toBeNull();
        expect(x402PayViewOf({...FEED, generated_at: 1})?.generatedAt).toBe("an unknown date");
    });
});

describe("before the call", () => {
    it("states the feed's own counts, the payee last checked, and the page", () => {
        const line = endpointSentence(view(), ENDPOINT, SITE);
        expect(line).toBe(
            `ARP's x402 feed (built 2026-12-05T09:00:00.000Z) holds 2 paid records for ${ENDPOINT}: 1 worked, 1 failed, 1 no-delivery, 0 buyer-side, ` +
                `2 distinct paying addresses; 1 more whose payee no reading confirmed. The index last checked its payee as ${P1} on 2026-12-03 ` +
                `(a live read of its 402). Records: ${SITE}/x402?u=${encodeURIComponent(ENDPOINT)}`,
        );
        // A schema 7 count of none adds nothing to the sentence.
        const none = view();
        const counts = none.byEndpoint.get(ENDPOINT);
        if (counts === undefined) throw new Error("the fixture counts the endpoint");
        none.byEndpoint.set(ENDPOINT, {...counts, refused: 0});
        expect(endpointSentence(none, ENDPOINT, SITE)).not.toContain("refused");
    });

    it("names refused when the feed counts it, and the probe", () => {
        const line = endpointSentence(view(), OTHER, `${SITE}/`);
        expect(line).toContain("1 paid record for");
        expect(line).toContain("2 refused (the agent's word, no payment behind it), 1 distinct paying address.");
        expect(line).toContain("(ARP's probe)");
        expect(line).toContain(x402EndpointPage(SITE, OTHER));
    });

    it("counts a schema 7 feed's refused attempts, even for an endpoint with no paid record (task 158, ADR 0210)", () => {
        const refused: X402RefusedRecord = {
            endpoint: OTHER,
            endpoint_canonical: OTHER,
            outcome: "failed",
            reason: "payment-refused",
            domain: null,
            payment: null,
            network: null,
            pay_to: null,
            asset: null,
            price: null,
            terms_at: null,
            writer: P2,
            line_id: `0x${"01".repeat(32)}`,
            written_at: "2026-12-05T08:00:00.000Z",
            signed_request: null,
            signed_by_writer: false,
            payee_check: "unchecked",
            payee_checked_at: null,
        };
        const feed = assembleX402Feed({
            records: [],
            refused: [refused],
            generatedAt: "2026-12-05T09:00:00.000Z",
            trace: {chain: "eip155:13579", graphql: "https://testnet.intuition.sh/v1/graphql"},
            policy: x402Policy(X402_DEFAULT_NETWORKS),
            signedRequestsFrom: null,
            verifiedBy: null,
        });
        const parsed = x402PayViewOf(JSON.parse(JSON.stringify(feed)));
        expect(parsed).not.toBeNull();
        const line = parsed === null ? null : endpointSentence(parsed, OTHER, SITE);
        expect(line).toContain("holds 0 paid records for");
        expect(line).toContain("0 failed");
        expect(line).toContain("1 refused (the agent's word, no payment behind it)");
    });

    it("says no payee was confirmed when none was, and nothing for an endpoint with no record", () => {
        const only = x402PayViewOf({...FEED, records: [record({payee_check: "unchecked"})], by_endpoint: {[ENDPOINT]: {records: 0, unchecked: 1}}});
        expect(only === null ? null : endpointSentence(only, ENDPOINT, SITE)).toContain("No reading of its 402 confirmed a payee.");
        const empty = x402PayViewOf({...FEED, by_endpoint: {[ENDPOINT]: {records: 0, unchecked: 0}}});
        expect(empty === null ? "x" : endpointSentence(empty, ENDPOINT, SITE)).toBeNull();
        expect(endpointSentence(view(), "https://never.io", SITE)).toBeNull();
        expect(beforeCallSentences(view(), ["https://never.io", ENDPOINT, OTHER, ENDPOINT, OTHER], SITE)).toHaveLength(3);
        expect(beforeCallSentences(view(), ["https://never.io"], SITE)).toEqual([]);
    });
});

describe("after a 402", () => {
    it("the payee the index last checked, latest reading first", () => {
        expect(lastCheckedPayee(view(), ENDPOINT)).toEqual({payTo: P1, at: "2026-12-03T08:00:00.000Z", source: "live"});
        expect(lastCheckedPayee(view(), "https://never.io")).toBeNull();
    });

    it("facts about a payee, counted from the records", () => {
        expect(payeeSentence(view(), P1.toUpperCase().replace("0X", "0x"))).toBe(
            `ARP's x402 feed (built 2026-12-05T09:00:00.000Z) holds 3 paid records to ${P1}, across 2 endpoints: 2 worked, 1 failed, 3 distinct paying addresses.`,
        );
        expect(payeeSentence(view(), P2)).toContain("1 paid record to");
        expect(payeeSentence(view(), P2)).toContain("across 1 endpoint: 1 worked, 0 failed, 1 distinct paying address.");
        expect(payeeSentence(view(), "0x9")).toBeNull();
    });

    it("states a change of payee, and only the change", () => {
        expect(payeeChangeSentence(view(), ENDPOINT, [P2])).toBe(`The index last saw payee ${P1} for ${ENDPOINT} on 2026-12-03; this 402 asks for ${P2}.`);
        expect(payeeChangeSentence(view(), ENDPOINT, [P2, P1])).toBeNull();
        expect(payeeChangeSentence(view(), ENDPOINT, [])).toBeNull();
        expect(payeeChangeSentence(view(), "https://never.io", [P2])).toBeNull();
        const lines = after402Sentences(view(), ENDPOINT, [P2, P2.toUpperCase().replace("0X", "0x"), "0x9"]);
        expect(lines[0]).toContain("this 402 asks for");
        expect(lines).toHaveLength(2);
        expect(after402Sentences(view(), null, [P1])).toHaveLength(1);
        expect(after402Sentences(view(), ENDPOINT, ["0x9"])[0]).toContain("asks for 0x9");
    });
});
