# 0208 — The x402 feed counts by payee, on one network

**Status:** Accepted
**Date:** 2026-12-05
**Triggered by:** `docs/tasks/156-x402-by-payee.md`, the user's go of 2026-12-05

## Context

The x402 outcomes feed (ADR `0159`, kept by the sponsoring service since ADR `0206`) aggregates its records by endpoint
only, `by_endpoint`, keyed by `endpoint_canonical`. A payment-link product that keys everything by the payee address
said in public that an address view is what it lacks. Each record already carries `pay_to`, read from the transfer's
log, so the feed holds the facts; what it lacked was the aggregate, and a page.

## Decision

1. **`by_payee`, keyed by the checksummed `pay_to`.** EIP-55, whatever case the log gave, so a reader looks it up with
   the address as wallets print it.
2. **One network, named in the feed.** `by_payee` counts only the records on `by_payee_network`: Base `eip155:8453` in
   the main feed, Base Sepolia `eip155:84532` in the test feed (`build-x402-feed.ts --test`). One address on two chains
   is two accounts, and `claims.md` forbids adding across chains; naming the network in the file keeps the one context
   visible. The main feed reads Base alone by default, so today this filters nothing there.
3. **The same counting rules as `by_endpoint`, by the same code.** One function (`summariesBy` in
   `packages/protocol/src/x402-feed.ts`) counts both: a record counts only when `payee_check` is not `unchecked`
   (ADR `0189`), the rest in `unchecked`; a failure whose reasons are all on the buyer's side is in `buyer_side`, never
   `failed` (ADR `0205`). Over one network the two aggregates add up to the same totals, and a test says so.
4. **`endpoints` lists only the counted records' endpoints.** An endpoint whose payment to this address no reading of
   its own `402` confirmed is not listed under it: that link between the endpoint and the address is exactly what
   `unchecked` says nobody checked.
5. **Schema 6.** `verified_by` was added to version 5 without a bump because it is a flag a reader can ignore; a new
   aggregate is a new thing to read, and a reader that pins the schema should see it. No other field changed.
6. **Built in `assembleX402Feed`,** which both the sponsoring service's `GET /feeds/x402-outcomes.json` and the rebuild
   from the chain end in, so neither can drift. The existing agreement test (task 154) now compares `by_payee` too.
7. **One page, two views.** `/x402?payee=0x…` beside `/x402?u=…`, one route, the shared pieces moved into
   `components/x402/X402Parts.tsx`. The payee page lists the endpoints with each endpoint's own counts (over every
   payee its readings named, said in a `Hint`): the feed has no per-endpoint-per-payee figure and the page recomputes
   none. An endpoint's record links its payee only when the feed counts that payee on that network.

## Alternatives considered

- **Key by CAIP-10 (`eip155:8453:0x…`)** — exact across chains, but the reader asked for the address, and the feed reads
  one network in each file anyway. A field naming the network gives the same safety with the plain key.
- **Sum every network under the address** — refused: `claims.md` check 2.
- **List every endpoint seen with the address, checked or not** — refused: it would assert a link the payee check exists
  to confirm.
- **Recount per endpoint and payee in the browser** — refused: every figure on the page is the feed's own (task 154).
- **No bump, as for `verified_by`** — a reader that checks the schema would not know a new aggregate was there.

## Consequences

**Positive:**
- A reader keyed on the payee gets its counts in one lookup, with the endpoints that named it.
- The rule that counts both aggregates is one function.

**Negative:**
- A reader that pins `arp.x402-outcomes/5` refuses the new file until it accepts `/6`. `scripts/measure/signal-proofs.ts`
  accepts `/4` to `/6`.
- Until the sponsoring service is redeployed, the site proxies a schema 5 feed with no `by_payee`: the payee page then
  lists the records and shows no counts.

**Neutral (worth knowing):**
- Both feeds hold one record each today (built 2026-12-05): one payee in each.

## References

- Related rule: `.claude/rules/claims.md` (checks 2 and 6)
- Related doc: `apps/web/public/docs/x402-feed.md` (By payee; One payee, one endpoint, with curl and jq), `apps/web/public/docs/web-app.md`
- Related ADR: `0159`, `0189`, `0205`, `0206`
- Post-mortem: `.claude/learning/144-x402-by-payee.md`
