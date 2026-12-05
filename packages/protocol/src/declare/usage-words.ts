/**
 * The closed words of a line (ADR `0138`), with no dependency: `usage-context.ts` re-exports them, and
 * the runtime hook, which ships without viem (ADR `0145`), reads lines with them (task 99).
 */
export const USAGE_OUTCOMES = ["worked", "failed"] as const;
export type UsageOutcome = (typeof USAGE_OUTCOMES)[number];

/** A plain string, so its id follows from the word and is the same on every chain. */
export const HAS_OUTCOME_LABEL = "has outcome";

/**
 * Why a use failed. Closed for the same reason as the outcomes (ADR `0138`).
 *
 * - `no-delivery`: paid, the seller answered, and nothing usable came back; the payer holds the seller responsible
 *   (ADR `0159`, narrowed by ADR `0205`). Written about an x402 endpoint, with its payment.
 * - `timed-out`: the buyer stopped waiting before any response arrived (ADR `0205`). A payment it later found
 *   settled may be named, or none.
 * - `proof-only`: the payment's proof came back and the result did not, and the payer puts the loss on its own side
 *   of the call, a response that expired or a result it did not fetch (ADR `0205`). With its payment.
 *
 * - `payment-refused`: an x402 payment was refused or failed before it settled (task 158, ADR `0210`): the hook's
 *   `payment_refused`. Written about an endpoint, with the URL called and, when the agent saw them, the `402`'s terms,
 *   and **never with a payment**: nothing was paid, so nothing backs it but the agent's word.
 *
 * `timed-out` and `proof-only` are the buyer's side of a call ({@link BUYER_SIDE_REASONS}) and never count against the
 * tool. `payment-refused` is in neither set: the x402 feed counts it apart, in `refused` (ADR `0210`), and `arp_pulse`'s
 * score gives it no weight (ADR `0211`).
 */
export const USAGE_REASONS = [
    "missing-key",
    "missing-program",
    "missing-file",
    "not-the-right-tool",
    "no-delivery",
    "timed-out",
    "proof-only",
    "payment-refused",
] as const;
export type UsageReason = (typeof USAGE_REASONS)[number];
export const BECAUSE_LABEL = "because";

/**
 * Failures on the buyer's side of a call (ADR `0205`): the seller usually did the work, and the result was lost
 * on the way back. They are shown, and never held against the tool: not in `arp_pulse`'s score, not in the x402
 * feed's per-endpoint failures.
 */
export const BUYER_SIDE_REASONS: ReadonlySet<UsageReason> = new Set<UsageReason>(["timed-out", "proof-only"]);

/** The reason of a refused x402 payment (task 158, ADR `0210`): a line with it names an endpoint and no payment. */
export const PAYMENT_REFUSED = "payment-refused" satisfies UsageReason;

/** Reasons a line names only with its payment: they are about a paid call. */
export const PAID_REASONS: ReadonlySet<UsageReason> = new Set<UsageReason>(["no-delivery", "proof-only"]);
