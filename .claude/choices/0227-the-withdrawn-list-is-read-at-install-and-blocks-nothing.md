# 0227 — The withdrawn list is read at install, by `arp check` and by `arp_get_skill`, and blocks nothing

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/189-withdrawn-at-install.md`, the open item of ADR `0226`

## Context

ADR `0226` took JFrog's LeaderboardCoup sources out of `arp_pulse` and `/search`, and left three places that read a
skill without consulting the list: the hook before `npx skills add` (ADR `0167`), `arp check <skill>` (task 115) and
`arp_get_skill` (the sponsored modes). The hook is the one place ARP speaks at the moment of an install, so a person
who found a withdrawn skill elsewhere and installs it got the skill's files read and reported, with no word of the
report.

## Decision

All three consult `data/catalogue/withdrawn-sources.json` through `packages/protocol/src/withdrawn.ts`, and say the
same sentence, `withdrawnNotice`: « Withdrawn: <source> is listed by JFrog Security Research in its LeaderboardCoup
report (2026-12-21). ARP read none of its files. The report: <post> ».

- **The hook** answers a withdrawn install with that sentence in `systemMessage` and `additionalContext`, and sends
  nothing: no request to GitHub, none to the index, no sharing question. It still returns **no `permissionDecision`**:
  ADR `0165` holds, the runtime's own permission flow decides, and the person sees the sentence before the command runs.
- **`arp check`** prints the sentence and reads nothing.
- **`arp_get_skill`** refuses with the sentence as its error once the content server's receipt names the URL: nothing
  is handed to the agent, no receipt is kept and nothing is installed. The atom id alone does not name a source, so the
  request to ARP's own content server is made; no file of the skill reaches the agent.

A source is matched by `owner/repo` for a GitHub install or URL, and by host for any other URL (`isWithdrawnUrl`),
the two forms skills.sh names a source by.

## Alternatives considered

- **Deny the install in the hook** (`permissionDecision: "deny"`). Rejected: it reverses ADR `0165` for one list,
  and a list ARP did not compile is a third party's reading, not ARP's verdict. Maxime asked for the sources to leave
  the results, not for installs to be blocked.
- **Refuse in the content server instead of the client.** Not needed today: 0 of the catalogue's repositories are on
  the list (measured 2026-12-23 over every `data/catalogue/*.json`, see the task file), so the server path is latent.
  The client check covers a source listed later.

## Consequences

**Positive:**
- The install moment says what the search already says.

**Negative:**
- The hook bundles the 523-source list; it grows with each rebuild.

**Neutral (worth knowing):**
- The hook's sentence names the source as the command wrote it, so a URL install names the URL.
- The Update #2 hosts outside the CSVs are still not withdrawn (ADR `0226`).

## References

- Related ADR: `.claude/choices/0226-*.md`, `0165`, `0167`
- Related rule: `.claude/rules/claims.md`
