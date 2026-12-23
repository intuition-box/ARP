# 0225 — The search asks skills.sh itself where no Node runs

**Status:** Accepted
**Date:** 2026-12-23
**Amends:** ADR `0217` (the bundled search starts with a `node` on `PATH` where the host refuses its own runtime): what
happens when there is no such `node`.
**Triggered by:** the user's run of the `.mcpb` 0.0.12 in Claude Desktop on Windows, 2026-12-23: `arp_pulse` answered
`NO_NODE_RUNNER`. After installing Node.js and restarting Windows, the same search returned 100 results for "video
editing", `affaan-m/ecc@video-editing` then `social-media-skills/video-editing-skill`. The user's « oui fais la 186 ».

## Context

ADR `0217` left one case open, and the run above landed in it: Desktop refuses to start the bundled copy with its own
runtime, and the machine has no Node.js. The search then said to install Node 22 and restart. The user did, and had to
restart Windows for Desktop to see the new `PATH`. A person trying ARP for the first time stops at that step.

`skills find` (`skills@1.7.6`, `searchSkillsAPI` in the bundled `skills-cli.js`) is one anonymous
`GET https://skills.sh/api/search?q=<query>` with no limit, followed by every row printed in the API's order, with its
count from `formatInstalls`. The package does nothing else for a `find`, apart from its telemetry event.

## Decision

1. **Only where no process can start the copy.** `orDirect` (`apps/mcp/src/handlers/pulse.ts`) acts on
   `NO_NODE_RUNNER` alone. A copy that started and failed, timed out or was cancelled is still the answer, and a
   machine with a runner keeps running the package (ADR `0201`, `0217`).
2. **The same request, read the same way.** `searchSkillsDirect` (`apps/mcp/src/search-direct.ts`) makes the
   package's request, with no limit, and prints what the package prints, so `parseSkillsFind`, the fusion and the
   score read it unchanged and the rank a score is built on is the same. Measured by `scripts/measure/search-parity.ts`
   on 2026-12-23 08:11 UTC: 5 queries, identical row for row with install counts
   (`data/measurements/search-parity-2026-12-23T0811.json`; "video editing" 100 rows).
   Each printed field goes through `sanitizeField`, the package's `sanitizeMetadata` (terminal sequences and control
   characters out, line breaks to a space): a repository's author writes `name`, and a line break in it would
   otherwise print a row of its own with any install count. Compared with the package's own function over 200,000
   random strings of escapes, controls and letters on 2026-12-23: no difference. A numeric string count is counted as
   the package's arithmetic counts it.
3. **A failure is a cause, never an empty list.** A status other than 200, no network or a body that is not JSON is a
   `SearchFailure`, so the search says `unavailable` rather than "nothing exists for this need".
4. **Not parsed through `parseSkillsIndex`.** That reader serves the site, caps at 50 rows and prefers `skillId` to
   `name`. Going through the CLI's text keeps one reader for both paths.

## Consequences

- Claude Desktop on a machine without Node.js searches. No program of skills.sh runs there, so its `find` telemetry is
  not sent; the query still goes to skills.sh, as with the package.
- Two copies of one format: if a later `skills` changes how `find` prints, `parseSkillsFind` changes and
  `skillsFindText` must follow. `search-parity.ts` is the check.
- `NO_NODE_RUNNER` is now seen only when the direct request also fails, behind its own cause.
- Unverified until the user runs the 0.0.13 `.mcpb` on a Windows machine without Node.js, compared on the same day with
  a run that has Node.

## Alternatives considered

- **Ship Node with the extension.** Tens of megabytes per platform, for one HTTP request.
- **Load the package in process.** Refused by ADR `0217` §4: its private `HOME` would not hold.
