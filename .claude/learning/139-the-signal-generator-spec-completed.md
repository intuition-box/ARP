# 139 — The signal-generator spec, completed for the adapter's author

**Task:** `docs/tasks/151-the-signal-generator-spec-completed.md`
**Completed:** 2026-12-04
**Commit:** uncommitted (worktree on `dev` `009a587e`)
**Verifier verdict:** PASS (round 2)

## What shipped

- `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` — ontology per predicate, context and proximity, proofs checked without ARP, `arp-reference-1` (0–100 from `pulse-score-3` with prior 0.5), feeds and writer weighing, `arp.line/1`–`/3`, five questions plus appendix.
- `scripts/measure/signal-reference-score.ts` + `scripts/test/signal-reference-score.test.ts` — the reference, importing `signalOf`/`scoreFrom`; the doc's worked rows are the tests.
- `scripts/measure/signal-proofs.ts` — payment, payee, payer-signature and line checks with viem only.
- `data/measurements/{signal-generator-terms,signal-generator-queries,signal-proofs,skill-lines-feed,signal-reference-score}-2026-12-04.*`.
- `CLAUDE.md` directory-map line for `docs/34`.

## Surprises

- The verifier re-ran all five commands and got output identical to the committed files, apart from timestamps. The two defects were in the prose around the numbers. One: the feed's `skipped` count was described as "rows left out" when 3 of the 41 are kept with their domain written `null`. Two: the first `paid with` on 13579 predates ADR `0162` and names no URL. claims.md checks 2 and 5 again: an adjective the source contradicts, and a shape stated as invariant when an old line breaks it.
- 5 of the 11 `because` triples on 13579 are from non-ARP wallets (March 2026), so "key on structure, not the predicate" is a measured point, not a hypothetical one.

## Decisions made

- **No ADR** — the reference and the `arp.line/N` numbering bind nothing ARP runs. Either gets an ADR if a feed writes it or ARP publishes the number. Verifier agreed.

## Rules touched

- `.claude/rules/claims.md` — sufficient; checks 2 and 6 caught both doc defects.
- `.claude/rules/code.md` — sufficient; bare `as` casts and unused exports in `scripts/` slip because nothing lints `scripts/`.

## Suggestions for future tasks

- When describing a feed's `skipped.reasons`, quote the reason string; it says whether the row was dropped or kept.
- When a doc states a triple's object shape, query every instance and say which older lines differ.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier, with the observed-tier proofs (payment, payer signature) runnable by a third party with no ARP code. It does not move ARP up, because no third party has written an outcome on 13579.
