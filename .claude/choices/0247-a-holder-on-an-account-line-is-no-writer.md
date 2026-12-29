# 0247 — On an account's line, a wallet that only holds a position is not a writer

**Status:** Accepted
**Date:** 2026-12-29
**Triggered by:** `docs/tasks/219-line-writer-is-subject.md`; the first line on 1155 (2026-12-29); the user's decision « oui go pour la 219 »

## Context

ADR `0138` makes a position a declaration once its wallet stands behind a domain or a result. `getPulseUsage`
(`packages/protocol/src/pulse-usage.ts`) therefore counts every holder of an edge, and of its levels, as a writer.
The skill lines feed, `arp_pulse`'s score, the hook and `arp check` all read it. The x402 feed
(`packages/protocol/src/x402-feed.ts`) does the same for its paid and refused records: a writer is any wallet outside
ARP's own that stands on every level.

The first line on 1155 was `caip10:eip155:1155:0x28D9…F284 uses write-better`, `worked`, written by the sponsoring
service on 2026-12-29 at 13:29:04 UTC. Within a second of each term's creation,
`0xf5004d3895b96c4371BB5773732c13ADCB746a19` took a position on it: the account atom, the `uses` edge and the
`has outcome worked` level. It holds 19,687 positions on 1155, the first on 2025-11-15, and positions on 180 of the
354 `uses` triples (read 2026-12-29 14:21 UTC). Read a minute after the line, the feed and `arp check` said
« 2 wallets wrote worked ». At 13:59 a third wallet,
`0xf1Ce9919D9f110BfEFE2D64a449c88FdAeEF8F24` (`thecryptohome.eth`, 604 positions since 2025-11-02), put 2.07 TRUST
on the edge and on the level. Read around 15:20 UTC without this fix, the line counts 3 wallets and 3 `worked`.

This was live on 1155 for this one line. A wallet that buys into every new term would meet the three-wallet floor
(ADR `0143`) for any skill, with nobody having written a word.

## Decision

On an edge whose subject is an account atom (`accountOf`, ADR `0232`, `0239`), a holder is a declarer only when it is
that account or a payer: the payer's rows are the account's signed word. Any other holder is not read as a writer.
This applies to the skill lines in `getPulseUsage` and to both the paid and the refused records in the x402 feed. In
the x402 feed it matters more than a count: on a buyer's line, which only the sponsor holds (ADR `0214`), such a
holder became the line's one writer. Its payment then failed the payer check, so the buyer's own line was skipped.
A wallet that **creates** an edge or a level stays a writer, as before. That costs a fee, and it is the case the
existing tests keep (« leaves a line somebody else wrote about an account to its writer »).

## Alternatives considered

- **Exclude wallets by address.** Rejected: the next bot has a new address.
- **Ignore every holder that created nothing, on every edge.** Rejected: on testnet the sponsor creates an agent's
  levels and the agent's wallet only holds them (ADR `0144`), so the agent would lose its own line.
- **Count only an agent's owner or `agentWallet` on an agent's edge.** Deferred: it needs the identity read on the
  chain where the agent is registered. On 1155 it is latent: of the 354 `uses` edges, exactly one has a `?skill=`
  object, the line above, whose subject is an account (read 2026-12-29). The x402 feed's agent lines are latent
  for the same reason: 1155's x402 feed holds 0 records.

## Consequences

**Positive:**
- The 1155 feed and `arp check` say 1 wallet for the first line, its writer.
- A buyer's x402 line on 1155 stays the buyer's when another wallet holds every level of it.

**Negative:**
- A person who backs an account's line with a deposit is no longer counted as writing it. `thecryptohome.eth`'s
  2.07 TRUST is still a position on the line, but no longer a second `worked`. A line about an account is that
  account's word.
- Agent edges, and edges about other subjects, still count any holder. This is latent on 1155 today and cannot occur
  on testnet, where no such wallet runs.

**Neutral (worth knowing):**
- The fix takes effect in the CLI only from the release that carries it. 0.0.18 still counts every holder of an account's line.
