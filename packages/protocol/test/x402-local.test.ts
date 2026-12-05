import {describe, expect, it} from "vitest";

import {
    decideX402,
    parseX402Answers,
    parseX402Calls,
    suggestedOutcome,
    termsForPaidCall,
    termsForRefusedCall,
    x402AnswersIn,
    x402CallKey,
    type X402Answer,
    type X402CallRow,
    x402GrantKey,
    x402ProposalText,
} from "../src/x402-local.js";

/** Task 154, ADR `0206`: the local record of a paid x402 call and the line it may become. */

const TX = `0x${"cd".repeat(32)}`;
const TX2 = `0x${"ef".repeat(32)}`;
const OFFER = {network: "eip155:8453", asset: "0xA5", payTo: "0xP1", amount: "1000"};

const row = (over: Partial<X402CallRow> = {}): X402CallRow => ({
    at: "2026-12-05T10:00:00.000Z",
    session: "s1",
    call: "c1",
    via: "mcp",
    tool: "weather",
    endpoint: "https://api.example.com/weather?city=",
    outcome: "paid_worked",
    startedAt: 1_780_000_000,
    settlement: {network: "eip155:8453", transaction: TX, payer: "0xPAYER"},
    offers: [],
    terms: {payTo: "0xP1", asset: "0xA5", price: "1000", termsAt: 1_780_000_000, from: "same-call"},
    termsMissing: null,
    ...over,
});

describe("suggestedOutcome", () => {
    it("proposes worked for content back, the failure's first reason otherwise", () => {
        expect(suggestedOutcome("paid_worked")).toEqual({outcome: "worked", reason: null});
        expect(suggestedOutcome("paid_proof_only")).toEqual({outcome: "failed", reason: "proof-only"});
        expect(suggestedOutcome("paid_no_delivery")).toEqual({outcome: "failed", reason: "no-delivery"});
    });
});

describe("x402AnswersIn", () => {
    const proposed = new Map([
        [TX, "paid_worked" as const],
        [TX2, "paid_no_delivery" as const],
    ]);
    it("reads worked, failed with an allowed reason and no, for proposed transactions only", () => {
        const text = [`arp-x402: ${TX.toUpperCase().replace("0X", "0x")} worked`, `- arp-x402: ${TX2} failed no-delivery.`, `arp-x402: 0x${"11".repeat(32)} worked`].join("\n");
        expect([...x402AnswersIn(text, proposed)]).toEqual([
            [TX, {answer: "worked", reason: null}],
            [TX2, {answer: "failed", reason: "no-delivery"}],
        ]);
        expect([...x402AnswersIn(`arp-x402: ${TX} no`, proposed)]).toEqual([[TX, {answer: "no", reason: null}]]);
    });
    it("refuses a failure with no reason or one the call cannot have, and keeps the first answer", () => {
        expect(x402AnswersIn(`arp-x402: ${TX} failed`, proposed).size).toBe(0);
        expect(x402AnswersIn(`arp-x402: ${TX2} failed proof-only`, proposed).size).toBe(0);
        expect(x402AnswersIn(`arp-x402: ${TX} worked extra`, proposed).size).toBe(0);
        expect(x402AnswersIn(`arp-x402: ${TX} no reason`, proposed).size).toBe(0);
        const twice = x402AnswersIn(`arp-x402: ${TX} worked\narp-x402: ${TX} no`, proposed);
        expect(twice.get(TX)).toEqual({answer: "worked", reason: null});
        expect(x402AnswersIn(`arp-x402: ${TX} failed no-delivery`, new Map([[TX, "payment_required" as const]])).size).toBe(0);
    });
});

describe("parseX402Calls and parseX402Answers", () => {
    it("read their own rows and skip what does not parse", () => {
        const text = [JSON.stringify(row()), "{half", JSON.stringify({outcome: "ok", at: "x"}), JSON.stringify({outcome: "paid_worked"}), ""].join("\n");
        expect(parseX402Calls(text)).toEqual([row()]);
        const odd = parseX402Calls(JSON.stringify({...row(), via: "bash", tool: 3, settlement: {network: "n", transaction: "0x12"}, terms: {payTo: "x"}, startedAt: "no"}))[0];
        expect(odd).toMatchObject({via: "bash", tool: "", settlement: null, terms: null, startedAt: null});
        expect(parseX402Calls(JSON.stringify({...row(), terms: {...row().terms, from: "guess"}, offers: [OFFER, {network: 1}, 3], settlement: null}))[0]).toMatchObject({
            terms: null,
            offers: [OFFER],
            settlement: null,
        });
        expect(parseX402Calls(JSON.stringify({...row(), offers: "none", terms: 3}))[0]).toMatchObject({offers: [], terms: null});
        const answers = [
            JSON.stringify({at: "a", session: "s1", tx: TX.toUpperCase().replace("0X", "0x"), answer: "failed", reason: "no-delivery"}),
            JSON.stringify({at: "a", session: "s1", tx: TX, answer: "worked"}),
            JSON.stringify({at: "a", session: "s1", tx: "0x1", answer: "worked"}),
            JSON.stringify({at: "a", session: "s1", tx: TX, answer: "maybe"}),
            "{",
            "",
        ].join("\n");
        expect(parseX402Answers(answers)).toEqual([
            {at: "a", session: "s1", tx: TX, answer: "failed", reason: "no-delivery"},
            {at: "a", session: "s1", tx: TX, answer: "worked", reason: null},
        ]);
    });
});

describe("termsForPaidCall", () => {
    const base = {network: "eip155:8453", startedAt: 100, session: "s1", endpoint: "https://e/x", now: 1_780_000_100};
    it("takes the cheapest offer of the call's own 402 on the settlement's network", () => {
        const found = termsForPaidCall({...base, offers: [OFFER, {...OFFER, amount: "900"}, {...OFFER, network: "eip155:1", payTo: "0xOTHER"}], earlier: []});
        expect(found).toEqual({terms: {payTo: "0xP1", asset: "0xA5", price: "900", termsAt: 100, from: "same-call"}});
    });
    it("does not choose between two payees", () => {
        expect(termsForPaidCall({...base, offers: [OFFER, {...OFFER, payTo: "0xP2"}], earlier: []})).toMatchObject({missing: expect.stringContaining("several")});
    });
    it("takes the 402 of the call before it, same session and endpoint, within ten minutes", () => {
        const before = row({outcome: "payment_required", at: new Date((base.now - 60) * 1000).toISOString(), endpoint: base.endpoint, offers: [OFFER], settlement: null});
        expect(termsForPaidCall({...base, offers: [], earlier: [before]})).toEqual({
            terms: {payTo: "0xP1", asset: "0xA5", price: "1000", termsAt: base.now - 60, from: "earlier-402"},
        });
        const old = {...before, at: new Date((base.now - 700) * 1000).toISOString()};
        expect(termsForPaidCall({...base, offers: [], earlier: [old]})).toMatchObject({missing: expect.stringContaining("no 402")});
        const two = {...before, offers: [OFFER, {...OFFER, payTo: "0xP2"}]};
        expect(termsForPaidCall({...base, offers: [], earlier: [two]})).toMatchObject({missing: expect.stringContaining("before it")});
        expect(termsForPaidCall({...base, startedAt: null, offers: [OFFER], earlier: [before]})).toMatchObject({terms: {from: "earlier-402"}});
    });
});

describe("x402ProposalText", () => {
    it("shows what would be public, the wallet, and the closed answers", () => {
        const text = x402ProposalText(row(), "undecided", "QUESTION");
        expect(text).toContain("https://api.example.com/weather?city= worked, paid with eip155:8453/tx/");
        expect(text).toContain("payer 0xPAYER");
        expect(text).toContain("paying wallet becomes public");
        expect(text).toContain("QUESTION");
        expect(text).toContain(`\`arp-x402: ${TX} worked\`, \`arp-x402: ${TX} failed no-delivery\``);
        expect(x402ProposalText(row(), "always")).toContain('("always")');
    });
    it("names what is missing, and proposes the failure a paid failure is", () => {
        const text = x402ProposalText(row({outcome: "paid_no_delivery", endpoint: null, terms: null, termsMissing: "no 402", settlement: {network: "eip155:8453", transaction: TX, payer: null}}), "always");
        expect(text).toContain("failed (no-delivery)");
        expect(text).toContain("--tool <url>");
        expect(text).toContain("not seen (no 402)");
        expect(text).not.toContain(`${TX} worked`);
        expect(x402ProposalText(row({terms: null}), "always")).toContain("(unknown)");
    });
    it("under off sends nothing and names the command; without a settlement there is nothing to propose", () => {
        expect(x402ProposalText(row(), "off")).toContain(`arp line --x402 ${TX}`);
        expect(x402ProposalText(row({settlement: null}), "always")).toBeNull();
        expect(x402ProposalText(row({outcome: "payment_required"}), "always")).toBeNull();
    });
});

describe("decideX402", () => {
    const answer = (over: Partial<{at: string; session: string; tx: string; answer: "worked" | "failed" | "no"; reason: string | null}> = {}) => ({
        at: "2026-12-05T11:00:00.000Z",
        session: "s1",
        tx: TX,
        answer: "worked" as const,
        reason: null,
        ...over,
    });
    const calls = [row(), row({settlement: {network: "eip155:8453", transaction: TX2, payer: null}, session: "s2"}), row({outcome: "payment_required", settlement: null})];
    it("under always sends the answered calls since the choice", () => {
        const pending = decideX402({calls, answers: [answer(), answer({tx: TX2, session: "s2", at: "2026-12-01T00:00:00.000Z"})], on: true, since: "2026-12-05T00:00:00.000Z", grants: [], sent: new Set()});
        expect(pending.map((one) => one.answer.tx)).toEqual([TX]);
        expect(decideX402({calls, answers: [answer(), answer({tx: TX2})], on: true, since: null, grants: [], sent: new Set()})).toHaveLength(2);
    });
    it("otherwise only a call granted once, and never a declined, sent or unknown one", () => {
        expect(decideX402({calls, answers: [answer()], on: false, since: null, grants: [], sent: new Set()})).toEqual([]);
        expect(decideX402({calls, answers: [answer()], on: false, since: null, grants: [{session: "s1", skill: x402GrantKey(TX)}], sent: new Set()})).toHaveLength(1);
        expect(decideX402({calls, answers: [answer(), answer({answer: "no"})], on: true, since: null, grants: [], sent: new Set()})).toEqual([]);
        expect(decideX402({calls, answers: [answer()], on: true, since: null, grants: [], sent: new Set([TX])})).toEqual([]);
        expect(decideX402({calls, answers: [answer({tx: `0x${"99".repeat(32)}`})], on: true, since: null, grants: [], sent: new Set()})).toEqual([]);
        expect(decideX402({calls, answers: [answer(), answer({answer: "failed", reason: "no-delivery"})], on: true, since: null, grants: [], sent: new Set()})[0]?.answer.answer).toBe("worked");
    });
});

describe("a refused payment (task 158, ADR 0210)", () => {
    const refused = (over: Partial<X402CallRow> = {}) =>
        row({
            outcome: "payment_refused",
            call: "toolu_01ABC",
            settlement: null,
            terms: {payTo: "0xP1", asset: "0xA5", price: "1000", termsAt: 1_780_000_000, from: "same-call", network: "eip155:8453"},
            ...over,
        });

    it("is keyed by its call id, in lower case; a paid call by its transaction; any other by nothing", () => {
        expect(x402CallKey(refused())).toBe("refused:toolu_01abc");
        expect(x402CallKey(row())).toBe(TX);
        expect(x402CallKey(refused({call: null}))).toBeNull();
        expect(x402CallKey(refused({call: "a b"}))).toBeNull();
        expect(x402CallKey(row({outcome: "payment_required", settlement: null}))).toBeNull();
        expect(suggestedOutcome("payment_refused")).toEqual({outcome: "failed", reason: "payment-refused"});
    });

    it("reads refused and no for a refused call, never worked or failed, and refused never for a paid one", () => {
        const proposed = new Map([
            ["refused:toolu_01abc", "payment_refused" as const],
            [TX, "paid_worked" as const],
        ]);
        const text = ["arp-x402: toolu_01ABC worked", "arp-x402: toolu_01ABC refused", `arp-x402: ${TX} refused`, "arp-x402: toolu_other refused"].join("\n");
        expect([...x402AnswersIn(text, proposed)]).toEqual([["refused:toolu_01abc", {answer: "refused", reason: null}]]);
        expect([...x402AnswersIn("arp-x402: toolu_01abc no", proposed)]).toEqual([["refused:toolu_01abc", {answer: "no", reason: null}]]);
    });

    it("keeps a refused answer and a refused key in the answers file, and a row's terms with their network", () => {
        const answers = parseX402Answers(
            [
                JSON.stringify({at: "a", session: "s1", tx: "refused:toolu_01abc", answer: "refused", reason: null}),
                JSON.stringify({at: "a", session: "s1", tx: "refused:x", answer: "refused", reason: null}),
            ].join("\n"),
        );
        expect(answers.map((one) => [one.tx, one.answer])).toEqual([["refused:toolu_01abc", "refused"]]);
        const [kept] = parseX402Calls(JSON.stringify(refused()));
        expect(kept?.terms?.network).toBe("eip155:8453");
    });

    it("takes the terms on the network the refusal names, or the 402's only one, or says why none", () => {
        const base = {startedAt: 1_780_000_000, earlier: [], session: "s1", endpoint: "https://a.io/x", now: 1_780_000_100};
        expect(termsForRefusedCall({...base, offers: [OFFER], refusedOn: null})).toEqual({
            terms: {payTo: "0xP1", asset: "0xA5", price: "1000", termsAt: 1_780_000_000, from: "same-call", network: "eip155:8453"},
        });
        const two = [OFFER, {...OFFER, network: "eip155:84532"}];
        expect(termsForRefusedCall({...base, offers: two, refusedOn: null})).toEqual({missing: "the 402 offered 2 networks and the refusal named none"});
        expect(termsForRefusedCall({...base, offers: two, refusedOn: "eip155:84532"})).toMatchObject({terms: {network: "eip155:84532"}});
        expect(termsForRefusedCall({...base, offers: [], refusedOn: null})).toEqual({missing: "no 402 was seen in this call or the one before it"});
        expect(termsForRefusedCall({...base, offers: [], refusedOn: "eip155:8453"})).toEqual({missing: "no 402 was seen in this call or the one before it"});
        const earlier = [row({outcome: "payment_required", settlement: null, offers: [OFFER], endpoint: "https://a.io/x", at: "2026-12-05T10:00:00.000Z"})];
        const now = Math.floor(Date.parse("2026-12-05T10:01:00.000Z") / 1000);
        expect(termsForRefusedCall({...base, earlier, now, offers: [], refusedOn: null})).toMatchObject({terms: {from: "earlier-402", network: "eip155:8453"}});
    });

    it("proposes the line with no payment, under each sharing choice, and nothing without a call id", () => {
        const always = x402ProposalText(refused(), "always");
        expect(always).toContain("arp-x402: toolu_01ABC refused");
        expect(always).toContain("refused against 0xP1 on eip155:8453, 1000 of 0xA5");
        expect(always).toContain("no payment backs it");
        expect(always).toContain('Sharing is on here ("always")');
        const asked = x402ProposalText(refused({terms: null, termsMissing: "no 402 was seen", endpoint: null}), "undecided", "ASK ONCE");
        expect(asked).toContain("ASK ONCE");
        expect(asked).toContain("the 402's terms were not seen (no 402 was seen), so the line names none");
        expect(asked).toContain("arp line --x402 toolu_01ABC --tool <url>");
        expect(x402ProposalText(refused({terms: null, termsMissing: null}), "undecided")).toContain("(unknown)");
        expect(x402ProposalText(refused(), "off")).toContain("arp line --x402 toolu_01ABC");
        expect(x402ProposalText(refused({call: null}), "always")).toBeNull();
    });

    it("decides a refused call by its key, as a paid one, and a no withdraws it", () => {
        const answers: X402Answer[] = [{at: "2026-12-05T10:00:00.000Z", session: "s1", tx: "refused:toolu_01abc", answer: "refused", reason: null}];
        const pending = decideX402({calls: [refused()], answers, on: true, since: null, grants: [], sent: new Set()});
        expect(pending.map((one) => one.row.call)).toEqual(["toolu_01ABC"]);
        const once = decideX402({calls: [refused()], answers, on: false, since: null, grants: [{session: "s1", skill: x402GrantKey("refused:toolu_01abc")}], sent: new Set()});
        expect(once).toHaveLength(1);
        const no: X402Answer[] = [...answers, {at: "2026-12-05T10:05:00.000Z", session: "s1", tx: "refused:toolu_01abc", answer: "no", reason: null}];
        // A "no" at any time withdraws it.
        expect(decideX402({calls: [refused()], answers: no, on: true, since: null, grants: [], sent: new Set()})).toEqual([]);
        expect(decideX402({calls: [refused()], answers, on: true, since: null, grants: [], sent: new Set(["refused:toolu_01abc"])})).toEqual([]);
    });
});
