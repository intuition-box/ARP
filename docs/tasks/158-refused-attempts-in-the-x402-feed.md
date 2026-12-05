# Task 158 — Refused attempts in the x402 feed

**Status:** complete 2026-12-05 on `task/158-x402-refused` (from `origin/dev` `ef20ef4b`; code `8dc97084`, docs
`1319ca77`). `ui-reviewer` PASS, `task-verifier` PASS, post-mortem `.claude/learning/146-refused-attempts-in-the-x402-feed.md`.
Open: `arp_pulse`'s score weighs a `payment-refused` line as a failure (latent, ADR `0210`), the user's decision.
**Closed by task 159** (ADR `0211`, `pulse-score-5`): the score gives it no weight.
**ADR:** `0210`.
**Post-mortem:** `146`.
**Rules:** `code.md`, `security.md` (the line request's signing site, and the signing table's row for lines),
`claims.md`, `portability.md`, `ui.md`, `workflow.md`. Gates: root `bun install --frozen-lockfile`,
`bun run --cwd packages/protocol build`, root `bun run check`, root `bun run test` (90 % coverage), `bun run
test:scripts`; `apps/web` (`tsc -b`, lint, test, `check:tokens`); `apps/cli` (`bun test`, `check:node`, `packages`
then `--check`); `apps/sponsor` tests.
**Required skills:** `arp-contributing`, `intuition` (a new closed word's atom on 13579).

## Why

The user's go, 2026-12-05. A seller of a pre-payment check said, in a public exchange, that the version of the x402
feed he would actually take is "failed and refused attempts in the same feed". Today the hook keeps a
`payment_refused` call locally (task 154) and proposes no line, and the feed lists paid records only.

## The user's decisions (2026-12-05)

1. A refused attempt becomes a line **without a payment proof**.
2. The feed lists refused attempts **apart** and counts them in a separate `refused` bucket, never in `failed`,
   `worked`, `no_delivery` or `buyer_side`.
3. The hook never blocks.
4. Consent is the existing sharing choice (ADR `0191`, `0203`); "always" covers a refused line, as it covers a paid
   one since task 154.

## Build

1. **A closed reason**, `payment-refused`, in `USAGE_REASONS`. The line request's struct and version are unchanged
   (6), as task 150 added two words: `reason` is a string in the struct.
2. **What a refused line signs, and what the sponsor checks.** The endpoint URL with its values removed, the
   `402`'s terms the agent was refused against when the hook has them, no payment. The sponsoring service checks the
   terms against its probe's reading or a live read through the existing pinned client (ADR `0189`), and writes the
   line as form B with no payment level. ADR `0210` says how a refused line is recognised on chain, so the rebuild
   from the chain and the service's appended feed give the same records; the agreement test covers it, `by_payee`
   included.
3. **The feed**: refused records in their own list, `payment: null`, counted in `refused` in `by_endpoint` and
   `by_payee`; schema `arp.x402-outcomes/7`; the note says a refused record is the agent's word only. The hook at pay
   time prints refused counts now that the feed has them.
4. **Hook and CLI**: after a `payment_refused` call the agent proposes the line, keyed by the call's local id
   (`arp-x402: <call-id> refused|no`); `arp share send` and `arp line --x402 <id>` write it, never without the
   sharing choice.
5. **Web**: the endpoint and payee pages show refused counts and records, marked as unbacked by a payment.
6. **Docs**: `x402-feed.md`, `try-x402.md`, `cli.md`, `local-memory.md`, `what-arp-publishes.md`,
   `apps/hook/README.md`, `skills/arp/SKILL.md`, `apps/cli/CHANGELOG.md` (Unreleased), `security.md`'s signing list
   and signing table.

## Do not do in this task

- Touch the score or `SCORE_VERSION`.
- Port anything to Intuition mainnet; sign anything on Base; build the funding-origin signal.
- Change the line request's struct or version.
- Send any network write while building it.

## Acceptance

- In-process unit tests: the request's rules for the new word, the sponsor's refused path (accepted, payee refused,
  unchecked, replay, a second refusal on the same line), the feed's refused list and counts, the agreement test with
  a refused line, the hook's row, proposal and answer, the CLI's input from a refused row, the pay-time sentence, the
  web pages.
- Gates green, 90 % coverage.
- `ui-reviewer`, then `task-verifier` PASS.
