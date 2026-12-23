# 197 — `docs/27` says the hosted sponsor's mainnet sends are on

**Task:** `docs/tasks/208-docs27-sends-on.md`
**Completed:** 2026-12-23
**Commit:** uncommitted (branch `task/208-sends-on`, off `origin/dev` `e68fd1a4`)
**Verifier verdict:** PASS

## What shipped

- `docs/27_THE_PASSAGE_TO_MAINNET.md` §1 row « Sponsor » — task 207's « the sends stay off until
  `SPONSOR_MAINNET_SENDS=on` is set » struck, replaced by a dated reading (2026-12-23 15:06 UTC).

## Surprises

- A sentence written hours earlier (task 207) went stale the same day: the user flipped the env var on Coolify right
  after confirming the first send. A state sentence about a deployed instance's config ages at the speed of the
  operator, not of the repo.

## Decisions made

- **Read the switch through the service, not the config** — an empty `POST /line` is the probe: 503 `mainnet-off`
  (`apps/sponsor/src/chain-config.ts:132`) means off, the signature check's 401 `malformed` means the gate passed.
  It sends nothing and writes nothing. No ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The row claims the gate is open, not that a line was written on 1155.
  Verifier re-read at 15:07 UTC: 401, `rule: signature`, `status: malformed`; `/` reports `chainId: 1155`.

## Suggestions for future tasks

- When `docs/27` states a deployed instance's switch, quote the probe that reads it (the empty `POST /line`) so the
  next reader re-checks it instead of trusting the date.
- "he set" is an inference from the reading plus `.claude/STATE.md` (the switch is his to set); the reading itself
  shows only that the instance runs with sends on.
