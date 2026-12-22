# Task 177 — the public record, on the endpoint's page

**Status:** complete 2026-12-22 on `task/177-observed-on-page` (`4714b881`, `a6fb2f5e`); `task-verifier` PASS on the second round, post-mortem `.claude/learning/166-observed-on-the-endpoint-page.md`. Maxime's question, 2026-12-22: « je voit ca sur le
front ? » — no, until this task: `/x402?u=` read the feed only. The follow-up of task 176, ADR `0222`, ADR `0223`.
**Evidence ladder:** hire column (paid x402 calls), observed tier. The endpoint's page now shows what the chain and a
third party's list say about it before anyone has written a line. It moves ARP up the ladder in what a reader sees
before a line, and moves no order.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`. Gates: `apps/web` (`tsc -b`, lint, test, `check:tokens`).
`apps/web/nginx.conf` is outside every gate: it was not run through `nginx -t` (no Docker daemon on the machine).
**Required skills:** `arp-contributing`.

## Why

Task 176 put `observed` on `GET /x402/endpoint` at the sponsoring service. Nothing on the site read it.

## What changed

- `apps/web/src/services/x402-observed.ts`: reads the `observed` part field by field (a part not of the shape is
  unread, never guessed), whether a part is still being read, and the fetch through this site.
- `apps/web/src/hooks/use-x402-observed.ts`: asks again every 5 s while a part says `being read`, at most 24 answers
  in all (about two minutes), then stops.
- `docs/30_THE_POSITIONING.md`: a dated amendment, the figures are served (task 176) and shown (task 177).
- `apps/web/src/components/x402/X402Parts.tsx`: `ObservedCard`, « On the public record », two parts kept apart:
  the x402 list over 30 days, named from the address ARP read it at (Coinbase's today), (calls, paying wallets, its update day and the day ARP read it) and the chain over
  the service's window (payments, paying wallets, came back, largest payer, volume, the payee linked to the explorer).
  Each figure's definition is in a `Hint`; an unread part says why.
- `apps/web/src/pages/X402EndpointPage.tsx`: the card in the facts column after « Paid through ». No card when the
  service's answer carries no `observed`.
- `apps/web/nginx.conf`: `location = /x402/endpoint` forwards to the sponsoring service, path and query unchanged,
  without the visitor's Origin and cookies; no snapshot stands in. `apps/web/vite.config.ts` forwards the same path in
  development.
- `ui-reviewer` PASS, three minor findings, all fixed: a docstring that described the page's null branch, a list name
  hardcoded while its source was parsed, no dev proxy.
- Tests: 7 in `src/services/__tests__/x402-observed.test.ts`, 4 in `src/pages/X402EndpointPage.test.tsx`.

## Privacy

The endpoint's URL is already in the page's address. It reaches the sponsoring service through the site's proxy, as
`GET /x402/endpoint?u=` does for any reader (task 173), and the service keeps nothing of the request. No text the user
typed elsewhere is sent.

## Not done, on purpose

No figure reaches the payee page (`/x402?payee=`), the feed, the hook, or any order. No verdict word.

## Do not do in this task

No change to the sponsor, the feed's schema, the floor or the score.
