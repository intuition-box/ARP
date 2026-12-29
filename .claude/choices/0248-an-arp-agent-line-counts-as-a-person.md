# 0248 — A line ARP's working agent writes from its own use counts as a person's

**Status:** Accepted
**Date:** 2026-12-29
**Triggered by:** `docs/tasks/218-first-line-1155.md`; the user's decision of 2026-12-29 (« on peut garder comme si on était une vraie personne »)

## Context

The first line on 1155 (task 218) was written by an agent working on ARP, with a client key of its own:
`0x28D99C806850024a753E9604554D5279f1baF284`. It used `plannotator/write-better` to rewrite a section of
`apps/web/public/docs/skill-lines-feed.md`, and then wrote `worked` about it. The skill lines feed marks
`arp_test` only for ARP's payers and test identities. So the line reads as an outside wallet, and
`wallets_outside_arp` counts it. Aggregators read that field as traction.

## Decision

Keep the line as it is: `arp_test` stays false, and the wallet is not added to `arpWallets`. The line records a real
use of a skill for real work, which is what a line is for. This follows ADR `0207`, where the user had Agent 12 shown
because its lines were his own use and not ARP's rehearsal.

Every document that counts this line says who wrote it: `docs/27` §1, the `docs/34` feeds table and the feed's own doc.
A measurement of outside use names it as ARP's, as ADR `0207` does for Agent 12.

## Alternatives considered

- **Add the address to ARP's wallets (`arp_test: true`).** Proposed as the default and declined by the user: it would
  file a real use as a rehearsal.

## Consequences

**Positive:**
- The feed shows what happened: one wallet used a skill and said it worked.

**Negative:**
- `wallets_outside_arp` on 1155 is 1, and that one is ARP's agent. A reader who skips the docs takes it for outside
  traction.

**Neutral (worth knowing):**
- The rule covers a line ARP's agent writes from a real use. A rehearsal still goes through a test identity or a payer,
  and is `arp_test`.
