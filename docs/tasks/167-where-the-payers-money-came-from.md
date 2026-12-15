# Task 167 — Where an x402 endpoint's payers got their money, and how much of the feed can move an order

**Status:** complete 2026-12-15 on `task-167-funding-origin` (`ef7c9076`, `b6fc36de`), `task-verifier` PASS, post-mortem `.claude/learning/156-where-the-payers-money-came-from.md`. Follow-ups below stay open. Brief from Maxime, from public exchanges on dev.to
(2026-12-04 to 09) under ARP's post "Twenty-one payers, and fourteen of them were the seller". Written as 165 in a
private plan; renumbered 167 because 165 is PayCheck's attribution and 166 the Desktop search.
**ADR:** `0218`.
**Rules:** `code.md`, `claims.md` (never a verdict about a seller), `security.md` (third-party addresses shown
publicly), `portability.md`, `ui.md`, `workflow.md`. Gates: `packages/protocol`, `apps/sponsor`, `apps/web` (`tsc -b`,
lint, test, `check:tokens`), `check:scripts`, `test:scripts`, `apps/cli` (the bundle carries the core index).
**Required skills:** `arp-contributing`.

**Evidence ladder:** hire column (paid x402 calls), corroborated tier; it does not move ARP up. It shows, from observed
`Transfer` logs on Base, whether the distinct wallets that tier counts share a funder, and `coverage` shows the whole
live feed (1 endpoint, 1 payee, measured 2026-12-15) sits below the 3-wallet floor.

## Why

1. ARP counts an outcome from 3 distinct wallets, never the amount (ADR `0143`). Distinct wallets are not distinct
   people: one holder can fund many.
2. A commenter (Felix, dev.to) measured three days of one x402 gateway: 89,935 payments from 21 addresses, 14 of them
   funded by the gateway's own collection address and carrying almost all the volume. His figures, not checked by
   ARP. Every record would have been true and would have cleared ARP's floor.
3. ARP's post said it would **show this before scoring it**. This task builds the display.
4. A second commenter (Phoenix, dev.to, on a public index of Base x402 sellers, his figures) found most sellers have
   3 or fewer payers in 30 days, so the floor reads as volume, not trust; that payer counts barely move while funder
   counts cost something to fake; that payers and calls give two different orders; and that about 15 % of payees
   serve more than one host. He asked the feed to publish its coverage, so a missing mark is not read as a signal.

## Maxime's decisions, 2026-12-15

1. **Look-back: 30 days** before each payer's first payment (`FUNDING_LOOKBACK_DAYS`, one constant).
2. **One hop only.** No second hop in this task; the output says where the data stops (`hops: 1`).
3. **The block shows whatever the number of payers**, below 3 included: the facts are still true; the floor is about
   the order, not the display.

## The rules, from the two commenters, kept as given

In `packages/protocol/src/x402-funding.ts` and `apps/web/public/docs/x402-feed.md` § Where the payers' money came
from: the funding transfer is the last in at or before the first payment; one hop; payee-funded volume in proportion
to the payee's share of the payer's money at each payment, never recomputed from later inflows (Dejun Chen's rule);
payers by majority funder at their first payment, and distinct funders; refunds back to the funder; a rail (50 or
more destinations in the hour before) is never clustered through; synchrony within 60 minutes and exact repeated
amounts, as facts.

## What was built

1. **`packages/protocol/src/x402-funding.ts`**: the pure summary (`fundingSummary`), the reads
   (`readFundingInputs`, `readX402Funding`, `x402FundingReads`, `x402FundingFrom`), the constants.
2. **The feed** (`x402-feed.ts`): `funding` and `funding_unread` on every summary in `by_endpoint` and `by_payee`, and
   `coverage` at the top, with `X402_FEED_NOTE` saying both. `buildX402Feed` takes a `funding` read;
   `assembleX402Feed` takes its result. The schema stays 7 (ADR `0218` point 5).
3. **`scripts/build/build-x402-feed.ts`** reads funding on the feed's `by_payee` network.
4. **The sponsoring service** (`apps/sponsor/src/x402-funding-cache.ts`): read at start, after each appended record
   and every 6 hours, never in a request; `ARP_X402_FUNDING=off` stops it.
5. **`/x402?u=` and `/x402?payee=`**: a "Where the payers' money came from" card in the facts column, each figure's
   definition in a `Hint`, the funders of most payers linked to the explorer, "30 days back · one hop". Payers and
   calls were already side by side in the counts card; funders now sit beside payers.
6. **The floor's wording**: `coverage` and the docs say "too few wallets to move the order" and that it says nothing
   of trust. The glossary's "do not rely on it" below the threshold, which implied relying above it, is gone;
   `search-and-score` says the same.
7. **Docs**: `x402-feed.md` (fields, rules, limits, coverage), `apps/sponsor/README.md`, `apps/cli/CHANGELOG.md`.

## Acceptance

1. **Unit tests for every rule, from recorded-shape logs**: `packages/protocol/test/x402-funding.test.ts` (Felix's
   shape, Dejun Chen's top-up, refunds, synchrony, rails, no inflow, ties, paging, failure to `null` with the reason,
   coverage), `apps/sponsor/test/x402-funding-cache.test.ts`, and the route test in `apps/sponsor/test/service.test.ts`.
2. **The real record, rebuilt** (`apps/web/public/feeds/x402-outcomes.json`, with `ARP_SPONSOR` set) and measured by
   `scripts/measure/x402-funding-live.ts` into `data/measurements/x402-funding-2026-12-15T1054.json`. Maxime's
   OneSource payment, checkable on basescan.org:
   - payment `0xba0eea99b12afb5b0a4542d75513fc421097e6d6e5ec5ee53764fa23453aff82`, block 65,944,373, 1000 (0.001 USDC)
     from `0x56BC52C2A0B863C39dBcBE9aC853f301D79bec42` to `0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea`;
   - its one USDC transfer in during the 30 days before: `0xbf5d61944c452fc5fecf4de468fffb9876c6f8dbf3de221e5887ec1cee85f63a`,
     block 65,944,106, 50000 (0.05 USDC) from `0xc634457aD68b037E2D5aA1C10c3930d7e4E2d551`, 534 s before the payment;
   - so: 1 payer, 1 funder, funded by the payee 0 of 1, payee-funded volume 0, funded within the hour 1, refunds 0,
     the funder not a rail (1 transfer out in its hour). `coverage`: 1 endpoint and 1 payee, both with too few wallets.
3. **Felix's shape on the endpoint page**: `apps/web/src/pages/X402Funding.test.tsx` builds a Base Sepolia test feed
   with the protocol's own `fundingSummary` and `assembleX402Feed` from 21 seeded payers, 14 funded by the payee,
   and renders `/x402?u=` and `/x402?payee=`: "funded by the payee 14 of 21", "volume from the payee 99.5 %",
   "funders 8". The committed test feed was not rebuilt: its payment read on `https://sepolia.base.org` failed on
   2026-12-15 ("could not read block 57438623: RPC Request failed"), the same with funding off, so the build refused
   to write, as it should.
4. **The rail test, run once** (same measurement file), against the five addresses tagged "Coinbase 14", "25", "35",
   "36" and "42" on basescan.org's `accounts/label/coinbase` page, read 2026-12-15: none sent USDC in the hour before
   the head, and at most one USDC transfer out each in the last 43,200 blocks (a day), so **none is a rail**. Labelled
   exchange wallets that do not move USDC on Base say nothing about the threshold. For contrast, the address that sent
   USDC to the most distinct addresses over the last 1,200 blocks, `0xF39fDF817eDC78e4709635eCe93D097F71422797` (no
   name on basescan.org's page for it), reached 157 destinations in its hour: a rail by the test. So the test runs and
   splits fan-out as built; that it separates exchanges from seeding wallets is not shown. For Maxime to send to Felix.
5. **Docs**: above.

## Do not do in this task (kept)

No change to the score, `SCORE_VERSION` or the 3-wallet rule; no verdict word ("fraud", "wash", "fake"), checked in the
page test; no clustering through a rail; no funding read on Intuition; no paid indexer or API key.

## Follow-ups, not built here

1. **Felix's unit: (rail, payee) under the endpoint**, one child per `402` offer (scheme, network, recipient, payers,
   dollars), and "unkeyed rail" for a recipient with no row. A different aggregate from `funding`.
2. **Declared wallets** (APIbase publishes its test wallets): "payer is one of the seller's declared wallets", with
   first activity beside each, stronger than an inferred link. Not in this task's scope.
3. **A second hop** on a funder that owns a large share of an endpoint's payers, once real data shows the share.
4. **Validating the rail threshold** against a labelled exchange address that moves USDC on Base.
5. **Rebuilding the committed test feed** once its payment read on Base Sepolia answers again.
