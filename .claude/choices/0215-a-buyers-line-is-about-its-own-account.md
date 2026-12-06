# 0215 — A buyer's line is about its own account, and nothing is minted for it

**Status:** Accepted
**Date:** 2026-12-06
**Supersedes:** ADR `0214` points 2 to 4 (the agent minted on ARP's registry for a buyer, its identity atoms, the one
agent per address) and point 7 (the service's one call outside the MultiVault, withdrawn). Point 5 stands except its
subject condition, "the line is about the agent that payer holds", which point 3 below replaces. Points 1 and 6 stand:
the buyer's request, the positions in the service's name, `backed_by: "signature"`.
**Amends:** ADR `0032` (a `uses` edge is about a registration-derived atom, never a `caip10:` one): one exception, a
buyer's x402 line. ADR `0094` §3 is whole again: the sponsoring service calls the MultiVault and nothing else.
**Triggered by:** the user, 2026-12-06, after task 163 shipped design B1: « un wallet qui a payé peut aller farmer une
identité 8004 et l'assigner à un agent ? c'est inutile non ? », then « B2: yes », with one condition: the docs say B2
lines are not visible to a reader following the 8004 partner guide, and the design keeps a way to join them later when
the buyer sets that wallet as an 8004 agent's `agentWallet`.

## Context

Task 163 (ADR `0214`) let a wallet that paid an x402 endpoint write its line with one signature. To give the line an
ERC-8004 subject, the service minted an agent on ARP's own testnet registry, handed it to the wallet and created its
identity atoms. That agent proved nothing the signature did not: it was minted for whoever paid, by ARP, on ARP's
registry. It cost a second contract on the service's allow-list (ADR `0094` §3), a share of the daily new-agent cap, a
configuration the hosted service did not have (`SPONSOR_REGISTRIES`, `INTUITION_PIN_API_KEY`), and an agent that any
wallet able to pay a cent could farm. Its positions were the service's anyway, so the pulse credited the line to the
service, not to the agent.

## Decision

1. **The line is about the payer's account atom**: `caip10:<network it paid on>:<payer, checksummed>`
   (`buyerSubjectLabel`, `packages/protocol/src/sponsor/line.ts`), the predominant spelling of Intuition's account atoms on
   testnet (`caip10:eip155:1:0x11cbc300…`, label equal to data, type `Caip10`, read 2026-12-06). `/line` creates the
   atom with the line when it is missing, first among the calls, inside the same caps and budget. Nothing else changes
   in what is checked: the payment, the signer as the only payer, the terms against the endpoint's `402`.
2. **Nothing is minted.** `buyer-registrar.ts`, the `buyer-agent` route, its ledger kind and `checkBuyerAgentLimits`
   are removed. A buyer's line counts against `linesPerDay` by the payer's address, as any line does, and against no
   new-agent cap. `SPONSOR_BUYERS=off` still refuses a buyer's line (503); it is on by default, as it needs nothing
   more than an x402 line does.
3. **The feed keeps a buyer's line** when the request kept for its payment is a buyer's, recovers to the payer, names
   this payment and these words, and the line's subject is exactly `buyerSubjectLabel(network paid on, payer)`
   (`buyerOfSubjectLabel` reads only that spelling). Another wallet's account, another network, a lower-case spelling
   or an agent atom leaves it out. No `agentKeys` read is needed for it.
4. **What a reader following the 8004 partner guide sees: nothing.** It resolves an agent, then its registration-derived
   atom through `same as`, then the lines about that atom; a `caip10:` atom is on none of those paths (ADR `0032`,
   `scripts/measure/caip10-join.ts`). The x402 feed is the reader that credits the buyer, as under `0214`, and the docs
   say so.
5. **The join stays open, and needs no write.** If the buyer later registers an agent and sets this wallet as its
   `agentWallet`, a reader that reads the agent's `agentWallet` builds `caip10:<network>:<that address, checksummed>` for each
   payment network it reads (an `agentWallet` is a bare address, with no chain) and finds the lines. Nothing ARP
   writes today has to move for that, and nothing about the buyer's line has to be rewritten.

## Consequences

- One contract on the allow-list again, and no configuration beyond an x402 line's for the hosted service to answer a
  buyer.
- A buyer's lines are invisible to ERC-8004 readers (8004scan, HOL, the partner guide) until somebody reads them by
  `agentWallet`. Accepted: on testnet the regret is small, and the user chose it with that condition.
- The checksummed spelling is the predominant one, not the only one: measured 2026-12-06 by
  `scripts/measure/caip10-spelling.ts`, 37 of 4,808 `eip155` Caip10 atoms on testnet 13579 and 172 of
  5,002 on mainnet 1155 are lower case, and 1155 holds both spellings of one address. A lower-case atom somebody else
  made for a buyer's wallet is a different atom, which neither the feed nor the join reads.
- A wallet has one subject per network it paid on. A buyer that pays on Base and on Base Sepolia has two.
- B1 was never on `main`. A ledger that holds `buyer-agent` rows from a service built from `dev` keeps them: the ledger
  does not check a row's kind on reading, and nothing reads that kind any more. No migration.
