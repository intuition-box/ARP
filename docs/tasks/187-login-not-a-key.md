# Task 187 — a key is not a login

**Status:** complete 2026-12-23 on `task/187-login-not-a-key` from `origin/dev` (`487de3ba`); `task-verifier` PASS, post-mortem `.claude/learning/176-login-not-a-key.md`. The two readings compared have identical `skillMdSha` and `contentId` for all 515 skills, so the difference is the reader's. Maxime's Claude Desktop run on Windows,
2026-12-23: `arp_pulse` « video editing » showed a login for `affaan-m/ecc`'s `video-editing` at line 203, a line that
only reads `ELEVENLABS_API_KEY` (`"xi-api-key": os.environ["ELEVENLABS_API_KEY"]`, `skills/video-editing/SKILL.md`
at `HEAD`, read 2026-12-23).
**Evidence ladder:** skill column, declared tier. What a skill's file says is read right: a person who asks for no
login is no longer shown a key as one. It moves no order (`login` is shown, never scored).
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` test; `apps/mcp` test; `apps/hook` test;
`apps/cli` test, `check:node`, `packages --check`; `apps/web` tsc.
**Required skills:** `arp-contributing`.

## Why

`readRequires`'s `LOGIN` matched `auth login`, `log in`, `sign up`, **`api key` and `access token`**. `api[ _-]?key`
matches `xi-api-key` and `API_KEY`, so any line naming a key read as a login. `arp_pulse` prints it under
`no_login` (`apps/mcp/src/handlers/pulse.ts`, `constraints.noLogin`), and `/pulse` shows it as « Login ». Keys are
already their own reading (`keys`, `skill-needs.ts`).

## What changed

- `packages/protocol/src/skill-requires.ts`: `LOGIN = /\b(auth login|log ?in|sign ?up)\b/i`.
- `packages/protocol/test/skill-requires.cov.test.ts`: the line from `ecc`, `API key` and `access token` in prose are
  not a login; `gh auth login` and `Sign up` still are; the earlier test's expectation moves to its real login line.
- `data/catalogue/pulse-readings.json` redone (`data/measurements/pulse-readings-2026-12-23T0811.json`, 515 of 521
  read, 60 API requests). Skills with a login reading: **263 before (07:53 reading), 255 after (08:11)**, of 515; 8 lose
  it, 2 move to a later line. The two readings are 18 minutes apart at each repository's `HEAD`.
- `packaging/` regenerated.

## Not done

- `affaan-m/ecc` is not in the catalogue, so the bundle does not hold it; a live read gets the fix.
- A line that mentions "login" in another sense still reads as one: a keyword match, said as "mentions".
- `apps/mcp/test/agent-handlers.test.ts` failed once in a full run and passed in isolation and in two more full runs;
  not touched here.
