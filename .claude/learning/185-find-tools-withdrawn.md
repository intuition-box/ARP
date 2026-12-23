# 185 — `arp_find_tools` leaves out the withdrawn sources

**Task:** `docs/tasks/196-find-tools-withdrawn.md`
**Completed:** 2026-12-23
**Commit:** `cdf8ac08` on `task/196-find-tools-withdrawn`
**Verifier verdict:** PASS

## What shipped

- `apps/mcp/src/handlers/find-tools.ts`: after the skills.sh merge, rows whose `hosted_at` (else `label`) is on
  `data/catalogue/withdrawn-sources.json` are dropped before collapsing and paging, so neither listed nor in `total`.
  The answer carries `withdrawn: {count, sources, because, see}` only when one was dropped, in `arp_pulse`'s shape.
- `apps/mcp/test/find-tools.test.ts`: one test with a withdrawn source from each origin, skills.sh and the registry
  (count 2, total 2), and one test showing an answer without a withdrawn row has no field.
- `apps/cli/CHANGELOG.md`: a line under Unreleased. `packaging/claude/arp/bin/arp.js` regenerated, and
  `packages --check` matches.

## Surprises

- ADR `0226` and `0227` covered four readers (`arp_pulse`, `arp check`, `arp_get_skill`, the hook) but missed the
  search by need. The miss showed up in a live answer and no test caught it. A list that applies to "every reader"
  has no test that names every reader.

## Decisions made

- **No ADR.** The verifier agrees. The task applies ADR `0226` to one more reader, uses the same list, the same
  `isWithdrawnUrl` and the same field shape as `arp_pulse`, and decides nothing new.
- **Match on `hosted_at`, else `label`.** skills.sh rows carry a URL. Registry rows may carry only the label, which
  is the URL without its scheme. `isWithdrawnUrl` accepts both.

## Rules touched

- `.claude/rules/code.md`: sufficient. One nit. `sourceOf`'s `catch` (line 193, the only uncovered line) cannot run,
  because a row reaches it only after `isWithdrawnUrl` has already parsed the same string. The same holds for the
  `?? ''` fallback. Neither blocks the task. A later cleanup could export the parsing from `withdrawn.ts`, which
  would also remove the duplicated host/`owner/repo` logic.
- `.claude/rules/claims.md`: sufficient. 8,051 and 6,997 are dated (2026-12-23) and named to the build
  (`@arp-protocol/cli@0.0.10`). 523 matches `withdrawn-sources.json`. "as `arp_pulse` does since 0.0.13" matches
  the CHANGELOG. "0.0.14 behaves the same way" holds: `origin/main` `find-tools.ts` (0.0.14) has no reference to
  `withdrawn`.

## Suggestions for future tasks

- When a list is meant to apply to every reader, grep every handler that emits a skill or URL row
  (`grep -ln "hosted_at\|source" apps/mcp/src/handlers`) and name each one in the ADR. The miss here came from that
  step being skipped.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: the task applies a third party's published reading (JFrog's) to the last reader that
still listed those sources. It moves ARP up no tier, because it removes rows rather than adding evidence.
