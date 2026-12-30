/**
 * Who wrote the result lines and the `uses` edges, and each line as the graph holds it (task 223, ADR `0249`). Moved from
 * `scripts/helpers/line-writers.ts`, which six measurements import; that file keeps ARP's wallets and binds these reads to
 * its chain. No chain and no wallet is named here: the caller passes both.
 */
import {getAddress} from "viem";

import type {GraphqlTransport} from "@arp-protocol/graphql";

const PAGE = 250;

/** Every page of a list, so a figure is a count and not the size of the first page. */
async function everyRow<T>(read: (offset: number) => Promise<T[]>): Promise<T[]> {
    const rows: T[] = [];
    for (;;) {
        const page = await read(rows.length);
        rows.push(...page);
        if (page.length < PAGE) return rows;
    }
}

/** One query's rows under `triples` or `deposits`, typed by the query that asked for them. */
async function rowsOf<T>(transport: GraphqlTransport, query: string, variables: Record<string, unknown>, key: "triples" | "deposits"): Promise<T[]> {
    const data = await transport.request(query, variables);
    const rows = data[key];
    if (!Array.isArray(rows)) throw new Error(`graphql: no ${key} in the answer`);
    return rows as T[]; // the shape the query selects
}

export type Writers = {total: number; ours: number; others: number; otherWallets: number; holdersOutsideOurs: number};

/** Who created each triple of one predicate, and who holds a position on them, ours told apart. */
export async function lineWriters(transport: GraphqlTransport, predicate: string, ours: ReadonlySet<string>): Promise<Writers> {
    const rows = await everyRow((offset) =>
        rowsOf<{creator_id: string; positions: {account_id: string}[]}>(
            transport,
            `query($p: String!, $l: Int!, $o: Int!) { triples(where: {predicate_id: {_eq: $p}}, order_by: {term_id: asc}, limit: $l, offset: $o) { creator_id positions(where: {shares: {_gt: "0"}}) { account_id } } }`,
            {p: predicate, l: PAGE, o: offset},
            "triples",
        ),
    );
    const creators = rows.map((row) => row.creator_id.toLowerCase());
    const others = creators.filter((creator) => !ours.has(creator));
    const holders = new Set(rows.flatMap((row) => row.positions.map((position) => position.account_id.toLowerCase())).filter((holder) => !ours.has(holder)));
    return {total: creators.length, ours: creators.length - others.length, others: others.length, otherWallets: new Set(others).size, holdersOutsideOurs: holders.size};
}

type TripleNode = {term_id: string; predicate: {label: string} | null; object: {label: string} | null; subject: {label: string} | null; subject_term: {triple: TripleNode | null} | null};

export type ResultLine = {
    /** T3, the `has outcome` triple. */
    termId: string;
    transaction: string;
    at: string;
    creator: string;
    outcome: string;
    /** T1, `(agent, uses, tool)`. */
    usesTerm: string | null;
    agent: string | null;
    tool: string | null;
    /** T2, present when the line names a domain. */
    domainTerm: string | null;
    domain: string | null;
    /** T4, present when a failure names its reason. */
    reasonTerm: string | null;
    reason: string | null;
    holders: string[];
};

const NODE = `term_id predicate { label } object { label } subject { label }`;

/** Every result line, oldest first, walked from T3 back to T1 and on to T4. */
export async function readResultLines(transport: GraphqlTransport, predicates: {hasOutcome: string; because: string}): Promise<ResultLine[]> {
    const rows = await everyRow((offset) =>
        rowsOf<TripleNode & {transaction_hash: string; created_at: string; creator_id: string; positions: {account_id: string}[]}>(
            transport,
            `query($p: String!, $l: Int!, $o: Int!) { triples(where: {predicate_id: {_eq: $p}}, order_by: [{created_at: asc}, {term_id: asc}], limit: $l, offset: $o) {
                transaction_hash created_at creator_id positions(where: {shares: {_gt: "0"}}) { account_id } ${NODE}
                subject_term { triple { ${NODE} subject_term { triple { ${NODE} } } } }
            } }`,
            {p: predicates.hasOutcome, l: PAGE, o: offset},
            "triples",
        ),
    );
    const reasons =
        rows.length === 0
            ? []
            : await rowsOf<{term_id: string; subject_id: string; object: {label: string} | null}>(
                  transport,
                  `query($p: String!, $s: [String!]!) { triples(where: {predicate_id: {_eq: $p}, subject_id: {_in: $s}}) { term_id subject_id object { label } } }`,
                  {p: predicates.because, s: rows.map((row) => row.term_id)},
                  "triples",
              );
    return rows.map((row) => {
        const parent = row.subject_term?.triple ?? null;
        const isContext = parent?.predicate?.label === "in context of";
        const uses = isContext ? (parent?.subject_term?.triple ?? null) : parent;
        const reason = reasons.find((entry) => entry.subject_id === row.term_id);
        return {
            termId: row.term_id,
            transaction: row.transaction_hash,
            at: row.created_at,
            creator: row.creator_id,
            outcome: row.object?.label ?? "",
            usesTerm: uses?.term_id ?? null,
            agent: uses?.subject?.label ?? null,
            tool: uses?.object?.label ?? null,
            domainTerm: isContext ? (parent?.term_id ?? null) : null,
            domain: isContext ? (parent?.object?.label ?? null) : null,
            reasonTerm: reason?.term_id ?? null,
            reason: reason?.object?.label ?? null,
            holders: row.positions.map((position) => position.account_id),
        };
    });
}

/**
 * Who stands behind the result lines, apart from `ours`. `arp line` deposits in an agent's name, so a holder one of
 * `ours` paid for is one of ARP's test agents: the sponsoring service runs on one machine (ADR `0144`). A holder none
 * of them paid for is the first sign of somebody else.
 */
export async function lineHolders(transport: GraphqlTransport, lines: readonly ResultLine[], ours: readonly string[]): Promise<{paidByUs: string[]; independent: string[]}> {
    const mine = new Set(ours.map((wallet) => wallet.toLowerCase()));
    const outside = [...new Set(lines.flatMap((line) => line.holders).filter((holder) => !mine.has(holder.toLowerCase())))];
    if (outside.length === 0) return {paidByUs: [], independent: []};
    const deposits = await rowsOf<{receiver_id: string}>(
        transport,
        `query($r: [String!]!, $s: [String!]!, $t: [String!]!) { deposits(where: {receiver_id: {_in: $r}, sender_id: {_in: $s}, term_id: {_in: $t}}) { receiver_id } }`,
        {r: outside.map((holder) => getAddress(holder)), s: [...ours], t: lines.map((line) => line.termId)},
        "deposits",
    );
    const paid = new Set(deposits.map((row) => row.receiver_id.toLowerCase()));
    return {paidByUs: outside.filter((holder) => paid.has(holder.toLowerCase())), independent: outside.filter((holder) => !paid.has(holder.toLowerCase()))};
}

/** A line's tool label names a skill when it carries `?skill=`. The graph's other tools and agents do not. */
export const aboutASkill = (line: ResultLine): boolean => line.tool?.includes("?skill=") === true;
