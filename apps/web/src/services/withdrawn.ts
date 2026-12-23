import {isWithdrawnSource, splitWithdrawn, withdrawnSet} from "@arp-protocol/core";

import withdrawnSources from "../../../../data/catalogue/withdrawn-sources.json";

/**
 * Sources this site withdraws from its results (task 188, ADR `0226`): what JFrog published for LeaderboardCoup and
 * the sources its post names beside, `data/catalogue/withdrawn-sources.json`. A withdrawn source is not read, not
 * listed and not linked.
 */
const WITHDRAWN = withdrawnSet(withdrawnSources.sources);

export const WITHDRAWN_REASON = withdrawnSources.reason;
export const WITHDRAWN_POST = withdrawnSources.post;

export function isWithdrawn(source: string): boolean {
    return isWithdrawnSource(source, WITHDRAWN);
}

export function withoutWithdrawn<T extends {source: string}>(rows: readonly T[]): {kept: T[]; withdrawn: T[]} {
    return splitWithdrawn(rows, WITHDRAWN);
}
