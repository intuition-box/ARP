# 220 — The x402 feed carries what ARP read on chain about payees

**Task:** `docs/tasks/231-x402-feed-observed.md`
**Completed:** 2026-12-31
**Commit:** uncommitted (branch `task/231-x402-feed-observed`)
**Verifier verdict:** PASS (second pass; the first failed on three claims)

## What shipped

- `packages/protocol/src/x402-observed.ts`: `X402FeedObserved`, `X402FeedObservedPayee`, `X402_FEED_OBSERVED_NOTE`,
  `X402_FEED_OBSERVED_ENDPOINTS` (20), `x402FeedObserved`, `x402ListedUrlsByPayee`, all exported from the index.
- `packages/protocol/src/x402-feed.ts`: `X402Feed.observed?` and the `observed` parameter of `assembleX402Feed`, which
  spreads it last and nothing else reads.
- `apps/sponsor/src/x402-observed-cache.ts`: `feedObserved()` reads and queues nothing, and leaves out reads that are
  unread or older than 2 × `chainTtlMs` (12 h). The URLs by payee are computed once per list read.
  `routes/line.ts` `currentX402Feed` passes the block.
- `apps/web/public/docs/x402-feed.md`: the section « Payments seen on chain, before any line ».
- `packaging/claude/arp/bin/arp.js`: regenerated.
- Tests:
  - protocol: the block, the 20-URL cap, and a feed with and without the block;
  - sponsor: reads nothing, an unread payee is left out, the 12 h cutoff, and the served feed carries no listed figure.

## Surprises

- The first draft said "reads are kept up to about 7 hours". The cache never evicts: only the top 25 are re-read, so a
  read made on request would have sat in the feed with an old `read_at` until a restart. It was fixed in code with a
  2 × TTL cutoff, not only in the doc.
- "Installed from 0.0.11" was off by one. The at-pay reader with schemas 5 to 7 shipped in 0.0.10 (2026-12-05,
  `apps/cli/CHANGELOG.md`; `git show v0.0.10:packages/protocol/src/x402-at-pay.ts` line 28).
- "Address order" over checksummed strings is not address order, because the hex letters are mixed case. The sort now
  uses the lowercased address.

## Decisions made

- **An added field, schema 7.** Installed hooks from 0.0.10 to 0.0.19 read only 5 to 7. ADR:
  `.claude/choices/0252-the-x402-feed-carries-the-chain-reads-of-payees.md`, which amends `0223`.
- **Chain only, keyed by payee, with the list's URLs as a join and none of its figures.** ADR `0252`.
- **The feed carries reads from the last 12 h only.** ADR `0252`, Decision and Consequences.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Check 5 (grep the number) and "run the command" caught both wrong claims: a
  version range checked against the tags, and a retention claim checked against the cache code.

## Suggestions for future tasks

- A duration claim about a cache ("kept N hours") needs reading its eviction path. A TTL that only gates re-reads is not
  a retention bound.
- A claim about which released version carries a reader needs checking with `git merge-base --is-ancestor <commit> vX`
  over the tags.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

It serves the hire column at the observed tier: USDC transfers to x402 payees, read by ARP on Base from logs no agent
wrote. It does not move ARP up a tier, since the fact is the same kind already served on `/x402/*`. It puts that fact
into the feed file aggregators read, where on 1155 it held no record.
