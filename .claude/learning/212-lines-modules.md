# 212 — The lines group: the skill lines feed's read and the result lines' reads, as modules

**Task:** `docs/tasks/223-lines-modules.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/223-lines-modules`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/skill-lines-read.ts` — `readSkillsOfUsesEdges`, `readSkillLinesFeed`; no chain named, deployment fields, predicates, test identities and attestors passed in.
- `packages/protocol/src/result-lines.ts` — `lineWriters`, `readResultLines`, `lineHolders`, `aboutASkill`, over an injected transport and the caller's wallets.
- `scripts/build/build-skill-lines-feed.ts` — wrapper over `x402FeedDeployment` (task 222) and `sponsorLineRequests(...).readRefused`.
- `scripts/helpers/line-writers.ts` — keeps `OURS`, `USES`, raw `graphql`, same exports, bound to testnet 13579; its six importers untouched.
- `packages/protocol/test/skill-lines-read.test.ts`, `test/result-lines.test.ts` — 12 tests.

## Surprises

- The helper's reads now go through `createGraphqlTransport`, which is stricter than the raw fetch (throws on `errors` beside `data`, on a non-OK status, caps a body at 8 MiB). No figure changed.
- `intuition-source.test.ts`'s dynamic import of the whole index timed out again under a full run (also task 222). Pre-existing, passes alone.

## Decisions made

- **Not exported from the package index** — an export would put both modules in the CLI bundle, which does not use them; the sponsoring service takes the export when it builds a feed. Recorded in the task file; falls under ADR `0249`.

## Rules touched

- `.claude/rules/code.md` — sufficient; every public function has a test, the one cast is commented.
- `.claude/rules/portability.md` — sufficient; chain bindings stay in `src/arp/` and the scripts.
- `.claude/rules/claims.md` — sufficient; the verifier re-ran the 1155 build and diffed it against the committed feed: identical but `generated_at`.

## Suggestions for future tasks

- `readSkillLinesFeed`'s test feeds an empty usage, so the usage merge (lines 100–101) and the account-request path with real levels are covered only by the live before/after diff. When the sponsoring service takes this export, add a test where one skill carries a line and one account line asks for its kept request.
- The `intuition-source.test.ts` timeout has now recurred in two tasks; give it its own timeout or move the dynamic import out of the full run.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier; it does not move ARP up, it puts the read behind the skill lines feed under tests where the sponsoring service can call it, with the feed's output unchanged.
