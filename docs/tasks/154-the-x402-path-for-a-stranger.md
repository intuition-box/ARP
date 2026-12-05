# Task 154 — The x402 path, end to end, for someone who isn't us

**Status:** complete 2026-12-05 on `task/154-x402-path` (from `origin/dev` `313978ba`), verified by `task-verifier`, post-mortem `.claude/learning/142-the-x402-path-for-a-stranger.md`. C (wallet link) skipped and G (`by_payee`) not done, ADR `0206`. **Acceptance 1, the timed clean-machine run with a real payment, was not run**: it is the user's.
**ADR:** `0206` (one ADR for the decisions below).
**Post-mortem:** `142`.
**Rules:** `code.md`, `security.md` (no new signing site, below), `claims.md`, `portability.md`, `ui.md`,
`workflow.md`. Gates: root `bun install --frozen-lockfile`, `bun run --cwd packages/protocol build`, root
`bun run check`, root `bun run test` (90 % coverage), `bun run test:scripts`; `apps/web` (`tsc -b`, lint, test,
`check:tokens`); `apps/cli` (`bun test`, `check:node`, `packages --check`).
**Required skills:** `arp-contributing`, `intuition` (the payment level's creator, below).

## Why

Task 152 measured **0** lines from wallets outside ARP since 2026-11-11, and the funnel of 2026-12-04 shows
**0** searches. The first record backed by a real payment (2026-12-04, 0.001 USDC on Base mainnet to OneSource,
settlement `0xba0eea99b12afb5b0a4542d75513fc421097e6d6e5ec5ee53764fa23453aff82`) was written by ARP's own test
identity (agent 12) with `arp line` and seven flags typed by hand (`--payment-tx`, `--network`, `--pay-to`,
`--asset`, `--price`, `--terms-at`, `--reason`). No stranger will do that. People outside ARP wait for real
records. Intuition mainnet is not the blocker: lines stay on testnet 13579 and the feed reads payments on Base
mainnet. The mainnet port stays blocked by ADR `0135`/`0138`.

## Goal

A developer who already pays x402 endpoints from Claude Code goes from discovering ARP to a record in
`x402-outcomes.json` without typing a payment field by hand, and sees it on a page they can share. Target:
under 10 minutes on a clean machine, measured.

## The flow today

| # | step | state on 2026-12-05 |
| --- | --- | --- |
| 1 | discover | exists |
| 2 | install the plugin, sponsored | exists |
| 3 | link the paying wallet | missing as a guided step; the feed already accepts the `agentWallet` of an ERC-8004 agent the writer holds |
| 4 | paid call classified by the hook | partial: `payment_required`, `payment_refused`, `paid_proof_only`, `paid_no_delivery`; a settled call that worked has no class |
| 5 | write the line | manual, seven flags |
| 6 | the line becomes a feed record | manual rebuild |
| 7 | see it | exists since 0.0.8: the line's public page |
| 8 | read the endpoint before the next payment | partial: the `LastPurchase` card, no page per endpoint |

## Build, in order

- **A. Hook.** A class for a settled call that worked (`paid_worked`). Keep with each paid outcome what a line
  needs: the settlement's network and transaction, and the `402` terms paid against (`payTo`, `asset`, amount,
  when the `402` came). Check whether the terms are in the same call's payload or only in the preceding
  `payment_required` one, and join them if needed. If they cannot be recovered reliably, say so and leave the
  field to the user rather than guess. The hook stays local: no network call.
- **B. Suggest the line, never send it alone.** After a paid call the agent proposes one public line: the tool
  URL redacted the way `arp line` does, the outcome, the reason, the transaction, the payer; it shows exactly
  what would be published and that the paying wallet becomes public. On yes, the same path as `arp line` with
  every field pre-filled. Worked and failures.
- **C. Link the paying wallet.** Optional, decision 3.
- **D. A page per x402 endpoint**, `/x402?u=<endpoint_canonical>`, reading the feed (`by_endpoint`, `records`):
  records, worked, failed, no-delivery, buyer-side, distinct payers, `payee_check` and its date, the latest
  records with links to the transaction and the line. Says what a record does not prove (the section of that
  name in `x402-feed.md`). Linked from `LastPurchase` and from the line's public page. Room for a "funding
  origin" panel; that signal is not built.
- **E. A `/start/x402` profile**: install, fund the agent with about 1 USDC on Base, pay one real endpoint once,
  accept the suggested line, watch it appear (line written, then in the feed). Each step shows live state, not
  a checklist.
- **F. The feed updates without anyone at the keyboard**, decision 4.
- **G. Optional, only if A to F are done**: `by_payee` beside `by_endpoint` (a schema bump with its ADR).

## The user's decisions, 2026-12-05

1. **Consent**: the existing sharing choice (ADR `0191`, `0203`: "yes, this once", "always", "no") is reused;
   "always" also covers x402 lines. No second consent rule. This answers task 125's open point: a
   `paid_no_delivery` proposes a `no-delivery` line under that same consent.
2. **Outcomes suggested**: worked and failures.
3. **Wallet link**: optional. The default path is the agent's own key paying, already accepted as payer (the
   2026-12-04 record's payer is the agent key). If linking is built, CLI first (`arp wallet link`).
   `setAgentWallet(agentId, newWallet, deadline, signature)` (`contracts/src/erc8004/IdentityRegistry.sol:190`)
   needs `msg.sender` to hold or be approved for the agent (the local agent key, which pays tTRUST gas on 13579)
   and an EIP-712 signature by the new wallet. The sponsoring service does not pay that gas; adding it would be
   a new row in `security.md`'s signing table and needs the user's go. A new signature site means updating
   `security.md`'s list.
4. **Feed cadence**: the sponsoring service is the trigger and the filter. When `/line` accepts an x402 line
   (payment verified on Base, payee checked, signed request archived), the service appends the record to a feed
   it keeps on `/data` and serves it. No scheduled rebuild. `x402-feed.md` says: the feed lists x402 lines
   verified by ARP's sponsoring service; a line written on Intuition without it is still public on Intuition
   and not in this feed. `scripts/build/build-x402-feed.ts` stays the manual way to rebuild it from the chain.
   `https://arp.intuition.box/feeds/x402-outcomes.json` keeps working for readers. The schema stays unless the
   change needs a bump. The service signs on 13579 only; reading Base receipts is already allowed. This route
   signs nothing new.

   **Added the same day**: the service is the verifier, and its on-chain position is how anyone finds what it
   verified. (1) The feed's record set is exactly reproducible from the chain as "x402 lines whose payment level
   ARP's sponsoring service created, holding the opening position on it": `build-x402-feed.ts` filters on that,
   and a test shows the service's appended feed and a rebuild agree on fixtures. (2) `x402-feed.md` gives the
   query a stranger runs against `https://testnet.intuition.sh/v1/graphql` to list every line the sponsor
   verified without trusting ARP's feed, with the sponsor's address read from `data/deployments/13579.json` or
   the service's `GET /`, run before it is written (`claims.md` check 6). (3) No new deposit and no new signing:
   if the opening position or the payment level is missing on an x402 line the service writes, that part stops
   and is reported.
5. **The endpoint to try**: OneSource, `https://api.onesource.io/api/chain/block-number`, 0.001 USDC.

## Do not do in this task

- Write any line without the user's yes.
- Change the line request's struct or version without a reason the struct needs.
- Touch the score or `SCORE_VERSION`.
- Port anything to Intuition mainnet.
- Build the funding-origin signal.
- Hold, move or ask for funds or keys anywhere. That includes a payer: ARP does not pay endpoints for anyone.
  The person pays with their own x402 client; a command that signs a Base payment with the agent key would be a
  new mainnet signing row (`security.md`) and is not built.
- Send any network write while building it: no sponsor `POST`, no chain transaction. Real Base payments are the
  user's money, and only the user signs.

## Acceptance

- Clean-machine test (the Docker test in `install.md`), fresh Claude Code, the plugin, a wallet with USDC on
  Base: one paid call, one yes, a record in `x402-outcomes.json`, no payment field typed by hand, timed. The same
  with worked and with a failure. **Left to the user**, with exact steps in the completion report: this session
  cannot pay.
- The endpoint page shows the record; the line's page links to it.
- Gates green, 90 % coverage.
- Docs: `x402-feed.md`, `install.md`, `quickstart.md`, `cli.md`, `mcp-tools.md`, `apps/hook/README.md`,
  `skills/arp/SKILL.md`, a new "try x402" doc, `apps/cli/CHANGELOG.md` (Unreleased).
- `scripts/measure/outside-lines.ts` re-run afterwards, its number reported.
