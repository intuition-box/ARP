import {useQuery} from "@tanstack/react-query";

import {fetchSkillAudits} from "../services/skill-audits";

/** Where ARP's API answers, or undefined when this build has none — then there is no panel. */
const API_URL: string | undefined = import.meta.env.VITE_ARP_API_URL;

/** Whether this build can read the audits at all. */
export const hasAuditsSource = API_URL !== undefined && API_URL.trim().length > 0;

/**
 * skills.sh's audits of one skill, through ARP's API (task 193). Only the skill's `owner/repo/skill` leaves the
 * browser. Kept five minutes, as the API's own `cache-control` says.
 */
export function useSkillAudits(id: string | null) {
    return useQuery({
        queryKey: ["skill-audits", API_URL, id],
        enabled: hasAuditsSource && id !== null,
        // `enabled` above holds both to a string whenever this runs.
        queryFn: () => fetchSkillAudits(API_URL as string, id as string),
        staleTime: 5 * 60 * 1000,
        retry: 1,
    });
}
