import {useQuery} from "@tanstack/react-query";

import {useChainChoice} from "../lib/chain-choice";
import {loadPulse, pulseContentsEntry, type PulseView} from "../services/pulse";
import {isWithdrawn} from "../services/withdrawn";
import type {SkillContentsRead} from "./use-skill-contents";

export type PulseRead =
    | {status: "pending"}
    /** Its source is withdrawn (task 188): nothing of it is read. */
    | {status: "withdrawn"}
    | {status: "failed"}
    /** `contents` is `null` when no file was read; dated by when this page read it. */
    | {status: "ok"; view: PulseView; contents: SkillContentsRead | null};

/** On the chain the reader chose (ADR `0235`), its id in the key. Cached: GitHub allows 60 an hour. */
export function usePulse(source: string, skill: string): PulseRead {
    const withdrawn = isWithdrawn(source);
    const {chainId, deployment} = useChainChoice();
    const query = useQuery({
        enabled: !withdrawn,
        queryKey: ["pulse", chainId, source, skill],
        queryFn: () =>
            loadPulse(source, skill, {
                chainId: deployment.chainId,
                multiVault: deployment.multiVault,
                rpcUrl: deployment.rpcUrl,
                graphqlUrl: deployment.graphqlUrl,
                inContextOf: deployment.inContextOf,
                linePayers: deployment.linePayers,
            }),
        staleTime: 15 * 60 * 1000,
        retry: 1,
    });
    if (withdrawn) return {status: "withdrawn"};
    if (query.data !== undefined) {
        const entry = pulseContentsEntry(query.data.pulse);
        return {
            status: "ok",
            view: query.data,
            contents:
                entry === null
                    ? null
                    : {status: "read", measuredAt: new Date(query.dataUpdatedAt).toISOString(), entry},
        };
    }
    return query.isError ? {status: "failed"} : {status: "pending"};
}
