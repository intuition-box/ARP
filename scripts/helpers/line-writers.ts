/** Who wrote the result lines and the `uses` edges on testnet 13579, and each line as the graph holds it. Holds no key. */
import {stringToHex, type Hex} from "viem";

import {createGraphqlTransport, defaultFetch} from "../../packages/graphql/src/index.ts";

import deployment from "../../data/deployments/13579.json";
import {multiVaultReads} from "../../packages/protocol/src/declare/multivault.ts";
import {BECAUSE_LABEL, HAS_OUTCOME_LABEL} from "../../packages/protocol/src/declare/usage-context.ts";
import {lineHolders, lineWriters, readResultLines as readLines, type ResultLine, type Writers} from "../../packages/protocol/src/result-lines.ts";

/**
 * The signers recorded in `data/measurements/pulse-walk-2026-11-05.jsonl`: the user's own key and
 * ARP's treasury; and since 2026-11-09 the hosted sponsor's own key (ADR `0149`), whose lines are ARP's too.
 */
const OUR_WALLETS = [
    "0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f",
    "0xE596096F4176b682E300d73963e7B04B383C1AA1",
    "0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9",
] as const;
export const OURS = new Set(OUR_WALLETS.map((wallet) => wallet.toLowerCase()));
export const USES = "0x5c0bde1cc696456c0268248c4656acdf9621fdb39e605bc99b0a83dc8ff6e800"; // as in `scripts/measure/line-cost.ts`
const reads = multiVaultReads({address: deployment.intuition.multiVault as Hex, chainId: 13579, rpcUrl: deployment.chain.rpcUrl}); // an address in this repo's record
const transport = createGraphqlTransport({url: deployment.chain.graphqlUrl, fetch: defaultFetch(), timeoutMs: 20_000});

export const hasOutcomeAtom = () => reads.atomId(stringToHex(HAS_OUTCOME_LABEL));

/** One query against testnet's index, for the measurements that ask their own. */
export async function graphql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const response = await fetch(deployment.chain.graphqlUrl, {
        method: "POST",
        headers: {"content-type": "application/json"},
        body: JSON.stringify({query, variables}),
        signal: AbortSignal.timeout(20_000),
    });
    const body = (await response.json()) as {data?: T; errors?: unknown}; // checked on the next line
    if (body.data === undefined) throw new Error(`graphql: ${JSON.stringify(body.errors)}`);
    return body.data;
}

export type {ResultLine, Writers} from "../../packages/protocol/src/result-lines.ts";
export {aboutASkill} from "../../packages/protocol/src/result-lines.ts";

/** The reads of `packages/protocol/src/result-lines.ts` (task 223, ADR `0249`), on testnet 13579 with ARP's wallets. */
export const writers = (predicate: string): Promise<Writers> => lineWriters(transport, predicate, OURS);
export const readResultLines = async (hasOutcome: string): Promise<ResultLine[]> =>
    readLines(transport, {hasOutcome, because: await reads.atomId(stringToHex(BECAUSE_LABEL))});
export const holdersOf = (lines: readonly ResultLine[]) => lineHolders(transport, lines, OUR_WALLETS);
