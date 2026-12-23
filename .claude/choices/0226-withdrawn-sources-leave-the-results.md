# 0226 — Withdrawn sources leave the results; an unreachable repository is set apart

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** Maxime, 2026-12-23, « Urgent, avant toute com » : withdraw `buruviqis88/agent-skills-kit` and every
source of JFrog's two CSVs from `arp.intuition.box/search` and `arp_pulse`; set apart any inaccessible repository with
its reason shown; and in the test, a script SKILL.md does not name is information, a bundled `node_modules` an alert.

## Context

skills.sh still serves the campaign's skills. On 2026-12-23 one query, « agent skills kit », returned about 95 rows from
`buruviqis88/agent-skills-kit`, a repository JFrog's post names in its Update #2 (22 Dec, 17:10 UTC) and GitHub had
already removed. ARP's search passes skills.sh's rows through, ranks them and links each to a page that reads it.
JFrog's two CSVs (`data/catalogue/leaderboardcoup-iocs.json`, sha256 kept) hold 33 hosts and 488 repositories;
`relay-sync-oxc.surge.sh` is in the post, not in the CSVs, and was already in the indicator file's `hosts`.

## Decision

1. **One list, built, not typed.** `data/catalogue/withdrawn-sources.json`, from the indicator file by
   `scripts/build/build-withdrawn-sources.ts`: 34 hosts, 488 repositories, and one source by hand with the sentence of
   the post that names it. 523 sources. A matcher in `packages/protocol/src/withdrawn.ts` compares them lower-cased,
   with `github.com/`, a trailing slash and `.git` taken off.
2. **Withdrawn before anything is read.** `arp_pulse` splits the fused search before it reads any file, ranks or
   links: a withdrawn row is counted in `withdrawn` (`count`, up to 10 `sources`, `because`, `see`) and nothing of it is
   fetched. `/search` counts it (« N withdrawn », a `Hint` with the reason) and lists none of it. `/pulse/<source>/…`
   reads nothing for such a source and says why, with a link to the report, and offers no install command.
3. **An unreachable repository is set apart, with why.** In `arp_pulse`, a result whose repository could not be reached
   moves from `skills` to `not_reachable`, each with `because`; when time ran out the reason says so. The page's
   sentence names the same causes. A repository that answers without the skill (`absent`) stays where it was: the
   repository is reachable.
4. **The test's rule.** In `scripts/measure/leaderboardcoup.ts` a script SKILL.md does not name is reported under
   `information` and never counted; a package under the skill's own `node_modules`, or an encoded block in a script,
   flags. What flagged before is unchanged: option b already never flagged on an unnamed script alone (task 185). The
   product's own panels never said « alert » and are not changed.

## Consequences

- A source JFrog lists later is not withdrawn until the indicator file and this list are rebuilt.
- The 16 hosts and the staging hosts of the post's Update #2 that are in neither CSV are not withdrawn: Maxime named
  the CSVs and one repository.
- ~~`arp check <skill>`, `arp_get_skill` and the hook's check before `npx skills add` do not consult this list.~~ They do since task 189, ADR `0227`.
- Maxime's figures for the rule, 44 of 472 public skills with an unnamed script and 0 of 472 with a bundled
  `node_modules`, are his (2026-12-23) and not re-derived here; the repository's own reading is 47 of 518
  (`apps/web/src/data/skill-contents.json`, 2026-12-15).
