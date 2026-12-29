# 208 — On an account's line, only the account and its payer are writers

**Task:** `docs/tasks/219-line-writer-is-subject.md`
**Completed:** 2026-12-29
**Commit:** uncommitted (branch `task/219-line-writer-is-subject`, on `origin/dev` `cd7850c7`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/pulse-usage.ts` — on an edge whose subject is an account atom, a holder that is neither the account nor a payer is not a declarer; `speaksFor` moved above the holder loop. Levels inherit it through `standing`, which keeps only the edge's declarers.
- `packages/protocol/src/x402-feed.ts` — `accountWriterOf`: on a `caip10:` subject, only the account writes, for paid and refused records.
- `packages/protocol/test/pulse-usage.test.ts` — two tests (the 1155 case; the account's own position kept). `x402-feed-verified.test.ts` — a buyer's line a stranger holds stays the buyer's.
- ADR `0247`; one bullet in `apps/web/public/docs/skill-lines-feed.md`; `packaging/` regenerated.

## Surprises

- One wallet on 1155 (`0xf500…6a19`) takes a position on every new term in the block that creates it. The first 1155 line counted 2, then 3 wallets within half an hour, with one writer.
- In the x402 feed the defect was worse than a count: such a holder became a buyer's line's only writer, failed the payer check, and the buyer's line was skipped.

## Decisions made

- **Count only the account or a payer on an account's edge** — user decision 2026-12-29 (« oui go pour la 219 »). ADR: `.claude/choices/0247-a-holder-on-an-account-line-is-no-writer.md`.
- **Agent edges deferred** — latent on 1155: one `?skill=` `uses` edge exists, and its subject is an account.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The ADR's 1155 figures (19,687 positions, 180 of 354 `uses` triples) are dated reads with no committed script; acceptable for a Context section, not for a doc that cites them again.
- `.claude/rules/code.md` — sufficient.

## Suggestions for future tasks

- A rule that says who counts as a writer should be tested against a holder that created nothing; both new tests were checked to fail against `HEAD`'s sources.
- `packages/protocol`'s full suite can time out on a dynamic import under load (`intuition-source.test.ts`); rerun it alone before reading it as a failure.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: it stops a holder that wrote nothing from counting as a declaration, so a false count no longer approaches the corroborated floor, and nothing moves up.
