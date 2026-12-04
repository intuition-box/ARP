# Task 148 — Found by agents

**Status:** done 2026-12-04, branch `task-148-agent-discovery`. `task-verifier` PASS on round 1, and again on the licence addition, post-mortem `.claude/learning/136-found-by-agents.md`. Task 148, post-mortem `136`, no
ADR, numbers from the orchestrator.
**Rules:** `code.md`, `claims.md`, `workflow.md`; `docs/30` for every public sentence.
**Required skills:** `arp-contributing`.

## Why

The user, 2026-12-04: « fais tout ça » — ARP should be found by agents, not only by people. Four
things: whether skills.sh finds and installs ARP's skill; how each MCP directory (Smithery, Glama,
PulseMCP, mcp.so) lists a server and whether ARP is there; what the site tells an agent at
`/llms.txt`; and a dated list of where ARP is listed in the docs. Nothing is submitted to a third
party: the user submits, this task prepares.

## What was found (2026-12-04)

- **skills.sh.** `npx skills find arp` (CLI 1.10.1) does not return ARP, and
  `https://skills.sh/api/search?q=arp&owner=intuition-box` returns `"count":0`.
  `npx skills add intuition-box/ARP --skill arp -a claude-code -y`, run in a throwaway HOME and
  project directory, installed `skills/arp/SKILL.md`, byte-identical to `009a587e`. The CLI sends an
  anonymous install event on success (its `dist/cli.mjs`, `track({ event: "install", … })`), and
  skills.sh lists a skill from those events (https://skills.sh/docs/faq). That one test install
  created `https://www.skills.sh/intuition-box/arp/arp` ("First seen: Today", 0 installs shown, three
  audits dated 2026-12-04 05:05–05:06 UTC, Snyk `warn`). Not intended; reported to the user.
- **Glama** lists ARP at `https://glama.ai/mcp/connectors/io.github.Wieedze/arp`, unclaimed,
  copied from the official registry, whose Streamable HTTP entries it syncs hourly
  (https://glama.ai/mcp/faq).
- **PulseMCP** takes no submissions since 2026-09-03 and will pick up registry entries when it
  reopens (https://www.pulsemcp.com/submit). ARP is not there.
- **mcp.so**: a form, free with review or $39 without (https://mcp.so/submit). ARP is not there.
- **Smithery**: accounts and CLI shut down 2026-10-31 (https://smithery.ai/future); no published
  route to add a server. ARP is not there.
- **The site**: `/robots.txt` allows everything and names the sitemap; `/llms.txt` opened with the
  signature and went straight to the page list, with no install route. The MCP endpoint's `GET /`
  described ARP as "Agent and tool reputation over the Intuition knowledge graph." (not `docs/30`'s
  words), and `GET /robots.txt` on it returned that JSON document.

The steps and the text to paste, per directory, are in the private repository
`Wieedze/ARP-business-dev`, `outreach/listings-2026-12.md` (commits `c2f5d2f`, `f85a306`, `72c87f8`).

## What changes

- `apps/web/src/docs/llms.ts`: `/llms.txt` opens with what ARP is, that it runs on testnet 13579,
  five ways to use it (hosted MCP URL, plugin, npm with the registry name, the Desktop extension
  from the latest release, the skill file) and the source with its licence. Tested in `llms.test.ts`.
- `apps/mcp/src/server.ts`: `GET /` carries `docs/30`'s signature and message, and `site`, `docs`
  (`/llms.txt`), `install`, `source`, `license`; `GET /robots.txt` answers a robots file that keeps
  crawlers off `/content/`, which fetches a skill from its origin per request. Tested in
  `server-dispatch.test.ts`. `packaging/` regenerated.
- `apps/web/public/docs/install.md`: a section "Where ARP is listed", dated, one row per directory
  with its state and the page it was read from; the skills.sh sentence that said ARP is not listed
  is replaced.

## The licence (added 2026-12-04, the user's brief item 5.2, through the orchestrator)

GitHub showed the repository's licence as "Other": `gh api repos/intuition-box/ARP/license` returned
`spdx_id: NOASSERTION`, because `LICENSE` ended with a paragraph on third-party material. A directory
that reads the SPDX id shows no licence.

- `LICENSE` is now the MIT text alone, its first 21 lines unchanged.
- The paragraph moved to a root `NOTICE.md`, one row per piece, with nothing it said dropped: the
  three vendored skills under `.claude/skills/`, `docs/07` through `docs/NOTICE.md`, and
  `contracts/src/erc8004/` under CC0-1.0 by its SPDX headers. It gains one row the paragraph had
  missed, `data/catalogue/oasf-1.1.0-skills.json` through `data/catalogue/NOTICE.md`, which existed.
- The README's licence line points at `NOTICE.md`.
- `apps/cli/LICENSE`, the copy that ships in the npm package, keeps the paragraph. npm reads
  `package.json`'s `"license": "MIT"`, not the file, and GitHub does not read it either.

How it was checked: GitHub detects licences with `licensee`, so `licensee` 10.1.0 was installed into
a scratch `GEM_HOME` and run in the worktree. On the old `LICENSE`, `licensee detect LICENSE` gave
`NOASSERTION`, MIT similarity 67.15%, which matches what GitHub shows. On the new tree, `licensee
detect .` gave `License: MIT`, `LICENSE` matched at 100.00% by the exact matcher, and the README
matched as a reference. GitHub reads the default branch, `main`, so it shows MIT once this reaches
`main`.

## Do not do in this task

- Submit, claim, post, or open an account anywhere.
- Change the GitHub repository's description (noted for the user in the private file).

## Checked

- `apps/web`: `tsc -b`, `lint`, `check:tokens`, `test` (162 files, 1456 tests).
- Root `bun run check`; root `bun run test`.
- `bun run --cwd apps/cli packages --check`: `packaging/` matches this build.
- `licensee detect .`: MIT, as above.

## Evidence ladder

Skill column, declared tier: nothing here adds evidence, but an agent that finds ARP through a
directory or `/llms.txt` is the route by which declared lines get written. It does not move ARP up
the ladder.
