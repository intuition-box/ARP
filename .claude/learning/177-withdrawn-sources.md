# 177 — JFrog's sources withdrawn from the results

**Task:** `docs/tasks/188-withdrawn-sources.md`
**Completed:** 2026-12-23
**Commit:** `c5b2a87a`, `3facde1f`, `288f16be` on `task/188-withdrawn-sources` (base `origin/dev` `f0926971`)
**Verifier verdict:** PASS

## What shipped

- `data/catalogue/withdrawn-sources.json` — 523 sources (34 hosts, 488 repositories, 1 by hand), built by
  `scripts/build/build-withdrawn-sources.ts`; a rebuild reproduces it byte for byte.
- `packages/protocol/src/withdrawn.ts` — `withdrawnSet`, `isWithdrawnSource`, `splitWithdrawn`, holding no data.
- `apps/mcp/src/handlers/pulse.ts` — the fused search is split before any file is read; `withdrawn` and
  `not_reachable` (`repository_unreachable` only) in the answer; `tools.ts` describes both.
- `apps/web` — `services/withdrawn.ts`; `/search` counts withdrawn rows with a `Hint`; `/pulse/<source>/…` reads
  nothing (`enabled: false`), offers no install and no share link.
- `scripts/measure/leaderboardcoup.ts` — an unnamed script moves to `information`, never counted.
- ADR `0226`; tests in protocol, mcp and web.

## Surprises

- The `ui-reviewer` caught a `className="underline"` link defeated by the unlayered `a` rule in `index.css` — the
  class `ui.md` names as invisible to every gate. `linkClass` fixed it.
- skills.sh returned 96 of 100 rows from `buruviqis88/agent-skills-kit` for « agent skills kit » on 2026-12-23
  (verifier's re-run); the ADR's « about 95 » holds.

## Decisions made

- **Withdraw before reading** — the split precedes every fetch, so a withdrawn repository is never contacted.
  ADR: `.claude/choices/0226-withdrawn-sources-leave-the-results.md`.
- **`absent` stays listed** — the repository answered, so it is not "not reachable".
- **The list is built, not typed** — from the indicator file, one entry by hand with the post's sentence.

## Rules touched

- `.claude/rules/ui.md` — sufficient; its unlayered-rule warning is exactly what the reviewer found.
- `.claude/rules/claims.md` — sufficient; Maxime's 44/472 and 0/472 are cited as his, and the repo's own 47/518
  (`apps/web/src/data/skill-contents.json`) re-derives exactly.

## Suggestions for future tasks

- `arp check`, `arp_get_skill` and the hook do not consult the list (ADR `0226` Consequences); a follow-up task should
  decide whether they do.
- `not_reachable` is capped at 10 with no count; add one if a search ever sets apart more.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: JFrog's published CSVs are a record the skills' authors did not write, and the search
stops ranking and linking what it names, which takes rows out rather than moving ARP up a tier.
