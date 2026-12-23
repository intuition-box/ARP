# 184 — The clients write a line on mainnet 1155, opted into

**Task:** `docs/tasks/195-clients-on-mainnet.md`
**Completed:** 2026-12-23
**Commit:** `b7042af0` on `task/195-clients-on-mainnet` (on top of `origin/dev` `1a3c3247`)
**Verifier verdict:** PASS (second round; the first returned five items, all fixed in the amended commit)

## What shipped

- `apps/mcp/src/desktop/loop.ts`: `writeAccountLine`. It signs the list-tool and line requests for chain 1155 with
  `agentRegistry` and `agentId` both `""`. It mints nothing, creates no identity, approves nothing and signs no
  transaction. A domain is dropped and reported as `domainDropped`. An x402 line and a new domain are refused. The
  page is the portal triple URL.
- `apps/mcp/src/line.ts`: `writeLineHere` on 1155 requires `ARP_SPONSOR` and refuses before `agentFor()` creates a key.
- `apps/mcp/src/config.ts`: `IN_CONTEXT_OF` falls back to `arp.lines.inContextOf`.
- `data/deployments/1155.json`: adds `arp.sponsor`, so `LINE_PAYERS` on mainnet names it (ADR `0228` item 1 as amended).
- `apps/cli/src/share.ts`, `cli.ts`: `recordPublished` and `sendShared` keep the page the writer names.
- Tests: three `writeAccountLine` cases in `write-line.test.ts`. A new file, `apps/mcp/test/line-mainnet.test.ts`,
  loads fresh under `ARP_TARGET=mainnet` and checks that a missing `ARP_SPONSOR` is refused with an empty
  `ARP_HOME`. One `share.test.ts` case checks the portal page in the log.
- Docs: ADR `0233`, `apps/mcp/README.md`, `docs/27` §3 row 3, `docs/28:59`, and `security.md` line 53 (the unpaid
  account-line clause). CHANGELOG under the open 0.0.15 section.

## Surprises

- `security.md`'s signature-site list had been stale since ADR `0232`. It still said a no-agent line request was
  "accepted only beside a payment". Task 194 changed the verifier, and this task shipped the first client that signs
  the unpaid form; the rule was corrected only then. When a verifier's options change, check the signature-site list
  in the same task.
- A JSON rewrite of `1155.json` escaped existing em-dashes as `\u2014`. The meaning was the same but the diff was
  noise. Edit deployment records by hand or keep the serializer's `ensure_ascii`-style behaviour off.
- The first round cited ADR `0232` (the service side) where the client decision is ADR `0233`. Two ADRs on one day
  invite this. Cite the ADR that decided the behaviour the comment describes.

## Decisions made

- **A mainnet client line is the key's account, not an agent.** ADR `0233`.
- **A domain is dropped, not refused, on 1155.** Refusing would lose every hook line there for a classification. ADR `0233` item 4.
- **Public site docs unchanged.** No 1155 service is hosted and its sends are off. ADR `0233` item 7.

## Rules touched

- `.claude/rules/security.md`: was missing the unpaid 1155 account line in the signature-site list. Fixed in this
  task (line 53). The mainnet-signing table is unaffected because the client signs no transaction.
- `.claude/rules/claims.md`: sufficient. Check 5 caught `docs/28:59`. The `13579 only` hits that remain are surfaces
  not ported (declare, hosted, content server, web) or the hosted instance (`docs/31`).
- `.claude/rules/portability.md`, `code.md`: sufficient.

## Suggestions for future tasks

- When a client starts signing an existing request type in a new form or on a new chain, grep the security.md
  signature-site list for that type and amend it in the same commit.
- Test the module-load chain branch with a fresh `vi.resetModules()` import, as `line-mainnet.test.ts` does. A
  manual smoke is not a test.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. A line is its writer's declared word about a skill, and this lets a client write that
word on mainnet 1155. Nothing is sent, so it moves ARP up no tier today.
