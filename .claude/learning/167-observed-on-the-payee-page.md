# 167 — The public record, on a payee's page

**Task:** `docs/tasks/178-observed-on-the-payee-page.md`
**Completed:** 2026-12-22
**Commit:** `98d17a7e`, docstring `0759423e` (branch `task/178-observed-on-payee`)
**Verifier verdict:** PASS (first round)

## What shipped

- `packages/protocol/src/x402-observed.ts` — `x402ListedByPayee` groups the list by checksummed `pay_to` on one network and asset: resources, calls summed, latest update. Payer figures are left out, not summed. `X402PayeeObserved` and its note.
- `apps/sponsor/src/x402-observed-cache.ts` — the grouping is built once per list read. `observedForPayee` queues a chain read only for an address the list names or the feed's `by_payee` holds on the same network; any other gets `NOT_A_PAYEE`, or `being read` while the list's first read is under way. No read is queued for it in either case.
- `apps/sponsor/src/routes/line.ts`, `service.ts` — `GET /x402/payee?address=`: 400 on a non-address, 503 when the service does not read the record, any origin like the feed.
- `apps/web/src/components/x402/X402Parts.tsx` — `Observed` is shared by both pages. The card shows `resources`, and for a payee no list payer figure, with its own `Hint`. `X402PayeePage` shows it after the payee check.
- `apps/web/nginx.conf` uses one regex location for `/x402/(endpoint|payee)`. `vite.config.ts` has the matching dev proxy.
- `apps/web/public/docs/x402-feed.md` — documents the route. `packaging/claude/arp/bin/arp.js` is regenerated.
- Tests: protocol 2, cache 3, service 1, web service 2, page 1.

## Surprises

None worth recording. Task 177 already had the shape, so this task only added the subject and an allowlist.

## Decisions made

- **The allowlist is the list plus the feed's `by_payee`**, on the cache's network. The route is public and takes a free address, so this allowlist is what keeps a caller from picking which address the service reads on chain. It follows ADR `0222`, so it needed no new ADR.
- **Payers are not summed across resources.** One wallet can pay several resources, so a summed figure would count nothing real.

## Rules touched

- `.claude/rules/security.md` — sufficient. The route adds no signature and does not change the bound on which addresses get read.
- `.claude/rules/ui.md`, `code.md`, `claims.md` — sufficient.

## Suggestions for future tasks

- `docs/30_THE_POSITIONING.md:24-26` says where the observed figures are shown and names only the endpoint's page. It is not false, but the next amendment there should add `/x402?payee=` and `GET /x402/payee`.
- `nginx.conf` is outside every gate. When a location changes to a regex, run `nginx -t` in the container before deploying.
- `apps/web/src/pages/X402EndpointPage.tsx` ends with an extra blank line, left over from moving `Observed`. Lint does not flag it.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier. A payee's page now shows what a third party's list and the chain record about the address, records the actor did not write, before anyone has written a line. This moves ARP up in what a reader can see before a line exists, and it changes no order.
