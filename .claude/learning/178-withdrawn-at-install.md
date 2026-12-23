# 178 — The withdrawn list at install, in `arp check` and in `arp_get_skill`

**Task:** `docs/tasks/189-withdrawn-at-install.md`
**Completed:** 2026-12-23
**Commit:** `a2555acb` on `task/189-withdrawn-at-install` (base `origin/dev` `30a11514`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/withdrawn.ts` — `isWithdrawnUrl` (GitHub by `owner/repo`, other URLs by host, `www.`
  stripped, unparseable is `false`) and `withdrawnNotice`, the one sentence; both exported from the core index.
- `apps/hook/src/pre-install.ts` — `withdrawnSourceOf`; a withdrawn install returns the notice in `systemMessage` and
  `additionalContext` before any GitHub or index request, no sharing question, no `permissionDecision`.
- `apps/cli/src/check.ts` — `checkSkill` returns the notice before any read.
- `apps/mcp/src/desktop/loop.ts` — `getSkill` throws the notice once the receipt names a withdrawn URL, before
  verification, receipt storage or install.
- Tests in protocol, hook, cli and mcp; `packaging/` regenerated; ADR `0227`; CHANGELOG Unreleased line.

## Surprises

- None worth recording. The "0 catalogued repositories on the list" figure re-derived exactly (verifier, 2026-12-23:
  every `github.com/<owner>/<repo>` and every bare `owner/repo` token in `data/catalogue/*.json`, the two list files
  excluded, through `isWithdrawnUrl` / `isWithdrawnSource`: 0 hits). The content server reads `skills-13579.json`
  only (`apps/mcp/src/content.ts` `catalogueFor`), so the `arp_get_skill` path is latent as claimed.

## Decisions made

- **Name, do not block** — the hook still returns no `permissionDecision`; ADR `0165` holds. ADR:
  `.claude/choices/0227-the-withdrawn-list-is-read-at-install-and-blocks-nothing.md`.
- **Refuse in the client, not the content server** — the server path is latent today.

## Rules touched

- `.claude/rules/claims.md` — sufficient. The latency claim was stated as latent, not live; the stale "do not consult"
  lines in ADR `0226`, task 188 and STATE row 188 were struck through in place (post-mortem 177 left as record).
- `.claude/rules/code.md` — sufficient; the hook imports `withdrawn.ts` by path, not the core index.

## Suggestions for future tasks

- The 0-of-catalogue scan is described in the task file but no script is committed; if the content-server refusal is
  ever decided, commit it as `scripts/measure/` first.
- `STATE.md`'s Updated line for 189 sits under 186's; put the newest on top when closing.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, observed tier: JFrog's published reading is a record the skills' authors did not write, now said at the
install moment as the search already said it; it moves ARP up no tier, it stops ARP reading and reporting what that
record names.
