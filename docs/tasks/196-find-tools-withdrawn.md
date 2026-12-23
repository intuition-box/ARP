# Task 196 — `arp_find_tools` leaves out the withdrawn sources

**Status:** complete 2026-12-23 on `task/196-find-tools-withdrawn`; `task-verifier` PASS; post-mortem `.claude/learning/185-find-tools-withdrawn.md`. Maxime, 2026-12-23, « ouvre la 196 et corrige
arp_find_tools », after a search for `docker` in `arp_find_tools` returned `docker` (8,051 installs) and
`docker-compose` (6,997) from `buruviqis88/agent-skills-kit`, a source ADR `0226` withdrew.
**Evidence ladder:** skill column, observed tier. JFrog's published reading of these sources is a third party's
observation. Tasks 188 and 189 applied it to `arp_pulse`, `arp check`, `arp_get_skill` and the hook. This task applies
it to `arp_find_tools`, which still listed those sources. It moves ARP up no tier; it takes rows out.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `apps/mcp` lint and test; `apps/cli` test, `check:node`,
`packages --check`.
**Required skills:** `arp-contributing`.

## Cause

ADR `0226` withdrew the 523 sources of `data/catalogue/withdrawn-sources.json`, and ADR `0227` extended that to the
moment of install. Neither touched `apps/mcp/src/handlers/find-tools.ts`. A search by need there merges ARP's registry
with skills.sh's index (task 82), and nothing compared the merged rows to the list.

The defect is live. The search above, run 2026-12-23 against this session's MCP server (`@arp-protocol/cli@0.0.10`),
returned the two `buruviqis88` rows, and `find-tools.ts` on `main` has no reference to the list, so 0.0.14 behaves the
same way.

## Deliverables

1. `apps/mcp/src/handlers/find-tools.ts`:
   - after the merge, a row whose URL, or label when it has no URL, is on a withdrawn source (`isWithdrawnUrl`) is not
     listed and not counted in `total`;
   - the answer carries `withdrawn: {count, sources, because, see}` in `arp_pulse`'s words, only when one was left out.
2. `apps/mcp/test/find-tools.test.ts`:
   - a withdrawn source is left out, whether it comes from skills.sh or from the registry, and the field counts both;
   - an answer with none has no field.
3. A CHANGELOG line under Unreleased, and `packaging/` regenerated.

## Do not do in this task

- Block anything, change the list, or touch `arp_pulse`, the hook or the web.
- Write an ADR: this applies ADR `0226` to one more reader and decides nothing new.
