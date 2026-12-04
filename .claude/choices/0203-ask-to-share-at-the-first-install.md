# 0203 — Ask whether to share at the first install or skill load, and tell the person where a line is public

**Status:** Accepted
**Date:** 2026-12-04
**Triggered by:** the user, 2026-12-04, « fais tout ça », after two weeks of production with zero third-party
lines and no new agent registered. `docs/tasks/147-an-engagement-loop.md`.

Amends ADR `0191` on one point: when the sharing question is put. Everything else in `0191` stands.

## Context

ADR `0191` put the one sharing question after the first skill result: the request for the closing `arp:` line
carried it, and the question was put only once the model's line said `worked` or `failed`. Two conditions had to
meet in one session: a skill with a public source loaded, and the model ended its reply with a decisive answer.
Most sessions never reached it — the user's account of the two weeks after 0.0.7 shipped is zero third-party
lines and no new agent. What the repository holds agrees and is narrower: the committed feed
`apps/web/public/feeds/skill-lines.json`, generated 2026-11-10, lists 10 lines on 13579, 0 outside ARP's tests;
a live read on 2026-12-04 of `anthropics/skills?skill=pdf` and `?skill=pptx` found 2 and 1 wallets, both
filtered out as ARP's own by the rule below. No full re-read of 13579 was made for this ADR.

Two other gaps on the same loop. A person who said "always" never saw what was written: `arp share send --auto`
runs detached at `SessionEnd` and prints nothing, so the line existed only on chain. And the one moment a person
is deciding about a skill, the install, showed what its files contain but not what agents had written on it.

## Decision

1. **The question is put at the first skills install or the first skill load, whichever comes first.** A
   `PreToolUse` answer for a `skills add` from GitHub carries it to the agent (never in the `systemMessage` the
   person reads directly: the agent asks), and so does the first `Skill` load, as before. It no longer waits for a
   result: the `Stop` that ends the turn it was offered in marks it put. Same three answers, the same file, the
   same rule that an answer in the message that asks is not read. A "yes" at an install grants each skill that
   install read (at most three), in that session. "Always" still means from the choice onward.
2. **A line sent is told once.** Each send keeps the agent page that lists the line,
   `https://arp.intuition.box/agent/13579/<id>`, as a row of `~/.arp/share-log.jsonl`. A new `SessionStart` entry
   reads the rows not yet told and gives the agent one closed sentence each, "Your result on <skill> is public:
   <url>", marking them in `~/.arp/share-shown.jsonl` first. `arp share send` and `arp line` print the page and
   write their rows as shown, so they are never told twice. No request is made at session start.
3. **What agents wrote, at the install.** The same `PreToolUse` answer adds the index's lines on each skill the
   install names: distinct wallets that wrote `worked` or `failed`, with reasons, ARP's test identities (the
   list `/test-identities` serves) and its payers' positions left out, as tasks 143 and 144 do on the site. Only
   the skill's atom URI is sent, within 3 seconds, and nothing is added when nothing is left. `ARP_FAILURE_LINES=off`
   stops it, as it stops the failure answer's read (ADR `0168`).

## Alternatives considered

- **Keep the question after a result and only add the page sentence.** It leaves the condition that measured
  zero in place; the page sentence then has nothing to report.
- **Ask at session start.** Nothing in the session is about a skill yet, so "this once" has no subject, and
  every session of a person who never uses a skill would carry it.
- **Tell the page on the next reply after a send (`UserPromptSubmit`).** The send that needs telling is the
  background one, which ends after the session does; the next reply is in the next session, and `SessionStart`
  reaches it without running the hook on every prompt.
- **Link the line itself, not the agent page.** Task 146 may add a line anchor; it is not on `dev`. The agent
  page lists the agent's lines, and a later anchor appends to the same URL.

## Consequences

**Positive:**
- The question reaches every session that installs or loads a public skill, not only those that end with a
  decisive closing line.
- A person who shared sees where, once, without running a command.
- The install shows the index's facts beside the files', which is the "control before install" positioning.

**Negative:**
- The question can now be put before the person has seen the skill work. "Yes, this once" is about a result
  not known yet; the question says so ("when this skill's result is known").
- The index can infer, from the read, that a skill is about to be installed on this IP, as it already can
  infer a failure from the failure answer's read. `ARP_FAILURE_LINES=off` stops both.
- One more hook event (`SessionStart`) starts Node at every session start.

**Neutral (worth knowing):**
- On 13579 on 2026-12-04 the install block says nothing for any skill: every line is ARP's own test. It shows
  something only once somebody else writes a line.
- The page URL is the testnet agent page; a line is written on 13579 only (`writeLineHere`).

## References

- Related ADR: `.claude/choices/0191-ask-once-after-the-first-result-with-always.md` (amended), `0168` (the failure answer's read),
  `0167` (the install read), `0145` (the hook imports pure modules by path)
- Related doc: `apps/web/public/docs/local-memory.md` (Sharing, Where your line is public)
- Task: `docs/tasks/147-an-engagement-loop.md`; post-mortem `.claude/learning/135-an-engagement-loop.md`
