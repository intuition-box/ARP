# Task 189 — The withdrawn list at install, in `arp check` and in `arp_get_skill`

**Status:** complete 2026-12-23 on `task/189-withdrawn-at-install`; `task-verifier` PASS; post-mortem `.claude/learning/178-withdrawn-at-install.md`. Maxime, 2026-12-23, « ok continue », after task
188 left these three readers out (ADR `0226`, Consequences).
**Evidence ladder:** skill column, observed tier. JFrog's published reading of these sources is a third party's
observation, and the install moment now says it where the search already did. It moves ARP up no tier; it stops ARP
from reading and reporting what that observation names.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test; `apps/mcp` lint and test;
`apps/hook` test; `apps/cli` test, `check:node`, `packages --check`; `check:scripts`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `packages/protocol/src/withdrawn.ts`: `isWithdrawnUrl` (a GitHub URL by `owner/repo`, any other by its host) and
   `withdrawnNotice`, the one sentence all three readers say. Exported from the core index.
2. `apps/hook/src/pre-install.ts`: a withdrawn install is answered with the sentence, for the person and the agent,
   and nothing is fetched (GitHub, index) and no sharing question is asked. No `permissionDecision` (ADR `0165`).
3. `apps/cli/src/check.ts`: `arp check <skill>` on a withdrawn repository prints the sentence and reads nothing.
4. `apps/mcp/src/desktop/loop.ts`: `getSkill` refuses a withdrawn URL once the receipt names it: nothing handed over,
   no receipt kept, nothing installed.
5. Tests in each workspace; `packaging/` regenerated; ADR `0227`; a CHANGELOG line under Unreleased.

## Measured

- 0 repositories of any `data/catalogue/*.json` are on the list (2026-12-23, a scan of every `github.com/<owner>/<repo>`
  in those files through `isWithdrawnUrl`'s matcher), so the `arp_get_skill` path is **latent** today: ARP's content
  server serves catalogued skills only. The hook and `arp check` take any source a person names, so theirs is live.

## Do not do in this task

- Block an install. Rebuild the list. Withdraw the Update #2 hosts outside the CSVs. Touch the content server.
