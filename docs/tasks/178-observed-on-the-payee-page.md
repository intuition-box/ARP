# Task 178 — the public record, on a payee's page

**Status:** complete 2026-12-22 on `task/178-observed-on-payee` (`98d17a7e`, `0759423e`); `ui-reviewer` PASS (one docstring widened), `task-verifier` PASS, post-mortem `.claude/learning/167-observed-on-the-payee-page.md`. Maxime's go, 2026-12-22: « non, fais la carte sur la
page payee » (no to the hook sending an endpoint URL out; yes to this). Follows task 177, ADR `0222`, ADR `0223`.
**Evidence ladder:** hire column (paid x402 calls), observed tier. A payee's page now shows what a third party's list and
the chain say about the address before anyone has written a line. It moves ARP up in what a reader sees before a line,
and moves no order.
**Rules:** `code.md`, `ui.md`, `security.md` (a public route that queues a chain read), `claims.md`, `workflow.md`.
Gates: `packages/protocol` lint and test, `apps/sponsor` lint and test, `apps/web` (`tsc -b`, lint, test,
`check:tokens`), `apps/cli` test, `check:node`, `packages --check` (the CLI bundles the protocol package, so
`packaging/claude/arp/bin/arp.js` is regenerated). `apps/web/nginx.conf` is outside every gate and was not run through
`nginx -t`.
**Required skills:** `arp-contributing`.

## What changed

- `packages/protocol/src/x402-observed.ts`: `x402ListedByPayee` groups the list by payee on one network and asset: how
  many resources name the address, their calls summed, the latest update. Payers are not summed, since one wallet can
  pay several resources. `X402PayeeObserved` and its note.
- `apps/sponsor/src/x402-observed-cache.ts`: the grouping is built once per list read; `observedForPayee` reads the
  chain only for an address the list names or the feed's `by_payee` holds (same network), else `chain_unread`
  `NOT_A_PAYEE`. While the list's first read is under way, an address the feed does not hold says `being read`.
- `apps/sponsor`: `GET /x402/payee?address=` (400 on a non-address, 503 when the public record is not read on this
  service), any origin, like the feed.
- `apps/web`: `Observed` (shared, in `X402Parts.tsx`) for an endpoint or a payee; the card shows `resources` and no list
  payer figure for a payee, with its own `Hint`; on `/x402?payee=` after the payee check. `nginx.conf` forwards
  `/x402/endpoint` and `/x402/payee` (one regex location); `vite.config.ts` the same in development.
- `apps/web/public/docs/x402-feed.md`: the payee route.
- Tests: 2 in `packages/protocol/test/x402-observed.test.ts`, 3 in `apps/sponsor/test/x402-observed-cache.test.ts`, 1 in
  `apps/sponsor/test/service.test.ts`, 2 in `apps/web/src/services/__tests__/x402-observed.test.ts`, 1 in
  `apps/web/src/pages/X402PayeePage.test.tsx`.

## Privacy

The address is already in the page's address and is public. Nothing the user typed elsewhere is sent.

## Do not do in this task

No change to the feed's schema, the floor, the score or any order. No verdict word. No chain read for an address that
neither the list nor the feed names.
