# 0243 — A paid x402 line from the client on mainnet 1155 is a buyer's, and the hook reads the chain's feed

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/212-x402-mainnet-clients.md`. Task 211, reading the code for `x402-feed.md`, found two
gaps. Maxime, 2026-12-23: « oui fais les trois corrections ».

## Context

Since task 205 (ADR `0241`) the clients write on mainnet 1155 by default, and the only hosted sponsoring service serves
1155 alone. Two client paths still assumed testnet:

- `arp line --payment-tx` refused on 1155 ("an x402 line is not written on mainnet yet", `writeAccountLine`), and no
  hosted service serves testnet. So no shipped path wrote a paid line on any chain. The service has taken a buyer's paid
  line on 1155 since task 200 (ADR `0237`).
- The hook's pay-time read used one URL, `https://arp.intuition.box/feeds/x402-outcomes.json`. That is testnet's
  committed copy, which no longer grows, so an agent on 1155 was told what testnet held.

## Decision

1. **On 1155, `arp line` with a payment sends a buyer's line** (ADR `0214`, `0215`). It is the same `LineRequest`, with
   `agentRegistry` and `agentId` empty, signed by the client's key. It names the payment, the URL paid with its values
   removed (ADR `0186`) and the terms, and no version. The service writes the line about the payer's
   `caip10:<network>:<address>` account.
2. **The checks that need no key run first, shared with testnet** (`checkedPayment`, `apps/mcp/src/line.ts`): the exact
   URL, the transaction on its own network, and a transfer that pays the signed terms. On 1155 the networks are read
   through `x402FeedNetworks('main')`, so a test network refuses here, as the service would.
3. **The key must be the wallet that paid.** A buyer's line is the payer's own, and the service checks that the signer
   paid. So the client refuses a payment with no transfer from its key's address before it asks the service.
4. **A refused payment stays refused on 1155.** Its request names an agent, and 1155 reads none (ADR `0237`).
5. **The hook reads the feed of the chain `ARP_TARGET` names**: `x402-outcomes-1155.json` on mainnet, the default, and
   `x402-outcomes.json` with `ARP_TARGET=testnet`. A name it cannot read reads no feed, as the hook's other reads say
   nothing then. `ARP_X402_FEED` still overrides both.

## Alternatives considered

- **Send the line from an agent's `agentWallet`, as on testnet.** Not possible on 1155: no ERC-8004 registry is read
  there (ADR `0237`).
- **Let the service report the payer mismatch.** Rejected. The client already holds the payment it read and the key it
  would sign with, so asking the service would spend a request to learn what is known locally.

## Consequences

**Positive:**
- A paid x402 line can be written from the CLI on the default chain, and the pay-time sentence reads the chain the
  client writes on.

**Negative:**
- The `writeLineHere` branch on 1155 is not covered by a test. It reads the chain from the module's constant, so a
  test would need the module loaded for 1155. `writeAccountLine` and `checkedPayment`'s checks are covered on their
  own.
- An agent that paid from a wallet other than this machine's key cannot write a paid line on 1155 from the CLI.

**Neutral (worth knowing):**
- The site's docs pages `try-x402.md`, `cli.md` and `lines.md` belong to task 210, which updates them after this task.

## References

- Related rules: `.claude/rules/security.md` (signature sites: the agent's line request), `.claude/rules/claims.md`
- Related ADRs: `0186`, `0214`, `0215`, `0233`, `0237`, `0241`
