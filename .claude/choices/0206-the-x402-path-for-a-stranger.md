# 0206 — The x402 path for a stranger: a paid call proposes its line, and the sponsoring service keeps the feed

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** `docs/tasks/154-the-x402-path-for-a-stranger.md`, the user's five decisions of 2026-12-05 and the
coordinator's addition to decision 4 the same day

## Context

The first x402 record backed by a real payment (2026-12-04, 0.001 USDC on Base to OneSource) took `arp line` and seven
flags typed by hand, and a manual rebuild of the feed. Nobody outside ARP will do that. The hook already saw paid
calls (`paid_proof_only`, `paid_no_delivery`) but a paid call that worked was `ok`, nothing kept the transaction or
the terms, and no local outcome became a line (task 125). The feed was a snapshot rebuilt by a script.

## Decision

Eleven choices, each one the smallest that makes the path work without a payment field typed by hand.

1. **`paid_worked`.** A settlement in the call's own payload with content back is `paid_worked`, not `ok`. Whether the
   content was usable is the model's word, asked after; the hook does not judge it. `isFailure` counts it as no
   failure.
2. **The hook keeps paid calls locally, and reads no network.** Every x402 call an MCP tool or a shell command made
   goes to `~/.arp/x402-calls.jsonl`: the URL with its values removed (`redactEndpointUrl`, by path), the outcome,
   the settlement's network, transaction and payer, and the `402`'s terms. The URL is the `402`'s own `resource`,
   else the MCP call's `url`/`endpoint`/`resource`/`uri` argument, else the single URL of a shell command; two URLs
   in one command are not chosen between. The response is never kept. `ARP_X402=off` keeps nothing.
3. **Terms: same call, then the `402` just before, then the payment itself.** The terms are the `402` in the same
   result (`termsAt` is when the call started: its end less the duration the runtime measured), else the
   `payment_required` row of the same session and endpoint within ten minutes before. Two payees or assets on the
   settlement's network are not chosen between. When neither holds them, the row says why, and the CLI takes the
   payment's one transfer as the terms, received when the call started; two transfers are refused. The sponsoring
   service still checks the terms against the endpoint's own `402` (probe or live, ADR `0189`), so a derived term
   that is not the endpoint's is refused there, not trusted.
4. **Consent is the existing sharing choice** (the user's decision 1). "Always" covers paid x402 calls; the one
   question is put at the first paid call too while sharing is undecided, granting `x402:<tx>` on "yes, this once";
   the skill question's wording now says "always" includes paid calls and makes the paying wallet public. A `no`
   from the model at any time before the send withdraws the line, even after another answer.
5. **The model's word is one closed line**, `arp-x402: <tx> worked|failed <reason>|no`, read on `Stop` only for a paid
   call of the same session, with a reason that call can have (`paid_worked`: `no-delivery`, `proof-only`;
   `paid_proof_only`: `proof-only`, `no-delivery`, `timed-out`; `paid_no_delivery`: `no-delivery`). Unlike the share
   answer, it may come in the reply that proposed it: it is the model's judgement, not the person's consent, which
   the sharing choice carries.
6. **MCP calls are waited on** (`PostToolUse` `^mcp__`, 5 s; the background row is now `^(?!Skill$|mcp__)`), so the
   proposal reaches the same reply. A shell command stays in the background, and its proposal reaches the next
   reply. The cost is the hook's start on every MCP call; it reads no network there.
7. **No payer, and no wallet link (C skipped).** ARP does not pay endpoints: a command that signed a Base payment
   with the agent key would be a new mainnet signing row in `security.md`. The default path is the agent's own key
   paying (decision 3), so `arp address` prints that key's address, and nothing else is added. Linking another
   wallet needs `setAgentWallet` from the agent key, with its tTRUST gas, and an EIP-712 signature by the new wallet,
   a new signature site; it is left for a task that decides it.
8. **The sponsoring service keeps the feed** (decision 4). When `/line` writes an x402 line and created the payment
   level in that send, it appends the line's record (`x402RecordOfSponsoredLine`) to `x402-feed.jsonl` on `/data`
   and serves `GET /feeds/x402-outcomes.json`, any origin. `written_at` is the block time of the transaction that
   created the level, as the index dates it; `paid_at` the payment block's. A failure to append is logged and
   never fails the line. The file is JSON lines through `stateFile`, like the service's other state: there is no
   SQLite in it. Seeded once, when the file is missing, from the committed feed in the image.
9. **The site forwards, not redirects.** `arp.intuition.box/feeds/x402-outcomes.json` is proxied by nginx to the
   service, so a reader that follows no redirect keeps working, and serves the committed snapshot when the service
   does not answer. The schema stays `/5`: `verified_by` is one more top-level field.
10. **The feed is what the service verified, and the chain reproduces it** (the coordinator's addition). A record is
    a line whose payment level ARP's sponsoring service created, holding the position it opened on it.
    `build-x402-feed.ts` filters on the level's `creator_id` (`verifiers`: `arp.sponsor`, `arp.sponsorV1`), and a
    test shows the service's append and the rebuild give the same records, `by_endpoint` and `verified_by`. A
    stranger lists every such level from Intuition's index with the query in `x402-feed.md`, the address read from
    the service's `GET /`. Measured 2026-12-05: the four `paid with` levels on 13579 were each created by one of the
    two addresses, two each, and each address holds a position on the two it created. No deposit and no signature were added for this.
11. **A record's `reason` is the signed one** when the service kept the request and the chain holds that reason. The
    chain hangs every reason for one outcome on the same level, so two failed lines by one agent about one tool
    share T3; reading the chain alone gave each the reasons of both, and the service's append would disagree with
    the rebuild.

## Alternatives considered

- **Ask the person in a second, x402-only consent** — refused by the user's decision 1: one rule, already understood.
- **Rebuild the feed on a schedule** — refused by decision 4: a record would wait, and the script would need a key-free
  runner somewhere. The service already holds every fact at the moment it writes.
- **A redirect from the site to the service** — a reader that follows no redirect breaks; the proxy costs one
  location block and keeps a fallback.
- **Guess the terms from the `402` of any earlier call** — a payee can differ per call or rotate; ten minutes, same
  session, same endpoint, one payee, or none.
- **Ship a payer (`arp pay`)** — a new mainnet signing row; the user decided against it for this task.
- **Filter the feed by the writer, not the level's creator** — any wallet can write a line; only the service's
  creation says it verified the payment and the payee.

## Consequences

**Positive:**
- One paid call, one yes, one record, with no field typed. The record is in the feed when the line is written.
- Anyone can list what ARP's service verified from the chain, and check the feed against it.

**Negative:**
- Every MCP call now waits for the hook's start.
- The agent key must pay for its line to be accepted, so it holds real USDC on Base. The docs say to keep it small.
- If a stranger pre-created the exact payment level, the service writes the line without creating the level, and
  neither its feed nor the rebuild lists it. Consistent, and rare: the level's object names the transaction.
- A settlement hidden in an MCP result's `_meta` is not seen (Claude Code does not pass it), so nothing is proposed.

**Neutral (worth knowing):**
- The real-payment run on a clean machine is the user's to make: the session that built this could not pay.
- `paid_worked` changes what an old local reader called `ok`; readers of the session log treat unknown outcomes as
  outcomes (`activity.ts` lists it).

## References

- Related rule: `.claude/rules/security.md` (no new signature site, no new signing row), `.claude/rules/claims.md`
  check 6 (the query run before it was written)
- Related doc: `apps/web/public/docs/x402-feed.md`, `apps/web/public/docs/try-x402.md`
- Related ADR: `0159`, `0162`, `0186`, `0188`, `0189`, `0191`, `0203`, `0205`
- Post-mortem: `.claude/learning/142-the-x402-path-for-a-stranger.md`
