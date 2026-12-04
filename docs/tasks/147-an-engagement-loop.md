# Task 147 — An engagement loop: the question earlier, the index at install, the page after a send

**Status:** verified 2026-12-04 (round 1). Implementation `8fd8a4a0`. Post-mortem `.claude/learning/135-an-engagement-loop.md`.
**ADR:** `0203` (amends `0191` on when the sharing question is put).
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `apps/hook` test and lint, `apps/cli` test, lint,
`check:node` and `packages --check`, `apps/mcp` test and lint (`WrittenLine` gained `agentId`),
`packages/protocol` test and lint, root `bun run check` and root `bun run test` (90 % coverage gate).
**Required skills:** `arp-contributing`.

## The user's decision, 2026-12-04

« fais tout ça ». Two weeks of production brought zero third-party lines and no new agent registered. Three
changes in the hook and CLI loop, numbered by the orchestrator: task 147, ADR `0203`, post-mortem 135.

## Deliverables

1. **Show the person what they wrote.**
   - `packages/protocol/src/published-lines.ts`, pure: `linePageUrl` (`https://arp.intuition.box/agent/13579/<id>`),
     the share log's published rows, the rows not yet told (at most 5 at once), one closed sentence per row.
     Tests in `packages/protocol/test/published-lines.test.ts`.
   - `apps/mcp/src/desktop/loop.ts`: `WrittenLine.agentId`, the agent's token id, from the state `writeLine`
     already holds.
   - `apps/cli/src/share.ts`: `recordPublished` appends one row per line written to `~/.arp/share-log.jsonl`;
     `sendShared` returns `published`; `arp share` lists the latest ten. `cli.ts`: `arp share send` prints each
     page and records it as shown; `arp line` adds `page` to its JSON and records it as shown; `--auto` records
     it unshown. Tests in `apps/cli/test/share.test.ts`.
   - `apps/hook/src/published.ts`, a `SessionStart` route: the untold rows, marked in `~/.arp/share-shown.jsonl`
     before answering, as `additionalContext`. `SessionStart` added to `CLAUDE_HOOKS`. Tests in
     `apps/hook/test/published.test.ts`, one of them on the spawned hook.
   - The line anchor: task 146 is not on `dev` (`git log dev..task-146-check-a-line` is empty at 009a587e), so
     the URL is the agent page alone.
2. **What agents wrote, at the install.** `apps/hook/src/pre-install.ts`: `indexLinesFor` reads the index for
   each skill the install names (at most `MAX_SKILLS_READ`, 3), beside GitHub for named skills and after it for
   `--all`, within `INDEX_BUDGET_MS` (3 s); sends only the skill's atom URI and the vocabulary's words; drops
   ARP's test wallets and test agents (`withoutTests` in `packages/protocol/src/failure-lines.ts`, the list in
   `apps/web/src/data/arp-test-identities.json`) and its payers' positions (deployer, sponsor). `linesSentence`
   takes a `lead`, so the block reads "What agents wrote on …". Nothing added when nothing is left;
   `ARP_FAILURE_LINES=off` sends nothing. Tests in `apps/hook/test/pre-install-index.test.ts`.
3. **The question earlier.** `apps/hook/src/share-ask.ts`: `shareQuestionFor` stands alone and asks about the
   skill's result "when it is known"; `offerShare` takes `more`, the install's other skills; `onStopShare` marks
   the question put on the `Stop` of the session it was offered in, with no condition on a result, and a yes
   writes one `share-once.jsonl` row per skill. `pre-install.ts` offers it for a GitHub install with a session;
   `worked.ts` still offers it on a `Skill` load. Tests in `share-ask-unit.test.ts` and `share-ask.test.ts`.
4. Docs: `apps/web/public/docs/local-memory.md` (Sharing; Where your line is public; the install read),
   `install.md`, `cli.md`, `testers.md`, `README.md`, `apps/hook/README.md`, `docs/22`, the plugin skill
   (`apps/cli/assets/plugin-skill.md`) and the plugin description (`apps/cli/scripts/packages.ts`),
   `apps/cli/CHANGELOG.md` under Unreleased. `packaging/` regenerated. No version bump.

## The live run, 2026-12-04

Claude Code 2.1.318, `claude -p` with `--plugin-dir packaging/claude/arp`, `--setting-sources project`, a scratch
project and `ARP_HOME`, the scripts kept outside the repository.

- **A, the page at session start.** `share-log.jsonl` held one summary row and one published row (haiku-maker,
  agent 13579:52, unshown). Session 1, "Say hello in one short sentence.": the reply began "Your result on
  haiku-maker is public: https://arp.intuition.box/agent/13579/52". `share-shown.jsonl` held its key. Session 2,
  same prompt: "Hello there!", nothing more.
- **B, the question at the install.** Turn 1 asked the agent to run
  `npx -y skills add anthropics/skills --skill pdf -a claude-code -y` (allowed by `--allowedTools`). The install
  ran; the reply relayed what the skill's files ask for and put the question with the three choices and what
  would leave. `share-question.json`: `skill: pdf`, `state: put`. Turn 2, `--resume`, "always": the reply ended
  `arp-share: always`; `sharing.json` `{"failures":true,…,"how":"asked-always"}`, one `share-once.jsonl` row for
  `pdf`. No result was recorded in that session, so `SessionEnd`'s send had nothing to send and wrote no log.
- **The index read, live on 13579.** `indexLinesFor` on `anthropics/skills` `pptx` (2,001 ms, cold) and `pdf`
  (680 ms): unfiltered, 1 and 2 wallets wrote `worked`; filtered, nothing, as every one is ARP's own test. So on
  2026-12-04 the install block adds nothing in production; the fixture test shows it when other wallets wrote.

**Not run:** a background send that succeeds, followed by the next session's sentence. A successful send writes a
permanent testnet line; run A stands in for it with a hand-written row of the shape `recordPublished` writes
(`share.test.ts` checks that shape). Grok Build's `SessionStart` is untested. The install block with lines from
a third party was not seen live, since there are none.

## Do not do in this task

- Bump the version (0.0.8 is the orchestrator's, at release).
- Send any text of the person's anywhere (ADR `0155`): the index read carries the skill's atom URI only.
- Let the hook block a tool call, continue a turn, or answer the sharing question for the person.
