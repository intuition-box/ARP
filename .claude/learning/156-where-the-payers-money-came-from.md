# 156 — Where an x402 endpoint's payers got their money, and the feed's coverage

**Task:** `docs/tasks/167-where-the-payers-money-came-from.md`
**Completed:** 2026-12-15
**Commit:** `ef7c9076`, `b6fc36de` (verifier fixes)
**Verifier verdict:** PASS on the second run. The first failed on a stale `packaging/` bundle and a missing evidence-ladder sentence

## What shipped

- `packages/protocol/src/x402-funding.ts`: `fundingSummary` (the 8 rules, pure), `readFundingInputs`, `readX402Funding`, `x402FundingReads`, `x402FundingFrom`; `FUNDING_LOOKBACK_DAYS = 30`, one hop, rail from 50 destinations in an hour.
- `packages/protocol/src/x402-feed.ts`: `funding` / `funding_unread` on every `by_endpoint` and `by_payee` summary, top-level `coverage`, note extended. The schema stays `arp.x402-outcomes/7`.
- `apps/sponsor/src/x402-funding-cache.ts`: reads at start, after each append and every 6 h, never in a request. `ARP_X402_FUNDING=off` turns it off.
- `scripts/build/build-x402-feed.ts`; feed rebuilt (`apps/web/public/feeds/x402-outcomes.json`).
- `scripts/measure/x402-funding-live.ts` → `data/measurements/x402-funding-2026-12-15T1054.json`: OneSource payment, 1 payer, 1 funder 534 s before, not a rail. Rail test: the 5 Coinbase-tagged addresses are not rails (0 or 1 USDC transfers out in a day); the busiest sender is one (157 destinations in its hour).
- Web: `FundingCard` on `/x402?u=` and `/x402?payee=`; `X402Funding.test.tsx` renders Felix's shape (14 of 21, 99.5 %, 8 funders) and asserts no verdict word.
- Docs: `x402-feed.md` § Where the payers' money came from, glossary and `search-and-score` floor wording, sponsor README, CLI changelog. ADR `0218`.

## Surprises

- `https://mainnet.base.org` answered every `eth_getLogs` with `-32011 request limit reached`, so logs come from PublicNode (50,000 blocks a call, recent history only).
- `https://sepolia.base.org` failed the payment read on 2026-12-15, so the committed test feed was not rebuilt. The build refused to write, as it should.
- Basescan's labelled Coinbase wallets hardly move USDC on Base. The rail test runs, but it is not validated against exchanges.
- The CLI bundle was built before the source was reformatted. `packages --check` caught it on the verifier run, and every changed line was formatting.

## Decisions made

- **Schema stays 7**: the installed hooks (0.0.11, 0.0.12) accept 5 to 7 only, and fields added without a version bump have been this feed's rule since ADR `0188`. ADR `0218` point 5.
- **Logs at PublicNode, overridable per chain** (`ARP_X402_LOGS_RPC_<id>`). ADR `0218` point 6.
- **Block times computed at 2 s per block on Base**, not read. ADR `0218` point 8.
- **A failed read gives `funding: null` plus a reason, never a partial figure.** ADR `0218` point 3.

## Rules touched

- `.claude/rules/claims.md`: sufficient. Every figure traces to the measurement script, and the commenters' figures are marked as theirs.
- `.claude/rules/security.md`: sufficient. The new host is listed in the sponsor README, the reads are public-client only, and nothing signs.
- `.claude/rules/code.md`: the new tests have uncommented `as Hex`/`as X402EndpointSummary` casts. This matches existing test practice (77 of 84 `as Hex`/`as Address` in protocol tests on `dev` carry no comment), so the rule and the tests disagree repo-wide.
- `.claude/rules/workflow.md`: the evidence-ladder sentence was missed on the first pass. Put it in the task file header when the task is opened.

## Suggestions for future tasks

- Rebuild `packaging/` as the last step before committing a change to anything the CLI bundles; formatting alone makes it stale.
- `docs/22` line 322 says 0 hosts are ours, but `node-outbound.ts` prints 1 (`arp.intuition.box`, `apps/mcp/src/server.ts:276-278`) and exits on it. This predates the task. It is a known defect in `STATE.md`.
- `ARP_X402_*` variables are documented in the sponsor README, not in `.env.example`. Either amend `security.md`'s ".env.example on every new variable" or backfill.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (paid x402 calls), corroborated tier. It does not move ARP up: it shows, from observed `Transfer` logs on Base, whether the distinct wallets that tier counts share a funder. `coverage` shows the whole live feed (1 endpoint, 1 payee, 2026-12-15) sits below the 3-wallet floor.
