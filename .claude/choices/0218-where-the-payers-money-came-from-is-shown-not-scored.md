# 0218 — Where an x402 endpoint's payers got their money is shown beside them, never scored

**Status:** Accepted
**Date:** 2026-12-15
**Triggered by:** `docs/tasks/167-where-the-payers-money-came-from.md`, Maxime's brief from public exchanges on dev.to
(2026-12-04 to 09) and his decisions of 2026-12-15 on the look-back, the hop and payers below 3.

## Context

ARP counts an outcome from 3 distinct wallets (ADR `0143`), never the amount. Distinct wallets are not distinct
people: one holder can fund many. A commenter's measurement of one x402 gateway (his figures, not ARP's) had 14 of 21
payers funded by the gateway's own collection address, carrying almost all the volume; every record would have been
true and would have cleared ARP's floor. ARP said in public it would show this before scoring it. A second commenter
pointed out that on a public index of Base x402 sellers most have 3 or fewer payers, so the floor reads as volume,
not trust, and asked the feed to say how much of it sits below the floor.

## Decision

1. **A `funding` object per summary** in `by_endpoint` and `by_payee`, read from the paying chain's USDC `Transfer`
   logs by `packages/protocol/src/x402-funding.ts`, by the eight rules in that file and in `docs/x402-feed`: the
   funding transfer is the last in at or before the first payment; one hop; payee-funded volume by the payee's share
   of the payer's money at each payment, never recomputed; payers by majority funder; refunds to the funder; a rail
   is a funder that reached 50 or more destinations in the hour before; synchrony within 60 minutes and exact
   repeated amounts. **Display only**: no score, `SCORE_VERSION` or floor reads it, and no field names a verdict.
2. **Maxime's decisions, 2026-12-15:** a 30-day look-back before each payer's first payment
   (`FUNDING_LOOKBACK_DAYS`), one hop and no second, and the block shown whatever the number of payers.
3. **A failed read writes `funding: null` and `funding_unread` with the reason**, never a partial figure, and never
   drops a record.
4. **`coverage`** at the top of the feed: endpoints and payees where no outcome is said by 3 distinct paying wallets,
   counted as `by_endpoint` counts and per outcome as ADR `0143` does, worded everywhere as "too few wallets to move
   the order". The glossary and the search doc no longer say "do not rely on it" below the floor, which implied
   relying on a line above it.
5. **The schema stays `arp.x402-outcomes/7`**, against the spec's "schema bump": the fields are added, none changes
   meaning, and that has been this feed's rule since ADR `0188` (`signed_request` on 3, `verified_by` on 5,
   `backed_by` on 7). The hook CLI 0.0.11 and 0.0.12 installed accept versions 5 to 7 only
   (`X402_PAY_SCHEMAS`); a bump to 8 would turn off every installed hook's pay-time sentence for a field it does not
   read.
6. **The logs are read at PublicNode** (`https://base-rpc.publicnode.com`, 50,000 blocks a call), not at
   `https://mainnet.base.org`, which the payment check uses: on 2026-12-15 it answered each `eth_getLogs` sent to it
   (spans of 1,000, 2,000 and 5,000 blocks) with `-32011 request limit reached`. `ARP_X402_LOGS_RPC_<chain id>` names another. Free,
   no key. Its recent history only: an archive range asks for a token, so a payment older than what it keeps gives
   `funding: null` with the reason.
7. **In the sponsoring service the read never runs in a request.** `X402FundingCache` reads at start, after each
   appended record and every 6 hours, one read at a time; a summary the last read did not cover says `being read`.
8. **Block times are computed, not read**: 2 s per block on Base and Base Sepolia (`FUNDING_BLOCK_SECONDS`), from the
   first payment's block and time. A network not in that table gets no figure.

## Alternatives considered

- **Bump the schema to 8**, as the spec said: rejected, point 5.
- **Read every block's timestamp**: one more call per log for a value the OP Stack fixes; rejected.
- **The full rail test (destinations that pay many payees)**: needs a second hop on every destination; the measured
  half is built and the other half is stated as not read.
- **Count a transfer to the payee as a refund**: it cannot be told from a payment no line was written about, so only
  a transfer back to the funder counts; when the funder is the payee, that covers it.
- **Felix's (rail, payee) children under the endpoint, with "unkeyed rail"**: a different unit, the scheme and
  network of each `402` offer; left to a later task rather than folded into this object.

## Consequences

**Positive:**
- A reader sees "14 of 21 funded by the payee, 99.5 % of the volume" beside the payer count, with each figure's
  definition, before ARP decides whether it should ever count.
- The floor is described as what it is everywhere it shows.

**Negative:**
- Per payer, 26 `eth_getLogs` cover the 30-day look-back, and both directions are read on from the first payment to
  the chain's head in 50,000-block spans, plus one call per funder for the rail test: fine at today's one record,
  linear in payers and growing with each payer's age.
- The rail threshold (50 in an hour) was not validated on a labelled exchange: the five Coinbase-tagged addresses on
  basescan.org moved at most one USDC transfer out each in a day on Base
  (`data/measurements/x402-funding-2026-12-15T1054.json`), so the run shows the test's output, not that it finds
  exchanges.
- One read failure blanks every summary's figure until the next read.

**Neutral (worth knowing):**
- The CLI bundle carries the module's RPC literals through the core index; the MCP server and the hook never call it
  (`scripts/measure/node-outbound.ts` unchanged: 19 modules, 1 host ours).
- APIbase's declared test wallets are not read in this task.

## References

- Task: `docs/tasks/167-where-the-payers-money-came-from.md`
- Code: `packages/protocol/src/x402-funding.ts`, `packages/protocol/src/x402-feed.ts`, `apps/sponsor/src/x402-funding-cache.ts`
- Docs: `apps/web/public/docs/x402-feed.md` § Where the payers' money came from
- Related ADR: `0143` (the floor), `0188` (fields added without a version), `0206` (the feed the service keeps), `0208` (`by_payee`)
