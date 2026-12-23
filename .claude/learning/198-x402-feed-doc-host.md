# 198 — The x402 feed page names the sponsor that serves 1155

**Task:** `docs/tasks/209-x402-feed-doc-host.md`
**Completed:** 2026-12-23
**Commit:** `ce02ea71` (branch `docs/x402-feed-host`, on `origin/dev` `32feb42e`)
**Verifier verdict:** PASS

## What shipped

- `apps/web/public/docs/x402-feed.md` — "Where it is": the 1155 feed is kept by `https://sponsor.arp.intuition.box`,
  which serves 1155 alone (ADR `0237`, ADR `0241`); the site forwards only the mainnet address; testnet's feed is the
  committed copy and grows no longer. `sponsor-mainnet.arp.intuition.box` (planned, never deployed, deleted on
  Coolify 2026-12-23) is no longer named.
- `docs/tasks/209-x402-feed-doc-host.md`, `.claude/STATE.md` row 209 and the Updated line.

## Surprises

None worth recording. The page's prose had followed ADR `0237`'s plan, not ADR `0241`'s reversal of it; nginx.conf had
already moved (task 205).

## Decisions made

- None beyond the task spec.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 5: `sponsor-mainnet` is gone from `apps/web/public`, `apps/web/src`,
  `nginx.conf`, `DEPLOY.md` and `README.md`; the repo-wide grep leaves only the task file, `STATE.md`, ADRs and
  post-mortems (the record), and a fixture `https://sponsor-mainnet.example` in `apps/sponsor/test/service.test.ts`.
- `.claude/rules/workflow.md` — sufficient.

## Suggestions for future tasks

- The rest of `x402-feed.md` still describes testnet as the line's chain: line 79 ("The line itself is written on
  Intuition testnet 13579"), the `FEED=` example at line 260 (the frozen testnet copy), and the audit query at line
  357 (the service's payment levels on 13579). Out of this task's scope; a pass over the page against ADR `0241` and
  ADR `0232` (on 1155 only buyer lines, no agent x402 line) is the follow-up.
