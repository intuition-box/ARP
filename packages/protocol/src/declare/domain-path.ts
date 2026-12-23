import {stringToHex, type Hex} from "viem";

import type {DomainTree} from "../domains.js";
import {IS_A_SUB_DOMAIN_OF} from "../sources/intuition/terms.js";
import {encodeCreateAtom, encodeCreateTriple, type MultiVaultReads} from "./multivault.js";
import type {PreparedCall} from "./types.js";

/**
 * A domain's path, written on a chain where ARP's tree does not hold it yet, copied from a reference tree (task 204,
 * ADR `0240`).
 *
 * On mainnet 1155 ARP's domain tree starts empty, and the user chose to write it on demand: when a line names a domain
 * the reference tree (ARP's on testnet 13579) holds, the service writes that domain's edges up to the first node the
 * local tree already reaches. The edges are the reference's, never the writer's choice, so a line cannot place a
 * domain anywhere a reviewed tree does not.
 *
 * The domain's own atom is not created here: the line's plan creates it (`prepareUsageContext`), and the edge from it
 * is sent after that plan. Every ancestor's missing atom, the predicate's atom when it is missing, and each missing
 * edge are, each with cost + `minDeposit`. An edge that exists is returned in `existing`, for the caller to back if it
 * holds no position there: the index reads positions, not creators. Signs nothing, sends nothing (ADR `0038`).
 */

export type DomainPathPlan =
    | {
          status: "planned";
          /** To send after the line's own calls, in order. Empty when the local tree already reaches the domain. */
          calls: PreparedCall[];
          totalValue: bigint;
          /** The edges this path needs that exist already. */
          existing: Hex[];
          /** The labels whose edge to their parent is on the path, deepest first. */
          nodes: string[];
      }
    | {status: "refused"; rule: "unknown_domain"; detail: string};

export const IS_A_SUB_DOMAIN_OF_LABEL = "is a sub-domain of";

export async function planDomainPath(params: {
    domain: string;
    /** The tree the path is copied from. */
    reference: Pick<DomainTree, "pathToRoot">;
    /** The tree on the chain the line is written on. */
    local: Pick<DomainTree, "pathToRoot">;
    reads: MultiVaultReads;
}): Promise<DomainPathPlan> {
    const {domain, reads} = params;
    const empty = {status: "planned" as const, calls: [], totalValue: 0n, existing: [], nodes: []};
    if (params.local.pathToRoot(domain).found) return empty;
    const witness = params.reference.pathToRoot(domain);
    if (!witness.found) {
        return {status: "refused", rule: "unknown_domain", detail: `"${domain}" is not a category under tool`};
    }
    // The path up to the first node this chain's tree already reaches; the root always does.
    const reached = witness.path.findIndex((node) => params.local.pathToRoot(node).found);
    const path = witness.path.slice(0, reached + 1);

    // A plain-string atom: its id is the phrase's, the constant this package reads (`sources/intuition/terms.ts`).
    const predicateData = stringToHex(IS_A_SUB_DOMAIN_OF_LABEL);
    const [atomCost, tripleCost, stake] = await Promise.all([reads.atomCost(), reads.tripleCost(), reads.minDeposit()]);
    const atomAssets = atomCost + stake;
    const tripleAssets = tripleCost + stake;

    const calls: PreparedCall[] = [];
    const existing: Hex[] = [];
    const atomCall = (data: Hex, why: string): PreparedCall => ({
        kind: "create-atom",
        chainId: reads.chainId,
        to: reads.address,
        value: atomAssets,
        data: encodeCreateAtom(data, atomAssets),
        why,
    });
    if (!(await reads.termExists(IS_A_SUB_DOMAIN_OF))) calls.push(atomCall(predicateData, `the predicate "${IS_A_SUB_DOMAIN_OF_LABEL}"`));

    const ids = await Promise.all(path.map((node) => reads.atomId(stringToHex(node))));
    // Ancestors only: the domain's own atom (index 0) is the line's, and the reached node exists by being reached.
    for (let at = 1; at < path.length - 1; at += 1) {
        const id = ids[at] as Hex; // one id per node, read above
        if (!(await reads.termExists(id))) calls.push(atomCall(stringToHex(path[at] as string), `the category "${path[at]}"`));
    }
    // Top down, so each edge's parent is already placed when a reader climbs from it.
    for (let at = path.length - 2; at >= 0; at -= 1) {
        const child = ids[at] as Hex;
        const parent = ids[at + 1] as Hex;
        const edge = await reads.tripleId(child, IS_A_SUB_DOMAIN_OF, parent);
        if (await reads.termExists(edge)) {
            existing.push(edge);
            continue;
        }
        calls.push({
            kind: "create-triple",
            chainId: reads.chainId,
            to: reads.address,
            value: tripleAssets,
            data: encodeCreateTriple(child, IS_A_SUB_DOMAIN_OF, parent, tripleAssets),
            why: `"${path[at]}" is a sub-domain of "${path[at + 1]}"`,
        });
    }
    return {
        status: "planned",
        calls,
        totalValue: calls.reduce((sum, call) => sum + call.value, 0n),
        existing,
        nodes: path.slice(0, -1),
    };
}
