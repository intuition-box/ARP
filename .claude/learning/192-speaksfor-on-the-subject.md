# 192 — An account line stands on its subject, not on who created its edge

**Task:** `docs/tasks/203-speaksfor-on-the-subject.md`
**Completed:** 2026-12-23
**Commit:** b476e7d3 (on `task/speaksfor-griefing`; also 9a209a79, 158fdccf, a450d947)
**Verifier verdict:** PASS (second pass; the first failed on a comment citing task 202)

## What shipped

- `packages/protocol/src/pulse-usage.ts` — `speaksFor` comes from the subject's `caip10:` label, whoever created the edge; `oneRowPerWriter` joins rows by writer on an account edge, with one line per (domain, outcome)
- `packages/protocol/test/pulse-usage.test.ts` — four tests: a stranger's pre-created edge, a stranger's outcome level with a treasury position, an account's own edge counted as one declarer, and an account's reason joined with the treasury deposit
- `.claude/choices/0239-*.md` — new ADR; ADR `0232`'s Consequences bullet struck through and its Status amended
- `apps/cli/CHANGELOG.md` under « Unreleased »; `packaging/claude/arp/bin/{arp,hook}.js` regenerated

## Surprises

- Taking `speaksFor` from the subject alone counted an account twice when the account had created its own edge (`byOutcome: {worked: 2}`). The `intuition-integrator` review caught it; `oneRowPerWriter` was the fix.
- Merging rows also meant merging lines per (domain, outcome). Without that, one failure showed twice: once with its reason and once without.
- Reachability, 2026-12-23: 0 caip10-subject edges under the `uses` predicate on 1155 or 13579, so the defect was latent and no existing line reads differently.

## Decisions made

- **`speaksFor` from the subject, not from a signed request** — the service's rule of writing on an account subject only after a signature already carries the invariant; reading the request would add a network read to every pulse. ADR: `.claude/choices/0239-an-account-line-stands-on-its-subject-not-its-edge-creator.md`.
- **One row per writer on an account edge** — so an account and the payer rows read as that account are one declarer. Same ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient; check 3 caught a code comment that cited the wrong task (202, gitattributes).
- `.claude/rules/code.md` — sufficient.

## Suggestions for future tasks

- When a fix changes who a row is attributed to, test the case where both attributions apply (the account and the payer on one edge). That double count does not show in the single-writer tests.
- Cite the task number in code comments only after checking it against `docs/tasks/`. The numbers are handed out by the orchestrator, and it is easy to be off by one.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: a stranger's edge can no longer silence an account's declaration on 1155. The task keeps a declared line declared and adds no evidence, so it moves ARP up no tier.
