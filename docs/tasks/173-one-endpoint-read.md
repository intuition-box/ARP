# Task 173 — one endpoint's part of the x402 feed, for a check before a payment

**Status:** complete 2026-12-22 on `task-173-endpoint-read` (`eca3cd83`); `task-verifier` PASS, post-mortem `.claude/learning/162-one-endpoint-read.md`. Maxime's go, 2026-12-22. ADR `0221`.
**Evidence ladder:** hire column (paid x402 calls), corroborated tier. It makes the corroborated tier readable by a
third-party check at the moment before a payment, one endpoint at a time. It does not add a fact and does not move ARP up
the ladder. It widens who can read the tier.
**Rules:** `code.md`, `security.md` (a new public route, read-only, any origin), `claims.md`, `workflow.md`. Gates:
`packages/protocol` lint and test, `apps/sponsor` lint and test, `apps/web` (`tsc -b`, lint, test, `check:tokens`; the doc
changed), `check:scripts`, `test:scripts`, `apps/cli` test, `check:node`, `packages --check`.
**Required skills:** `arp-contributing`.

## Why

A check that runs before an x402 payment, built by someone else, would today download the whole feed and reduce URLs
itself to read one endpoint's figures.

## What changed

- `packages/protocol/src/x402-endpoint-read.ts`: `x402EndpointCanonical(url)` (the feed's key: `redactEndpointUrl` then
  `normaliseToolUrl`, `null` when there is no such form) and `x402EndpointRead(feed, canonical, feedPath)`, schema
  `arp.x402-endpoint/1`. `movesTheOrder` in `x402-feed.ts` is exported for it, unchanged.
- `apps/sponsor`: `GET /x402/endpoint?u=`, assembled by the same `currentX402Feed` as `GET /feeds/x402-outcomes.json`;
  any origin, `no-cache`; 400 `rule: "u"` on a URL with no redacted form, 503 when no feed is kept. `X402_FEED_PATH` moved
  to `routes/line.ts` and is re-exported from `service.ts`.
- `apps/web/public/docs/x402-feed.md`: section « One endpoint, without the whole feed », with the shape, the `curl`, and
  where the URL goes.
- Tests: 3 in `packages/protocol/test/x402-endpoint-read.test.ts` (the key, the read equals the feed's entries, below the
  floor and unseen), 1 in `apps/sponsor/test/service.test.ts` (served after a real `/line`, values in the URL removed,
  equal to the feed's entries, unseen 200, three bad `u` 400, no feed 503, CORS on each).
- `packaging/claude/arp/bin/arp.js` regenerated.

## Not done, on purpose

The hook keeps reading the whole feed: the URL about to be paid stays on the machine (task 157). No web page calls the
route. The `curl` in the doc runs against the live service only once `main` is deployed. Running it then, and saying what
it printed, is the first step after the merge.

## Do not do in this task

No change to the feed's schema, the floor or the score. No verdict word. No storage of the URL asked about.
