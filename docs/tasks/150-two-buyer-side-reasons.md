# Task 150 — Two buyer-side reasons, never held against the endpoint

**Status:** verified 2026-12-04, `task-verifier` PASS (round 1), post-mortem `.claude/learning/138-two-buyer-side-reasons.md`; on the worktree branch, for the orchestrator to merge into `dev`.
**ADR:** `0205` (amends `0138`, `0159`, `0090`).
**Rules:** `code.md`, `security.md` (the line request's signing site), `claims.md`, `portability.md`,
`workflow.md`. Gates: `packages/protocol`, `apps/sponsor`, `apps/hook`, `apps/mcp`, `apps/cli` (test,
`check:node`, `packages --check`), `apps/web` (`tsc -b`, lint, test, `check:tokens`), root `bun run check`,
`test:scripts`, root `bun run test` (the 90 % coverage gate).
**Required skills:** `arp-contributing`, `intuition` (through `intuition-integrator`).

## Why

The user's brief, 2026-12-04, from a public exchange. ARP announced two buyer-side reasons; an x402 payer
answered that most failed paid calls are a timeout: the seller usually finishes the work, and the loss is
that the result existed only in the response that expired. `no-delivery` ("paid, got nothing back", ADR
`0159`) held that case and a seller who answered with nothing usable, and counted both against the
endpoint. The brief: « une raison pour un appel expiré avant toute réponse, une pour une preuve de paiement
renvoyée ».

## Do not do in this task

- Change the line request's struct or version without a reason the struct needs.
- Rewrite or reinterpret an existing line: the graph is append-only.
- Wire the hook's local outcomes to a line (task 125 left that to the user).
- Change `arp-usage.ts`, the proposed HOL adapter rule (a third party's rule, not ARP's ranking).

## What was done

**The words** (`packages/protocol/src/declare/usage-words.ts`): `USAGE_REASONS` gains `timed-out` (the buyer
stopped waiting before any response arrived; a payment may be named, or none) and `proof-only` (the
payment's proof came back and the result did not, the payer putting the loss on its own side; with its
payment). `no-delivery` is narrowed: the seller answered and nothing usable came back. Two sets:
`BUYER_SIDE_REASONS` (`timed-out`, `proof-only`) and `PAID_REASONS` (`no-delivery`, `proof-only`).

**The line request** (`packages/protocol/src/sponsor/line.ts`): **no version bump, still 6.** `reason` is a
`string` in the EIP-712 struct, so no type changes. `parseLineRequest` refuses any `PAID_REASONS` word
without a payment (was `no-delivery` only). A sponsor built before this task refuses a request with a new
word (`malformed`, `reason`) and accepts every other: the CLI and the sponsor need not ship together, and
the new words work once the sponsor is redeployed. `security.md`'s signing list says so.

**`arp line`** (`apps/mcp/src/line.ts`): the same rule before anything is signed. The direct-declare tool's
`reason` enum (`apps/mcp/src/tools.ts`) lists seven, asserted equal to `USAGE_REASONS`.

**The score** (`packages/protocol/src/pulse-score.ts`): `lineWeight` is 0 for a failure whose every reason is
buyer-side, in every domain, for every reader; such a wallet counts in `failuresThatDoNotApply`.
`SCORE_VERSION` `pulse-score-4`. No line on 13579 carries either word, so every score today is unchanged.

**The x402 feed** (`packages/protocol/src/x402-feed.ts`): a record whose every reason is buyer-side stays in
`records` and is counted in `by_endpoint[…].buyer_side`, never in `failed`. Schema `arp.x402-outcomes/5`.
The published feeds under `apps/web/public/feeds/` were built before and still say `/4` (not rebuilt here).

**The hook** (`apps/hook/src/classify.ts`): a settlement in the payload with nothing else back (blank
content) or with a timeout after it is `paid_proof_only`, which was `paid_no_delivery`; `paid_no_delivery`
keeps a settlement followed by any other failure; `timeout` is unchanged. The file's table gives each
outcome's corresponding line reason; nothing turns one into a line. `activity.ts` reads the new outcome.

**Docs**: `docs/28`, `apps/web/public/docs/lines.md`, `x402-feed.md`, `glossary.md`, `concepts.md`,
`cli.md`, `mcp-tools.md`, `what-arp-publishes.md`, `local-memory.md`, `docs/22`, `docs/31`, `docs/34`
(the two term ids on 13579), `apps/hook/README.md`, `skills/arp/SKILL.md`, `apps/cli/CHANGELOG.md`
(0.0.7, unreleased). ADRs `0090`, `0138`, `0159` carry the amendment in their headers.

**Existing `no-delivery` lines** stay as written and keep counting against the endpoint: written before
2026-12-04 they may be any of the three, and nothing tells which.

## The atoms on 13579

Read 2026-12-04 with the MultiVault's `calculateAtomId` and the indexer:

| word | term id | exists |
| --- | --- | --- |
| `timed-out` | `0xc0fd291b863bdef32131faedfb0371f1f9589b1b109beec0097a2ac12badf680` | no |
| `proof-only` | `0x72a0d526209e6f957a45a9e8d4d9751cfe9fc9b338658885ae2dc51147bb9813` | no |

Created on first use: `prepareUsageContext` plans a `create-atom` call for a missing word, and the
sponsoring service's `/line` sends it. `scripts/measure/signal-generator-terms.ts` lists both for its next
run.

## Not settled

- The x402 feeds are rebuilt by `scripts/build/build-x402-feed.ts` (with `--test` for the test feed) at the
  next build; until then they say schema `/4`.
- Redeploy the hosted sponsor for the new words to be accepted; the CLI with them ships as 0.0.7.
