# 206 — `docs/27` says which feeds have a 1155 build

**Task:** `docs/tasks/217-docs27-feeds.md`
**Completed:** 2026-12-23
**Commit:** uncommitted (worktree `ARP-mainnet-skill`, branch `task/217-docs27-feeds`, base `46c3cf57`)
**Verifier verdict:** PASS (second pass)

## What shipped

- `docs/27_THE_PASSAGE_TO_MAINNET.md` §1 « Feed for aggregators »: « absent » struck; names three 1155 feeds — the
  sponsor's live `x402-outcomes.json` (ADR `0206`), the static `x402-outcomes-1155.json` (task 200) and
  `skill-lines-1155.json` (task 216, on `dev`, 404 until `main` deploys) — with build times and a dated read.
- `docs/27` §3 row 7: what the feeds meet (`atom_id`, `arp_test`, `line_id`) and what is missing (date, `status`,
  `sources` per subject; a skill line's triple id).
- `docs/tasks/217-docs27-feeds.md`: the task, with the three commands that check it.

## Surprises

- First pass failed on two claims: the old sentence "`apps/api` serves nothing per tool" had been false since task 193
  (`/skill-audits` is per skill) and was carried forward; and the sponsor's live 1155 x402 feed (ADR `0206`) was missing
  from a row meant to list the 1155 feeds.
- The local clock ran ~6 minutes behind the server's `Date` header; the dated read was corrected from the server's time.
- Both 1155 files are empty, so the field claims had to be read from the testnet files of the same schema version.

## Decisions made

- **Date a read by the server's clock** — the sponsor's `generated_at` and the HTTP `Date` header, not the local clock.

## Rules touched

- `.claude/rules/claims.md` — sufficient; check 5 (a sentence carried forward is a claim re-made) caught the `apps/api`
  wording.

## Suggestions for future tasks

- When updating a checklist row, re-verify the struck text's surviving half, not only the new facts.
- Listing "which feeds exist": grep every `GET /feeds/` route across `apps/`, not only `apps/web/public/feeds/`.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: the mainnet checklist is brought up to date and nothing is written on chain, so ARP moves
up no tier.
