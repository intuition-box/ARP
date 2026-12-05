# 142 — The x402 path, end to end, for someone who isn't us

**Task:** `docs/tasks/154-the-x402-path-for-a-stranger.md`
**Completed:** 2026-12-05
**Commit:** `41bf6d06` (branch `task/154-x402-path`, from `origin/dev`)
**Verifier verdict:** PASS

## What shipped

- `apps/hook/src/classify.ts`, `packages/protocol/src/activity.ts` — `paid_worked`: a settlement with content back, was `ok`.
- `apps/hook/src/x402-call.ts`, `packages/protocol/src/x402-local.ts` — every x402 call kept in `~/.arp/x402-calls.jsonl` (redacted URL, settlement, `402` terms joined from the same call or the session's `payment_required` row within 10 min); proposal text naming what becomes public, payer included; `arp-x402: <tx> worked|failed <reason>|no` read on `Stop`. No network.
- `apps/cli/src/share.ts`, `apps/mcp/src/line.ts`, `apps/cli/src/cli.ts` — `decideX402` under the existing sharing choice; `arp share send` writes them; `arp line --x402 <tx>`; `arp address`.
- `apps/sponsor/src/x402-feed-store.ts`, `routes/line.ts`, `service.ts`, `main.ts` — the service appends each x402 line whose payment level it created, serves `GET /feeds/x402-outcomes.json`, seeded once from the committed snapshot.
- `apps/web/nginx.conf` — the site proxies the feed to the service, snapshot on failure.
- `scripts/build/build-x402-feed.ts`, `packages/protocol/test/x402-feed-verified.test.ts` — rebuild filters on the level's creator (`arp.sponsor`, `arp.sponsorV1`); a test shows append and rebuild agree.
- `apps/web/src/pages/X402EndpointPage.tsx`, `services/x402-endpoint.ts` — `/x402?u=`, linked from `LastPurchase`, `ClaimList`, `AgentClaims`.
- `apps/web/src/components/onboarding/X402Steps.tsx`, `services/x402-start.ts`, `hooks/use-usdc-balance.ts`, `hooks/use-x402-feed.ts` — `/start/x402` with live state.
- `apps/web/public/docs/try-x402.md` (new) and the doc set the task listed; `apps/cli/CHANGELOG.md` Unreleased.
- `data/measurements/outside-lines-2026-12-05T1033.json` — 0 lines and 0 of 27 deposits from outside wallets since 2026-11-11.

## Surprises

- The chain hangs every reason for one outcome on the same T3, so a rebuild from the chain alone gave two failed lines each other's reasons; the signed request's reason had to win (ADR `0206` §11).
- The hook's per-file 90 % threshold failed on `x402-call.ts` until its paths were tested in process (`x402-call.unit.test.ts`); a subprocess test does not count for `bun test` coverage.
- Claude Code passes an MCP result's content, not its `_meta`, so a settlement only in `_meta` is never seen.

## Decisions made

- **Eleven choices** (class, local store, term join order, consent reuse, closed answer line, MCP calls waited on, no payer and no wallet link, service keeps the feed, proxy not redirect, feed = levels the service created, signed reason wins). ADR: `.claude/choices/0206-the-x402-path-for-a-stranger.md`.
- **C (wallet link) skipped**: a new signature site and gas row; default payer is the agent key (user decision 3).
- **G (`by_payee`) not done.**

## Rules touched

- `.claude/rules/security.md` — sufficient: no new signature site and no new signing row; the line request (v6) is unchanged.
- `.claude/rules/claims.md` — sufficient: check 6 held; the stranger's GraphQL query in `x402-feed.md` was run before writing and re-run by the verifier on 2026-12-05 (two levels for `arp.sponsor`, Base 2026-12-04 and Base Sepolia 2026-11-11, sponsor holds both).
- `.claude/rules/code.md` — sufficient; the per-file `bun test` threshold caught the gap.

## Suggestions for future tasks

- Not run: the timed clean-machine run with a real Base payment (worked and failure). It is the user's, and it is the task's first acceptance item.
- When `/line` writes an x402 line but does not append it (level pre-created, or a `skip` from `x402RecordOfSponsoredLine`), log it: the task's decision 4 (3) says the missing part is reported, and today it returns silently.
- The committed snapshot (`apps/web/public/feeds/x402-outcomes.json`, the nginx fallback) has no `verified_by`; rebuild it so the fallback matches the served schema.
- For a stateful hook feature, write in-process unit tests from the start; the per-file threshold ignores subprocess runs.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Hire column, observed tier (a payment read from its own chain's transfer log by ARP's sponsoring service, not written by the payer, plus the agent's declared outcome), and it does not move ARP up yet: it removes the hand-typed fields that kept strangers from producing such records, but `outside-lines.ts` on 2026-12-05 still counts 0 lines from an outside wallet, and corroborated needs 3+.
