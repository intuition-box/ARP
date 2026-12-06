# 0214 — An x402 buyer writes its line with one signature, and ARP gives it an agent

**Status:** Accepted. Superseded in part by ADR `0215`, 2026-12-06: points 2 to 4 (the agent minted for a buyer) and point 7 (the call outside the MultiVault) are withdrawn, and point 5's subject condition is replaced: the line is about the buyer's own `caip10:` account, and nothing is minted.
**Date:** 2026-12-06
**Amends:** ADR `0094` §3 (the sponsoring service calls the MultiVault and nothing else), ADR `0159` point 6 (a wallet
other than ARP's stands behind every level), `.claude/rules/security.md` (the signing table and the line request)
**Triggered by:** the user, 2026-12-06, on the design note `docs/tasks/163-an-x402-line-without-installing-arp.md`:
« b1 » (design B, the identity minted on ARP's registry). Design B carries the note's question 3, a record backed by a
signature alone, so that answer is yes.

## Context

The x402 feed exists to tell the next buyer whether an endpoint delivered. On testnet 13579, from 2026-11-11 to
2026-12-05, no wallet outside ARP wrote a line (`data/measurements/outside-lines-2026-12-05T1412.json`: `outside: []`,
`ours: 17`). Writing one took five steps on a chain the buyer never used, two of them transactions it signed: its own
`register()`, and `approve(sponsor, DEPOSIT)` on the MultiVault, which only the wallet itself can grant
(`packages/protocol/src/sponsor/approval.ts`). The feed then kept a line only when a wallet other than ARP's held
shares on every level, so the approval could not be skipped.

## Decision

1. **A buyer's request** is the version 6 `LineRequest` with `agentRegistry` and `agentId` both `""`
   (`isBuyerLineRequest`). It is valid only beside a payment; half a reference is malformed. The typed data does not
   change, so the version stays 6 and the CLI already installed keeps working.
2. **`/line` checks the payment first**, the signer being the only accepted payer, and the terms against the
   endpoint's `402`, exactly as for an agent's x402 line. Then, still before any mint, the refusals the line can meet
   later: the tool's atom, its document in the index, the domain, the line caps (`buyerPrecheck`). They run again
   under the lock.
3. **Then the service gives the buyer an agent**: `register()` on ARP's own registry on testnet 13579, the agent minted
   to the service, `transferFrom` to the buyer, then the identity atoms `/identity` creates. One per address, ever,
   found again in the ledger for the next line; counted with mint gas against `newAgentsPerDay`, by address. A wallet
   that already holds an agent of a sponsored registry is refused (`buyer-holds-agent`) and told to sign with it. A
   transfer that did not land is retried on the next request; an agent the buyer gave away is not replaced.
4. **The line is about that agent** (ADR `0032` holds) and **its positions are the service's own**, so no approval is
   needed. The answer names the agent.
5. **The feed keeps such a line on its signature**: no wallet but ARP's stands behind it, so it is kept only when the
   request kept for its payment is a buyer's, recovers to the payer, names this payment and these words
   (`signed_by_payer`), and the line is about the agent that payer holds. The record says `backed_by: "signature"`;
   every other record says `position`. The service's appended feed and a rebuild from the chain agree
   (`packages/protocol/test/x402-feed-verified.test.ts`).
6. **The schema stays `arp.x402-outcomes/7`.** `backed_by` is an added field and `writer` is still the payer for a
   buyer's line. The hook shipped in CLI 0.0.11 reads schemas 5 to 7 only (`X402_PAY_SCHEMAS`), so a new number would
   have silenced its pay-time sentence for everyone who installed it.
7. **The service's one call outside the MultiVault** is `buyers` (`apps/sponsor/src/buyer-registrar.ts`): the registry
   at the deployment record's address, `register()` and `transferFrom` only, no value sent. On when that registry is
   sponsored and identities can be pinned; `SPONSOR_BUYERS=off` turns it off.

## Alternatives considered

- **A: one command doing the five steps with the paying key** — no rule changes, but it needs a key on the machine and
  a shell, and a contract wallet on Base has no code on 13579 to send the two transactions. Still an install.
- **B2: the line on the wallet's CAIP-10 atom, no mint** — cheaper, and the feed reads it, but a reader following
  `docs/07` does not see it, which is why ADR `0032` rejected that subject.
- **A new schema number for `backed_by`** — honest about the widened `writer`, but it breaks the installed hook (point 6).
- **Positions in the buyer's name** — needs the buyer's own approval on 13579, the step this removes.

## Consequences

**Positive:**
- A wallet that paid writes its line with one signature and no transaction, from anything that signs EIP-712.
- The buyer ends with an ERC-8004 agent it holds, which the CLI and the MCP server take as they are.

**Negative:**
- A buyer's line has no position of its own: on chain, only the sponsoring service stands behind it, and only the
  kept request says who wrote it. **The x402 feed is the only reader that attributes it to the buyer.** ARP's other
  readers leave the payers out: the pulse counts the line in `agents` but not in `wallets`, and shows its outcome in
  `written_by_others` under the sponsor's address; the agent page and `getWalletLineAgents` do not attribute it to the
  buyer. Changing those readers is a separate decision.
- The sponsoring service now holds, for the length of one transaction, an agent it minted, and calls a second
  contract. Both are bounded to ARP's own testnet registry and two functions.
- A seller that pays its own endpoint from fresh wallets now gets each one an agent for free. The payment still costs
  it the price each time, and readers count distinct payers and their own trusted set (the design note's Abuse).

**Neutral (worth knowing):**
- A smart-contract wallet cannot sign the request with a key the signature recovers to, so its line is refused as a
  payment from someone else. ERC-1271 on Base would be a later task.
- Mainnet is unchanged: everything here is testnet 13579 (ADR `0092`).
