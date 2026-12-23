# 196 — `docs/27` says where the hook, the installer and the sponsor stand after task 205

**Task:** `docs/tasks/207-docs27-after-205.md`
**Completed:** 2026-12-23
**Commit:** uncommitted (branch `task/207-docs27-current`, off `92feb1cc`)
**Verifier verdict:** PASS

## What shipped

- `docs/27_THE_PASSAGE_TO_MAINNET.md` §1 « Hook and install » (line 22): mainnet by default since task 205, cited to
  `apps/cli/src/install/targets.ts:147`, `apps/hook/src/line-chain.ts:15`, `apps/mcp/src/session-log.ts:38`, ADRs
  `0236`, `0241`, `0242`; the old installer sentence struck.
- Same file, §1 « Sponsor » (line 23): the hosted service serves 1155 alone (`data/deployments/1155.json` `sponsorUrl`,
  ADR `0241`), its four paid classes (ADRs `0230`, `0232`, `0237`, `0240`) within 5 TRUST a day (ADR `0228`), sends off
  until `SPONSOR_MAINNET_SENDS=on`; `SPONSOR_CHAIN_ID = 13579` struck.
- Same file, §3 row 3 (line 65): « not ported » and « left for the launch » struck, task 205 added.

## Surprises

- The unstruck « keeps the `ARP_TARGET=testnet` it wrote » on line 22 is a hit for the task's own grep check, and is
  correct: it is a current fact about installs from before 0.0.17 (ADR `0241`, line 51), not stale wording.
- « The user confirmed the first send (ADR `0228` item 6) »: item 6 states the condition; the confirmation itself is
  recorded in `.claude/STATE.md` line 3 and in commit `92feb1cc`, not in the ADR's text.

## Decisions made

- nothing notable.

## Rules touched

- `.claude/rules/claims.md` — sufficient. Every cited line matched on disk; the sends are not called on, the content
  server is not called redeployed (line 21 untouched), and the four paid classes match `security.md`'s 1155 row.
- `.claude/rules/workflow.md` — sufficient.

## Suggestions for future tasks

- When a task's grep check must allow a true current sentence that reuses the old string, say so in the check.
- A user confirmation recorded only in `STATE.md` and a commit message could be added as a dated line to the ADR it
  satisfies, so a citation to the ADR finds it.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: a checklist brought up to date that writes nothing on chain, so it moves ARP up no tier.
