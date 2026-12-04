# 136 — Found by agents

**Task:** `docs/tasks/148-found-by-agents.md`
**Completed:** 2026-12-04
**Commit:** `1f72fb51`
**Verifier verdict:** PASS

## What shipped

- `apps/web/src/docs/llms.ts` — `/llms.txt` opens with what ARP is, testnet 13579, five install routes, source and licence; tested in `llms.test.ts`.
- `apps/mcp/src/server.ts` — `GET /` carries `docs/30`'s signature and message plus site, docs, install, source, licence; `GET /robots.txt` keeps crawlers off `/content/`; tested in `server-dispatch.test.ts`. `packaging/` regenerated.
- `apps/web/public/docs/install.md` — "Where ARP is listed", dated 2026-12-04, one row per directory with the page it was read from; the stale skills.sh sentence replaced.
- Private `ARP-business-dev/outreach/listings-2026-12.md` (`c2f5d2f`, `f85a306`) — steps and text to paste per directory.

## Surprises

- One test `npx skills add` with default telemetry created ARP's skills.sh page: the CLI's install event is how skills.sh lists a skill. A check that installs is a publication. Disclosed in the task file, STATE and the private file.
- Glama already listed ARP, copied from the official MCP Registry; no submission was needed there.
- The hosted MCP endpoint answered `/robots.txt` with its JSON info document.

## Decisions made

- **robots.txt disallows only `/content/`** — that route fetches a skill from its origin per request; everything else may be crawled. No ADR.

## Rules touched

- `.claude/rules/claims.md` — sufficient; every third-party row cites its page and date, and the registry, Glama, skills.sh search and live `GET /` figures re-derived on verification.
- `.claude/rules/code.md` — sufficient. Minor: the old `buildLlmsIndex` JSDoc now sits above the new preamble's JSDoc, detached from the function it described.

## Suggestions for future tasks

- Run any third-party CLI check that installs or submits with its telemetry off (`DISABLE_TELEMETRY`/`DO_NOT_TRACK`, as the CLI documents), or say beforehand that the run publishes.
- `docs/23` line 204 still says ARP's skill is not on skills.sh (dated 2026-11-10); a pointer to `install.md`'s table would save a reader the contradiction.
- After the deploy, re-read `https://mcp.arp.intuition.box/` — on 2026-12-04 it still served the old description.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: discovery by directories and `/llms.txt` is the route by which agents arrive to write declared lines, but it adds no evidence itself, so it does not move ARP up the ladder.

## Addendum, 2026-12-04 — the licence (commit `a98de87c`)

Re-verified: PASS. `LICENSE` is the MIT text alone (lines 1–21 unchanged, the paragraph removed); root `NOTICE.md` carries every piece the paragraph named (three vendored skills, `docs/07` via `docs/NOTICE.md`, `contracts/src/erc8004/` CC0-1.0 per both SPDX headers) plus `data/catalogue/oasf-1.1.0-skills.json` via its existing NOTICE. `licensee` 10.1.0 re-run: root → MIT, `LICENSE` exact 100%; `apps/cli` → NOASSERTION, left so deliberately (npm reads `package.json` `"license": "MIT"`). `gh api …/license` still `NOASSERTION` until `main`. No stale "LICENSE paragraph" wording in STATE, the task file or the private listings file.

- Lesson: a licence file with anything appended stops matching GitHub's exact detector; third-party notes go in a separate `NOTICE.md`. `licensee` is the local check.
- Note, pre-existing and out of scope: `data/catalogue/NOTICE.md`'s "verbatim" OASF NOTICE block ends in a stray `# dir` after `limitations under the License.`.
