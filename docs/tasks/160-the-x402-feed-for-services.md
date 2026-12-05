# Task 160 — The x402 feed for the services that read it

**Status:** complete 2026-12-05 on `docs/160-x402-feed-for-services` (from `origin/dev` `1ebb0684`; docs `c07a9cb0`,
`61444398`). `task-verifier` PASS on the second run, post-mortem `.claude/learning/148-the-x402-feed-for-services.md`.
**ADR:** none (docs only).
**Post-mortem:** `148`.
**Rules:** `claims.md`, `workflow.md`. Docs only: the commands quoted are run before they are written.
**Required skills:** `arp-contributing` (tone).

## Why

The last task of the 2026-12-05 x402 plan (tasks 156 to 159). Once the feed per payee and the facts at pay time are
live, a service that reads the feed needs the commands for "this endpoint" and "this payee", and the people who asked
for those pieces need to hear they exist. Live since the 2026-12-05 redeploy and CLI 0.0.10.

## Build

1. `apps/web/public/docs/x402-feed.md`, "One payee, one endpoint, with curl and jq": the two commands also return
   `refused_records`, a refused attempt's `null` fields are explained, and the paragraph saying the address served
   schema 5 "until the sponsoring service is redeployed" is replaced by a dated run against the live schema 7 feed.
2. `docs/34`: a dated read of both x402 feeds at schema 7 beside the 2026-12-04 table.
3. Outreach drafts in the private business-dev repository, not sent: send21, Felix, Elijah; Frits held until a line
   from a wallet outside ARP reaches the main feed. Nothing private enters this repository.

## Do not do in this task

- Send anything, or contact anyone.
- Change the feed, the hook or the sponsor.

## Acceptance

- Both commands, run as written against `https://arp.intuition.box/feeds/x402-outcomes.json`, print what the doc says.
- No sentence left saying the address serves schema 5 or waits on a redeploy.
