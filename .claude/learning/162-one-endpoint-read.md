# 162 — one endpoint's part of the x402 feed, for a check before a payment

**Task:** `docs/tasks/173-one-endpoint-read.md`
**Completed:** 2026-12-22
**Commit:** `eca3cd83` (branch `task-173-endpoint-read`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/x402-endpoint-read.ts` — `x402EndpointCanonical` (`redactEndpointUrl` then
  `normaliseToolUrl`, `null` on no redacted form) and `x402EndpointRead`, schema `arp.x402-endpoint/1`; exported from
  `index.ts`. `movesTheOrder` in `x402-feed.ts` exported, body unchanged.
- `apps/sponsor/src/routes/line.ts` — `GET /x402/endpoint?u=`; `currentX402Feed` shared with the feed route, so both
  answer from one assembly; `publicRead` (CORS `*`, `no-cache`) on 200, 400 and 503. `X402_FEED_PATH` moved here,
  re-exported from `service.ts`; dispatch and both 404 route lists updated.
- `apps/web/public/docs/x402-feed.md` — section "One endpoint, without the whole feed": shape, `curl`, where the URL goes.
- Tests: 3 in `packages/protocol/test/x402-endpoint-read.test.ts` (new file at 100% lines and functions), 1 in
  `apps/sponsor/test/service.test.ts` (after a real `/line`, values in `u` removed, equal to the feed's entries, unseen
  200, three bad `u` 400, no feed 503, CORS on each).
- `packaging/claude/arp/bin/arp.js` — regenerated.

## Surprises

none worth recording. The redacted canonical keeps query keys with empty values (`?a=&b=`), so a caller passing the URL
as called lands on the feed's key without reducing it.

## Decisions made

- **The URL asked about reaches the sponsor; nothing stores it; the hook keeps the whole feed** — ADR
  `.claude/choices/0221-one-endpoint-read-on-the-sponsor.md`. The doc names the host log as the residual exposure and the
  whole feed as the private route.
- **Unseen endpoint is 200 with `summary: null`**, not 404 — the absence is the answer.

## Rules touched

- `.claude/rules/security.md` — sufficient. Public read-only GET, no signature, no write; `u` validated through the
  existing redaction (scheme, credentials, host); response is JSON derived from the public feed only.
- `.claude/rules/claims.md` — sufficient. Rule 6: the doc's `curl` is a usage instruction with no printed result
  asserted; the task file schedules running it after `main` deploys. That run is owed and should be recorded.
- `.claude/rules/code.md` — sufficient; no `any`, no casts in the new module, no dead code.

## Suggestions for future tasks

- After the merge to `main` and redeploy, run the doc's `curl` against `sponsor.arp.intuition.box` and record what it
  printed in the doc, dated, as the feed section already does for its own two queries.
- A route that reuses the feed's assembly should share the function, not copy it: `currentX402Feed` is the pattern.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column (paid x402 calls), corroborated tier: it makes the existing tier readable by a third-party pre-payment check
one endpoint at a time, adds no fact, and so does not move ARP up the ladder, only widens who can read it.
