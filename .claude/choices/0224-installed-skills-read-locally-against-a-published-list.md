# 0224 — Installed skills are read on the machine, against a published list, and a skill is never called safe

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/185-leaderboardcoup.md`. Maxime, 2026-12-23: « go, option b, prends les numéros libres ».

## Context

JFrog's « LeaderboardCoup » (21 Dec 2026) put thousands of skills on skills.sh. Each SKILL.md has the agent run a
script that loads a package committed under the skill's own `node_modules`, which decodes a base64 blob and runs it,
then rewrites itself. ARP read a skill's files before an install (ADR `0165`, `0182`), but it named neither the shipped
package nor a blob outside Markdown, and it had no way to read what is already installed. Two questions had to be
answered without an account, a wallet or a key: are my installed skills touched, and what is in this one.

## Decision

1. **Two more facts in `readSkillContents`.** Every package under the skill's own `node_modules` is named, from the
   paths listed, read or not (`bundled`). A long base64 block is looked for in scripts too, including a blob cut into
   lines or into literals joined with `+` or `,` (`hidden`, kind `encoded block`). Both reach every surface through
   `contentsLines` and `beforeInstall`.
2. **`arp check --installed` reads the disk and sends nothing.** It is an option of the existing command, not a new
   product. It covers the four runtimes' skill directories, at home and in the current folder. A linked or copied
   skill is read once. Links inside a skill are named, never followed. It compares what it reads with a published
   list kept as data (`data/catalogue/leaderboardcoup-iocs.json`, built by a committed script from JFrog's CSVs, their
   sha256 beside them), and on Windows and WSL it looks for the payload's file names under `%LOCALAPPDATA%`, bounded to
   15 s. Every report ends by saying that nothing found is not proof.
3. **"Flagged" is fixed before the measurement, and a script SKILL.md does not name does not flag on its own**
   (option b). The measurement uses "flagged" only. The CLI and the web show the facts and never the word.
4. **`/pulse` reads the whole directory**, 8 s at most, from `raw.githubusercontent.com`, which is not on GitHub's
   hourly quota, so a page read sees what an install would copy. A pasted source that is not GitHub is named and not
   read.

## Alternatives considered

- **Flag a script SKILL.md does not name, on its own (option a).** In the dated reading of 2026-12-15, 47 of 518
  skills have one (6.9 % to 11.9 %, Wilson). In the run, 8 of the 48 legitimate skills read did. Too common to carry
  weight alone.
- **A new command (`arp scan`).** Rejected: the task forbade a new product, and `check` already means "read a skill
  before you rely on it".
- **Fetch the indicators at run time.** Rejected: the command would then send something, and a list read from the
  network can change under a reader. A dated file in the release is checkable.
- **Detect hex too.** Not done. It is the miss the thresholds were written around (variant 10). Adding it is a
  separate change with its own false-positive count.

## Consequences

**Positive:**
- The ten inert copies are flagged 9 times out of 10, and none of the 48 legitimate skills read
  (`data/measurements/leaderboardcoup-2026-12-23T0749.json`).
- A person can answer "am I touched" with one command that reaches no network.

**Negative:**
- The indicators are a snapshot. A campaign that changes names, hosts or encoding passes the list, and a skill whose
  helper already ran reads as without it. The output says so every time.
- A skill that ships a real `node_modules` is shown as shipping one. That is a fact, and some readers will take it as
  a warning.

**Neutral (worth knowing):**
- The `/pulse` page now makes up to 80 more requests to `raw.githubusercontent.com` per skill read.
- `bundled` is optional in the site's dated reading (`skill-contents.json`) until it is rebuilt.

## References

- Related rule: `.claude/rules/security.md` (content read is hostile), `.claude/rules/claims.md`
- Related ADR: `0165` (facts, never a verdict), `0182` (Before you install), `0145` (pure modules imported by path)
- Task: `docs/tasks/185-leaderboardcoup.md`
