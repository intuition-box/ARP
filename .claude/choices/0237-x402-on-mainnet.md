# 0237 — x402 on mainnet 1155: a buyer's line, its own feed, its own service

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/200-x402-on-mainnet.md`; the user, 2026-12-23: « fais la tâche x402 sur mainnet ».

## Context

On 1155 the sponsoring service wrote an account's line with no payment (ADR `0232`) and refused any line that named
one. So no x402 line could exist on mainnet, and the web app showed "No x402 feed on mainnet yet" (ADR `0235`). The
buyer's path (ADR `0214`, `0215`) already worked on testnet without naming a chain. It writes about the payer's
`caip10:` account on the network it paid on, checks the payment on Base and the terms against the probe or a live
read, accepts one line per payment, and keeps the signed request. On mainnet two things were missing. The service
refused that path there. And its feed seeded itself from testnet's committed snapshot, so a mainnet feed would have
started with testnet's records.

## Decision

1. **On 1155, `/line` takes a buyer's paid x402 line**, checked exactly as on testnet. Its positions are in the
   service's name, and it is kept by its payment. An agent's line still answers 403, because ARP reads no registry
   there. A refused payment names an agent (`verifyLineRequest`), so it is not written on mainnet either.
2. **Each chain keeps its own feed.** The mainnet service seeds nothing from testnet's snapshot, unless
   `SPONSOR_X402_FEED_SEED` names a file. `build-x402-feed.ts --mainnet` builds 1155's snapshot (0 records on
   2026-12-23). Every mainnet line is a buyer's, kept on its signed request alone (ADR `0215`), so `--mainnet` reads
   the requests from `https://sponsor-mainnet.arp.intuition.box` unless `ARP_SPONSOR` names another. A request signed
   for another chain is read as none (`requestChainId`), so a build pointed at the wrong instance keeps nothing.
   "One payment, one line" holds per chain: each instance keeps its own ledger, so one Base payment can back one
   line on 13579 and one on 1155. Each is a statement on its own chain, and no feed holds both.
3. **The site serves `/feeds/x402-outcomes-1155.json`.** It forwards that path to `https://sponsor-mainnet.arp.intuition.box`,
   with that snapshot as the fallback. The web app reads the chosen chain's feed, and the "no feed on mainnet" state
   of ADR `0235` is gone.
4. **One wallet, two instances.** The mainnet service is a second application with the same key file, its own volume
   and `SPONSOR_CHAIN_ID=1155` (`apps/web/DEPLOY.md`). Its sends stay off until the user turns them on (ADR `0228`).
5. **No test network on 1155.** The mainnet service reads its payment networks through `x402FeedNetworks('main')`,
   which refuses to start when `ARP_X402_NETWORKS` adds Base Sepolia: test USDC must not back a line paid in real TRUST.
6. **The `/start` try-it step reads no feed on mainnet.** Its plugin writes an agent's line on testnet, which 1155
   refuses, so it says the line is on testnet rather than wait on mainnet's feed.
7. `security.md`'s mainnet row and its signature site name the buyer's paid line. Its spend counts against the same
   5 TRUST a day.

## Alternatives considered

- **Agent x402 lines on 1155.** Not possible yet: no ERC-8004 registry is read on 1155. An agent on Base would need
  the Base registry wired into the mainnet service, which is a task of its own.
- **One feed with records from both chains.** Rejected: one number, one context (`claims.md` §2). The feeds share a
  schema, and `trace.chain` names the chain each was read from.

## Consequences

**Positive:**
- An x402 buyer can write a line on mainnet, and it shows on the site's x402 pages under the mainnet label.

**Negative:**
- On mainnet, an x402 line costs ARP real TRUST: the account atom when it is missing, and the levels.
- `nginx.conf`'s new route was not run: no Docker daemon was available on 2026-12-23. The host resolves under the
  wildcard, and an unreachable host falls back to the snapshot. Check it once on the deployed site.

**Neutral (worth knowing):**
- The client side (`arp line` with a payment and `ARP_TARGET=mainnet`, `apps/mcp/src/line.ts`,
  `desktop/loop.ts`) belongs to another session's work and is not changed here.
- The `/x402/endpoint` and `/x402/payee` record reads still go to the testnet instance. They read Base and
  third-party lists, not Intuition.

## References

- Related rules: `.claude/rules/security.md`, `.claude/rules/claims.md`
- Related ADRs: `0206`, `0214`, `0215`, `0228`, `0230`, `0232`, `0235`
