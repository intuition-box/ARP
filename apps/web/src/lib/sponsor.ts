import {getAddress, isAddress, type Address} from "viem";

import {intuitionTestnet} from "./chains";
import {intuitionMainnet} from "./intuition-mainnet";

/**
 * The address ARP's sponsoring service deposits from on this chain, or `null`.
 *
 * What it sends to an agent is what `/tools` counts as _signals_ (ADR `0143`). It runs on both
 * Intuition chains since ADR `0230`, so `recorded` is the address in that chain's deployment record.
 *
 * `configured` is `VITE_ARP_SPONSOR_ADDRESS`, and it is testnet's override only: unset or blank,
 * `recorded` is used (task 58). On mainnet the record is the only source, so a key configured for
 * one chain never names a figure on the other — two chains in one number (ADR `0235`). Malformed,
 * the answer is `null`, and `/tools` has no Signals to show — never a guess.
 */
export function sponsorAddressFor(
    chainId: number,
    configured: string | undefined,
    recorded?: string,
): Address | null {
    if (chainId !== intuitionTestnet.id && chainId !== intuitionMainnet.id) return null;
    // `.env.example` ships the key empty, and an empty value is not a choice of address.
    const override = chainId === intuitionTestnet.id && configured !== undefined && configured.trim() !== "";
    const raw = override ? configured : recorded;
    if (raw === undefined) return null;
    const trimmed = raw.trim();
    return isAddress(trimmed, {strict: false}) ? trimmed : null;
}

/**
 * The wallets ARP pays from on this chain, whose own positions are not supports (task 144): the
 * sponsoring service opens one on every edge it creates, a deposit to itself. `recorded` is the
 * chain's deployment record's `linePayers` (on 13579 the deployer, which sent for it until
 * 2026-11-09, and the sponsor), plus a configured sponsoring address when it differs.
 */
export function arpPayersFor(
    chainId: number,
    configured: string | undefined,
    recorded: {linePayers: readonly string[]; sponsor: string},
): Address[] {
    if (chainId !== intuitionTestnet.id && chainId !== intuitionMainnet.id) return [];
    const sponsor = sponsorAddressFor(chainId, configured, recorded.sponsor);
    const payers: Address[] = [];
    for (const raw of [...recorded.linePayers, recorded.sponsor, sponsor]) {
        if (raw === null || !isAddress(raw.trim(), {strict: false})) continue;
        const address = getAddress(raw.trim());
        if (!payers.includes(address)) payers.push(address);
    }
    return payers;
}
