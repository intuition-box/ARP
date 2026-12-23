# 0231 — skills.sh's security audits are shown wherever a skill is chosen, and block nothing

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/193-skill-audits.md`. Maxime, 2026-12-23: « ce skill doit ressortir
https://www.skills.sh/vercel-labs/skills/find-skills/security/snyk critical aussi », then « partout, aussi dans arp_pulse
et la page skill ».

## Context

skills.sh publishes, per skill, the verdicts of five security partners (Gen Agent Trust Hub, Socket, Snyk, Runlayer,
ZeroLeaks) at `GET /api/v1/skills/audit/{source}/{skill}` (its API reference, `/docs/api`, read 2026-12-23). For
`vercel-labs/skills/find-skills`, read 2026-12-23: Snyk `fail`, risk `CRITICAL`, audited 2026-12-22, and the other four
`pass`. ARP read none of it: the hook, `arp check`, `arp_pulse`, `arp_get_skill` and the skill page showed the skill's
files, its lines and GitHub's figures, and said nothing of a partner's failing verdict.

## Decision

All five read the audits through one module, `packages/protocol/src/skill-audits.ts`, and say the same thing: every
verdict that is not `pass` (`fail` before `warn`), with its risk, the day the partner audited and the link to its
analysis on skills.sh, then how many passed. A `404` is skills.sh's "no partner has audited this skill yet" and is
said so; a failed read is said so, never as "no audit".

- **The hook** (before `npx skills add`), **`arp check`** and **`arp_get_skill`** print the block; `arp_get_skill`
  puts it in the install question the person reads, too. **`arp_pulse`** carries it on each shown result as
  `security_audits`, and its `read_this` asks the agent to show `did_not_pass` before an install.
- **The skill page** reads them through `apps/api`'s new `GET /skill-audits?id=owner/repo/skill`, because skills.sh
  sends no CORS header. The API asks skills.sh on demand, keeps an answer six hours, never stores a `404` and stores at
  most 200 answers a UTC day, as `/x402/last-purchase` does (ADR `0187`).
- **Nothing is blocked and nothing is scored.** No `permissionDecision` (ADR `0165`), no weight in `pulse-score.ts`
  (ADR `0143`). A partner's verdict is somebody else's reading, dated.
- **What leaves the machine** is the skill's `owner/repo/skill`, which the command or the search already names.
  `ARP_SKILL_AUDITS=off` sends nothing to skills.sh, from any of the four local readers.

## Alternatives considered

- **Withdraw a skill that fails an audit, as ADR `0226` does for JFrog's list.** Rejected: Snyk's `CRITICAL` on
  find-skills is one partner of five, and its own summary calls the prompt-injection risk "medium risk: 0.30". A list a
  research team compiled after an incident is not the same kind of thing as an automated scan, and Maxime asked for the
  verdict to show, not for the skill to go.
- **Bundle a dated copy, as `outside-signals.json` does.** Rejected: an audit is re-run as a skill changes (Snyk's and
  Gen Agent's of find-skills are a day old), and the hook and `arp_pulse` meet skills no catalogue lists.
- **Show only the failing partner.** Rejected: "1 of 5" is the fact that lets a person weigh it; the count of passes is
  one line.

## Consequences

**Positive:**
- A person sees a partner's failing verdict at every moment a skill is chosen, with the link to read it.

**Negative:**
- One more request at install, in a search and on a skill page, to a host ARP does not run. Each is bounded (3 s in
  the hook and `arp_pulse`, the check's 8 s, 10 s in the API) and says when it did not answer.
- skills.sh's reference says the route needs a Vercel OIDC token; it answered without one on 2026-12-23. If that
  changes, every reader says "not read" and the API's cache serves its last answer.

**Neutral (worth knowing):**
- A skill whose source is not on GitHub (a well-known host) is asked about in `arp_pulse` by its host and skill; the
  hook and `arp check` ask only for GitHub sources.

## References

- Related ADR: `0165` (facts, not a verdict), `0167` (the hook before an install), `0187` (an on-demand cache in
  `apps/api`), `0226`, `0227` (the withdrawn list)
- Related doc: `docs/22_RUNNING_THE_NODE.md` (the outbound connections and `ARP_SKILL_AUDITS`)
- Related rule: `.claude/rules/claims.md`
