/**
 * A paid x402 call, as the runtime hook keeps it on this machine, and the line it can become (task 154, ADR `0206`).
 *
 * The hook sees a settlement in a tool's result (`apps/hook/src/classify.ts`) and keeps, in `<arpHome>/x402-calls.jsonl`,
 * what a line about it needs: the endpoint with its values removed, the settlement's network and transaction, and the
 * `402` terms it paid against when it saw them. It asks the model to propose the line to the person, who answers with
 * the sharing choice already on this machine ("yes, this once", "always", "no", ADR `0191`, `0203`); the model writes
 * one closed line back, `arp-x402: <tx> worked|failed <reason>|no`, read on `Stop` into `x402-answers.jsonl`. `arp share
 * send` writes what the choice allows, through the same path as `arp line`, every field filled from these two files.
 *
 * **Pure and dependency-free**, so the hook imports it by path (ADR `0145`). Nothing here reaches a network.
 */

/** The hook's x402 outcomes. `paid_worked` is a settlement with content back: the hook does not judge the content. */
export const X402_CALL_OUTCOMES = ["payment_required", "payment_refused", "paid_worked", "paid_proof_only", "paid_no_delivery"] as const;
export type X402CallOutcome = (typeof X402_CALL_OUTCOMES)[number];

/** The outcomes a line can be written about: a settlement, with its transaction. */
export const X402_PAID_OUTCOMES: ReadonlySet<X402CallOutcome> = new Set(["paid_worked", "paid_proof_only", "paid_no_delivery"]);

/** One offer of the `402`, as `x402-terms.ts` reads it. */
export type X402LocalOffer = {network: string; asset: string; payTo: string; amount: string};

/**
 * The terms a line signs (ADR `0189`), and where they came from:
 *
 * | from | what it is |
 * | --- | --- |
 * | `same-call` | the `402` was in this call's own result; `termsAt` is when the call started, the `402` came inside it |
 * | `earlier-402` | the `402` was the previous call to the same endpoint, recorded `payment_required`; `termsAt` is that call's time |
 */
export type X402LocalTerms = {payTo: string; asset: string; price: string; termsAt: number; from: "same-call" | "earlier-402"};

export type X402CallRow = {
    at: string;
    session: string | null;
    /** The runtime's id for the call. */
    call: string | null;
    via: "mcp" | "bash";
    /** The MCP server's name, or `Bash`. */
    tool: string;
    /** The URL paid with its values removed, as `arp line` signs it, or `null` when the call did not name one. */
    endpoint: string | null;
    outcome: X402CallOutcome;
    /** When the call started, unix seconds: its end less the duration the runtime measured. */
    startedAt: number | null;
    settlement: {network: string; transaction: string; payer: string | null} | null;
    /** The `402`'s EVM offers seen in this call. Kept on a `payment_required` row, for the paid call after it. */
    offers: X402LocalOffer[];
    terms: X402LocalTerms | null;
    /** Why `terms` is `null`, in words, when the call settled. */
    termsMissing: string | null;
};

/** The model's word, as it wrote it back: `worked`, `failed` with a closed reason, or `no` when the person declined. */
export type X402Answer = {at: string; session: string; tx: string; answer: "worked" | "failed" | "no"; reason: string | null};

/** The reasons a failure may give, per what the hook saw (ADR `0205`): only the ones about a paid call. */
export const X402_FAILURE_REASONS: Readonly<Record<"paid_worked" | "paid_proof_only" | "paid_no_delivery", readonly string[]>> = {
    // Content came back: the model may judge it useless (`no-delivery`), or the result lost on the buyer's side.
    paid_worked: ["no-delivery", "proof-only"],
    paid_proof_only: ["proof-only", "no-delivery", "timed-out"],
    paid_no_delivery: ["no-delivery"],
};

/** What the hook proposes before the model's word: worked for content back, the failure's first reason otherwise. */
export function suggestedOutcome(outcome: X402CallOutcome): {outcome: "worked" | "failed"; reason: string | null} {
    if (outcome === "paid_proof_only") return {outcome: "failed", reason: "proof-only"};
    if (outcome === "paid_no_delivery") return {outcome: "failed", reason: "no-delivery"};
    return {outcome: "worked", reason: null};
}

const TX = /^0x[0-9a-fA-F]{64}$/;
const ANSWER = /^[\s>*`-]*arp-x402:\s*(0x[0-9a-fA-F]{64})\s+(worked|failed|no)(?:\s+([a-z-]+))?[\s.`*]*$/gim;

/**
 * The answers in the model's last message, for the transactions proposed and no other. The first answer for a
 * transaction wins; a `failed` with no reason, or one its call could not have, is no answer.
 */
export function x402AnswersIn(text: string, proposed: ReadonlyMap<string, X402CallOutcome>): Map<string, Pick<X402Answer, "answer" | "reason">> {
    const found = new Map<string, Pick<X402Answer, "answer" | "reason">>();
    for (const match of text.matchAll(ANSWER)) {
        const tx = match[1]?.toLowerCase() ?? "";
        const word = match[2]?.toLowerCase();
        const reason = match[3]?.toLowerCase() ?? null;
        const outcome = proposed.get(tx);
        if (outcome === undefined || found.has(tx)) continue;
        if (word === "worked" && reason === null) found.set(tx, {answer: "worked", reason: null});
        else if (word === "no" && reason === null) found.set(tx, {answer: "no", reason: null});
        else if (word === "failed" && reason !== null && outcome !== "payment_required" && outcome !== "payment_refused" && X402_FAILURE_REASONS[outcome].includes(reason)) {
            found.set(tx, {answer: "failed", reason});
        }
    }
    return found;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const str = (value: unknown): string | null => (typeof value === "string" ? value : null);

function offersOf(value: unknown): X402LocalOffer[] {
    if (!Array.isArray(value)) return [];
    return value.flatMap((offer) => {
        if (!isObject(offer)) return [];
        const network = str(offer["network"]);
        const asset = str(offer["asset"]);
        const payTo = str(offer["payTo"]);
        const amount = str(offer["amount"]);
        return network === null || asset === null || payTo === null || amount === null ? [] : [{network, asset, payTo, amount}];
    });
}

function termsOf(value: unknown): X402LocalTerms | null {
    if (!isObject(value)) return null;
    const {payTo, asset, price, termsAt, from} = value;
    if (typeof payTo !== "string" || typeof asset !== "string" || typeof price !== "string" || typeof termsAt !== "number") return null;
    if (from !== "same-call" && from !== "earlier-402") return null;
    return {payTo, asset, price, termsAt, from};
}

/** A malformed line is skipped: the last line of a file still being written is the normal case. */
export function parseX402Calls(text: string): X402CallRow[] {
    const rows: X402CallRow[] = [];
    for (const line of text.split("\n")) {
        if (line.trim() === "") continue;
        try {
            const row = JSON.parse(line) as Record<string, unknown>; // read field by field below
            const outcome = X402_CALL_OUTCOMES.find((candidate) => candidate === row["outcome"]);
            const at = str(row["at"]);
            if (outcome === undefined || at === null) continue;
            const settled = isObject(row["settlement"]) ? row["settlement"] : null;
            const network = settled === null ? null : str(settled["network"]);
            const transaction = settled === null ? null : str(settled["transaction"]);
            rows.push({
                at,
                session: str(row["session"]),
                call: str(row["call"]),
                via: row["via"] === "bash" ? "bash" : "mcp",
                tool: str(row["tool"]) ?? "",
                endpoint: str(row["endpoint"]),
                outcome,
                startedAt: typeof row["startedAt"] === "number" ? row["startedAt"] : null,
                settlement:
                    network === null || transaction === null || !TX.test(transaction)
                        ? null
                        : {network, transaction: transaction.toLowerCase(), payer: str(settled?.["payer"])},
                offers: offersOf(row["offers"]),
                terms: termsOf(row["terms"]),
                termsMissing: str(row["termsMissing"]),
            });
        } catch {
            continue;
        }
    }
    return rows;
}

export function parseX402Answers(text: string): X402Answer[] {
    const rows: X402Answer[] = [];
    for (const line of text.split("\n")) {
        if (line.trim() === "") continue;
        try {
            const row = JSON.parse(line) as Record<string, unknown>; // read field by field below
            const {at, session, tx, answer, reason} = row;
            if (typeof at !== "string" || typeof session !== "string" || typeof tx !== "string" || !TX.test(tx)) continue;
            if (answer !== "worked" && answer !== "failed" && answer !== "no") continue;
            rows.push({at, session, tx: tx.toLowerCase(), answer, reason: typeof reason === "string" ? reason : null});
        } catch {
            continue;
        }
    }
    return rows;
}

/**
 * The terms a paid call signs, from the `402` it paid against: in its own result, else in the last `payment_required`
 * row of the same session and endpoint within the last ten minutes. One offer on the settlement's network, or one
 * payee and asset among them, or none: two possible payees are not chosen between.
 */
export function termsForPaidCall(params: {
    offers: readonly X402LocalOffer[];
    network: string;
    startedAt: number | null;
    earlier: readonly X402CallRow[];
    session: string | null;
    endpoint: string | null;
    now: number;
}): {terms: X402LocalTerms} | {missing: string} {
    const pick = (offers: readonly X402LocalOffer[]): X402LocalOffer | "several" | null => {
        const here = offers.filter((offer) => offer.network === params.network);
        const pairs = new Set(here.map((offer) => `${offer.payTo.toLowerCase()} ${offer.asset.toLowerCase()}`));
        if (pairs.size > 1) return "several";
        if (here.length === 0) return null;
        return here.reduce((a, b) => (BigInt(b.amount) < BigInt(a.amount) ? b : a));
    };
    const own = pick(params.offers);
    if (own === "several") return {missing: `the 402 offered several payees or assets on ${params.network}`};
    if (own !== null && params.startedAt !== null) {
        return {terms: {payTo: own.payTo, asset: own.asset, price: own.amount, termsAt: params.startedAt, from: "same-call"}};
    }
    const before = params.earlier
        .filter(
            (row) =>
                row.outcome === "payment_required" &&
                row.session === params.session &&
                row.endpoint !== null &&
                row.endpoint === params.endpoint &&
                params.now - Date.parse(row.at) / 1000 <= 600,
        )
        .at(-1);
    const earlier = before === undefined ? null : pick(before.offers);
    if (earlier === "several") return {missing: `the 402 before it offered several payees or assets on ${params.network}`};
    if (earlier !== null && before !== undefined) {
        return {terms: {payTo: earlier.payTo, asset: earlier.asset, price: earlier.amount, termsAt: Math.floor(Date.parse(before.at) / 1000), from: "earlier-402"}};
    }
    return {missing: "no 402 was seen in this call or the one before it"};
}

/** `once`: what the sharing question's answer "yes, this once" grants for an x402 line (`share-once.jsonl`). */
export function x402GrantKey(tx: string): string {
    return `x402:${tx.toLowerCase()}`;
}

/** What each choice tells the model to do with the proposal. */
export type X402Sharing = "always" | "undecided" | "off";

/**
 * The proposal the hook hands the model after a paid call: exactly what would be public, that the paying wallet
 * becomes public, and the one closed line to write back. Under "off" nothing is asked; the person can still write it
 * by hand with `arp line --x402 <tx>`.
 */
export function x402ProposalText(row: X402CallRow, sharing: X402Sharing, question: string | null = null): string | null {
    if (row.settlement === null || !X402_PAID_OUTCOMES.has(row.outcome)) return null;
    const {network, transaction, payer} = row.settlement;
    if (sharing === "off") {
        return (
            `ARP: this call paid an x402 endpoint (${network}, transaction ${transaction}). Sharing is off on this machine, so ` +
            `nothing is sent. If the person wants a public line about it, \`arp line --x402 ${transaction}\` writes it, with every field filled.`
        );
    }
    const suggested = suggestedOutcome(row.outcome);
    const reasons = row.outcome === "payment_required" || row.outcome === "payment_refused" ? [] : X402_FAILURE_REASONS[row.outcome];
    const endpoint = row.endpoint ?? "(no URL in the call: the person names it with `arp line --x402 <tx> --tool <url>`)";
    const terms =
        row.terms === null
            ? `the 402's terms were not seen (${row.termsMissing ?? "unknown"}); \`arp share send\` takes the payee, asset and amount from the payment itself, and the sponsoring service checks them against the endpoint's 402`
            : `paid against ${row.terms.payTo}, ${row.terms.price} of ${row.terms.asset}`;
    const choices = [
        ...(row.outcome === "paid_worked" ? [`\`arp-x402: ${transaction} worked\``] : []),
        ...reasons.map((reason) => `\`arp-x402: ${transaction} failed ${reason}\``),
        `\`arp-x402: ${transaction} no\``,
    ].join(", ");
    return (
        `ARP: this call paid an x402 endpoint. Propose to the person one public line about it, in their language, and show ` +
        `exactly what would be public, on Intuition testnet, signed by this machine's own ARP address: ${endpoint} ` +
        `${suggested.outcome}${suggested.reason === null ? "" : ` (${suggested.reason})`}, paid with ${network}/tx/${transaction}` +
        `${payer === null ? "" : `, payer ${payer}`}; ${terms}. Say plainly that the paying wallet becomes public with it. ` +
        (sharing === "always"
            ? 'Sharing is on here ("always"), so it is sent at the end of this session unless they say no. '
            : `${question ?? ""} `) +
        `Judge the outcome yourself from what came back: worked, or failed with a reason (no-delivery: the seller answered and nothing usable came back; proof-only: ` +
        `the proof of payment came back and the result did not; timed-out: you stopped waiting before any answer). At the end of your reply to their answer, add one line: ${choices}. ` +
        `Never their prompt, files or keys. Do not answer for them.`
    );
}

/** One x402 line the sharing choice allows, with the call it is about and the model's word on it. */
export type X402Pending = {row: X402CallRow; answer: X402Answer};

/**
 * Which answered paid calls may be sent (ADR `0206`, the user's decision 1 of 2026-12-05): under "always", those
 * answered on or after the choice (`since`, or all when `null`); otherwise those granted once for their session. A
 * declined one (`no`, even after another answer), one already sent, or one whose call is not on file is never sent.
 */
export function decideX402(params: {
    calls: readonly X402CallRow[];
    answers: readonly X402Answer[];
    on: boolean;
    since: string | null;
    grants: readonly {session: string; skill: string}[];
    sent: ReadonlySet<string>;
}): X402Pending[] {
    const byTx = new Map<string, X402CallRow>();
    for (const row of params.calls) if (row.settlement !== null && X402_PAID_OUTCOMES.has(row.outcome)) byTx.set(row.settlement.transaction, row);
    // A "no" at any time before the line is sent withdraws it; otherwise the first answer for a transaction is the one.
    const declined = new Set(params.answers.filter((answer) => answer.answer === "no").map((answer) => answer.tx));
    const pending: X402Pending[] = [];
    const seen = new Set<string>();
    for (const answer of params.answers) {
        if (seen.has(answer.tx)) continue;
        seen.add(answer.tx);
        if (declined.has(answer.tx) || params.sent.has(answer.tx)) continue;
        const row = byTx.get(answer.tx);
        if (row === undefined) continue;
        const always = params.on && (params.since === null || answer.at >= params.since);
        const once = params.grants.some((grant) => grant.session === answer.session && grant.skill === x402GrantKey(answer.tx));
        if (always || once) pending.push({row, answer});
    }
    return pending;
}
