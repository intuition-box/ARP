# 135 — An engagement loop: the question earlier, the index at install, the page after a send

**Task:** `docs/tasks/147-an-engagement-loop.md`
**Completed:** 2026-12-04
**Commit:** `8fd8a4a0` (on `origin/dev` `009a587e`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/published-lines.ts` (+test): agent page URL, published rows of `share-log.jsonl`, untold rows (≤ 5), one closed sentence each. Pure, imported by path.
- `apps/hook/src/published.ts`: `SessionStart` route; marks rows in `share-shown.jsonl` before answering; `SessionStart` added to `CLAUDE_HOOKS` (`apps/cli/src/install/edits.ts`).
- `apps/cli/src/share.ts`, `cli.ts`: `recordPublished`, `sendShared` returns `published`; `arp share send` and `arp line` print the page and record it shown; `arp share` lists the latest ten.
- `apps/mcp/src/desktop/loop.ts`: `WrittenLine.agentId`.
- `apps/hook/src/pre-install.ts`: `indexLinesFor` (≤ 3 skills, 3 s, atom URI only, `ARP_FAILURE_LINES=off` respected); `withoutTests` and `linesSentence` lead in `failure-lines.ts`.
- `apps/hook/src/share-ask.ts`: question at first install or skill load; put on the `Stop` of its session with no result condition; a yes grants each skill of the install (`more`).
- ADR `0203` (amends `0191`); docs (`local-memory.md`, `install.md`, `cli.md`, `testers.md`, `docs/22`, plugin skill); CHANGELOG Unreleased; `packaging/` regenerated, no version bump.

## Surprises

- Live on 13579 the install block says nothing: every line on `pdf` and `pptx` is ARP's own test. The block is proven only by fixture until a third party writes a line.
- A "once" grant is per session, so a yes at an install in one session covers a result only if the skill is used in that same session.

## Decisions made

- **Ask at the first install or skill load** — the after-result condition measured zero third-party lines in two weeks. ADR: `.claude/choices/0203-ask-to-share-at-the-first-install.md`.
- **Tell the page at `SessionStart`, not `UserPromptSubmit`** — the background send ends after its session. ADR `0203`.
- **Agent page, not line anchor** — task 146 not on `dev`.

## Rules touched

- `.claude/rules/code.md` — sufficient.
- `.claude/rules/claims.md` — sufficient; the ADR's feed figure (10 lines, 10 `arp_test`) re-derives from `apps/web/public/feeds/skill-lines.json`. The live "2 and 1 wallets" read came from scripts kept outside the repo, so it is not re-runnable from a committed script.
- `.claude/rules/workflow.md` — sufficient.

## Suggestions for future tasks

- `apps/hook/src/pre-install.ts` imports `apps/web/src/data/arp-test-identities.json`, the first app-to-app source import (ADR `0082` sends shared code to `packages/`). Move the list to `data/` or `packages/protocol` when it is next touched.
- Run the one step not run here — a successful background send and the next session's sentence — the first time a real line is written anyway.
- Add the line anchor to `linePageUrl` once task 146 lands.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The skill column at tier 2 (observed: lines the hook records): it moves ARP toward tier 3 by putting the question where every installing session meets it and showing each sharer their line, but it moves nothing yet, because on 13579 on 2026-12-04 no third-party wallet has written a line.
