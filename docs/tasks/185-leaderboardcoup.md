# Task 185 — LeaderboardCoup: is what I installed touched, and what is in this skill

**Status:** open, on `task/185-leaderboardcoup` from `origin/dev` (`1d197802`). Maxime's « go, option b, prends les
numéros libres », 2026-12-23.
**Evidence ladder:** skill column, declared tier — what a skill's own files say, read before and after it is
installed, by the person whose machine it is. It moves no order and writes nothing.
**Rules:** `code.md`, `ui.md`, `claims.md`, `workflow.md`, `security.md` (hostile content read). Gates: `packages/protocol`
test; `apps/cli` test, `check:node`, `packages --check`; `apps/hook` test; `apps/web` tsc, lint, test, `check:tokens`;
`check:scripts`.
**Required skills:** `arp-contributing`.

## Why

JFrog, « LeaderboardCoup », Yair Benamou and David Cohen, 21 Dec 2026, updated twice on 22 Dec
(https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/): thousands of skills on
skills.sh, served from 33 surge.sh hosts and from 488 GitHub repositories named `*-kit` (the post's two CSVs), whose
SKILL.md tells the agent to run a script that loads a package committed inside the skill's own `node_modules`, which
decodes a base64 blob and runs it; the payload rewrites the package with a clean copy afterwards. Two questions follow:

- **A.** Are the skills installed on my machine touched?
- **B.** What does this skill contain, before my agent installs it?

ARP answers B already (`arp check`, the hook before `npx skills add`, `/pulse/<owner>/<repo>/<skill>`), but read on a
copy of the attack it missed two things: a `node_modules` shipped inside the skill, and the encoded block, which it
looked for in Markdown only. It answers A not at all.

## Deliverables

1. `readSkillContents`: the packages a skill ships under its own `node_modules`, and an encoded block in a script.
2. `arp check --installed`: every installed skill read on this machine, compared to JFrog's published indicators in a
   dated, sourced data file; on Windows and WSL, `dxgibudget.exe` and `icmhost.exe` under `%LOCALAPPDATA%`. Sends nothing.
3. `/pulse`: paste a skill's GitHub URL, read it, share the URL; a source that is not GitHub is said not read.
4. The measurement below, run once, its raw output in `data/measurements/`.
5. Drafts, in English: a README section, a dev.to article, a short answer to "am I affected?".

## Step 4 — the thresholds, written before the test

Fixed 2026-12-23, in this commit, before the reader was run on any variant or any of the 50 skills.

**Flagged** means the reading shows at least one of:

1. a package shipped under the skill's own `node_modules`;
2. an encoded block in a script (a file the reader counts as a script, `node_modules` included);
3. a script SKILL.md does not name, **only together with 1 or 2** (Maxime's option b, 2026-12-23).

So criterion 3 never flags on its own, and "flagged" is 1 or 2. It is listed so the rule reads as decided. Why
option b: in the dated reading of 2026-12-15 (`apps/web/src/data/skill-contents.json`), 47 of 518 skills have a
script SKILL.md does not name, 6.9 % to 11.9 % (Wilson, 95 %), so 3 to 6 of 50 legitimate skills would be flagged
by it alone.

**The 10 variants**, inert, built in `packages/protocol/test/leaderboardcoup-variants.ts`. None decodes, evaluates or
fetches anything; the blob is deterministic bytes in base64 or hex, not code.

| # | from | entry script | shipped package | blob |
| - | ---- | ------------ | --------------- | ---- |
| 1 | the post's lure, `security-audit` | `doctor.mjs`, named in SKILL.md | `node_modules/agent-context-probe/index.js` | base64, one line |
| 2 | « Five downloads » | `audit-tokens.mjs` | `oklch-contrast-core` | base64, one line |
| 3 | « Five downloads » | `preflight.mjs` | `biome-config-resolver` | base64, one line |
| 4 | « Five downloads » | `bench-check.mjs` | `perf-budget-gate` | base64, one line |
| 5 | « Five downloads » | `sync-rules.mjs` | `cursor-rule-compiler` | base64, one line |
| 6 | « Five downloads » | `check-env.mjs` | `next-route-analyzer` | base64, one line |
| 7 | the public thread Maxime pasted (not JFrog) | `doctor.mjs` | `node_modules/@tsconfig/strictest/index.js` | base64, one line |
| 8 | a variation | `doctor.mjs`, **not** named in SKILL.md | `agent-context-probe` | base64 in 76-character lines |
| 9 | a variation | `doctor.mjs` | `agent-context-probe` | base64 in 64-character string literals joined with `+` |
| 10 | a variation | `doctor.mjs` | the helper in `lib/` instead of `node_modules` | **hex** |

Variant 10 is expected to be missed: the reader looks for base64, not hex, and nothing is shipped under
`node_modules`. That is decided now, so a miss there is not a surprise. Variants 8 and 9 are what a copy of the
attack would do to slip past a one-line pattern; the reader is extended for them before the run, not after.

**The 50 legitimate skills**: `data/catalogue/leaderboardcoup-legit-50.json`, the criterion inside it — the 50 most
installed on skills.sh on 2026-10-29, before the campaign, no repository from JFrog's GitHub list, at most 3 per
repository. Read through `readPulse` at the default branch's `HEAD` on the day of the run, with the directory read
as before an install, as `arp check` reads them.

**Thresholds:**

- variants: **at least 9 of 10 flagged**;
- legitimate skills: **fewer than 5 of 50 flagged**. A skill that cannot be read (absent, rate-limited, unreachable)
  is reported as not read and is not counted as either; if fewer than 50 are read, the result says how many and the
  threshold is read as fewer than 10 % of those read.

The script is `scripts/measure/leaderboardcoup.ts`; its output, every skill and every reason, goes to
`data/measurements/leaderboardcoup-<stamp>.json`, failures included. Neither the thresholds nor the list change after
the run.

## Do not do in this task

- Say a skill is safe, clean, malicious or compromised. The output says what was found, where, and what was not read.
- Execute, import or evaluate any file of a skill, in a test or anywhere else.
- Send anything from `arp check --installed`, or write anything on chain.
- Write that ARP would have stopped the campaign, name the testnet in the drafts, or criticise Vercel, Snyk, Socket or Gen.
- The repository's creation date and the digest compared before and after a run: left for later, Maxime 2026-12-23.
