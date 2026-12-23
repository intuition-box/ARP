import {legalDetailsFrom, type LegalDetails} from "../services/legal";

/**
 * What the hosted site allows (task 74).
 *
 * **Both chains unless a build says otherwise** (ADR `0235`, the user, 2026-12-23: Intuition has
 * validated ARP). Until then the hosted site was testnet only (task 74), and a build that wants that
 * back sets `VITE_ALLOW_MAINNET=0`. Any other value, unset included, offers the switch.
 *
 * Read at call time rather than at module load, so a test can stub it.
 */
export function allowsMainnet(): boolean {
    // Vite types `import.meta.env` keys through an index signature; annotated so `any` stops here.
    const flag: string | undefined = import.meta.env.VITE_ALLOW_MAINNET;
    return flag !== "0";
}

/**
 * The legal pages' build variables (`LEGAL_VARIABLES`): the host's details, the contact e-mail and
 * the log retention. Set in the deployment, never committed. Read at call time, so a test can stub them.
 */
export function legalDetails(): LegalDetails {
    // `import.meta.env` is Vite's typed record of the build's variables; read as a plain string map.
    return legalDetailsFrom(import.meta.env as Record<string, string | undefined>);
}
