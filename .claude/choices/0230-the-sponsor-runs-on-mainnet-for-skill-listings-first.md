# 0230 — The sponsoring service runs on mainnet, skill listings first, sends off until confirmed

**Status:** Accepted; item 2 amended 2026-12-23 by ADR `0232` (below)
**Date:** 2026-12-23
**Triggered by:** task 192. The user, 2026-12-23: « oui go pour la 192, caip10 et reçus gratuits », then « le coté a
mettre en avant cest surtout les skills aujourdhui » and « le x402 update viendras apres ».

## Context

ADR `0228` lets the sponsoring service pay for its users on mainnet 1155 within 5 TRUST a day, after the port and the
user's confirmation of the first send. The service could not run on 1155 at all: `assertSponsorChain` refused every
chain but 13579, and `main.ts` read the MultiVault, the index and the `in context of` atom from
`data/deployments/13579.json` at module load.

Every route the service has on testnet is not equally ready for mainnet. A skill listing (the tool's atom, its
repository, `source`) needs nothing that is not on 1155. A line needs an agent, and ARP owns no registry on mainnet
(ADR `0025`). A deposit needs a priced proof. A category needs the tree. An x402 line needs the x402 port.

## Decision

1. **One service, the chain named by `SPONSOR_CHAIN_ID`**, 13579 by default (`apps/sponsor/src/chain-config.ts`). Each
   chain reads its own record in `data/deployments/<chainId>.json`: the MultiVault, the index, the RPC, and the
   `in context of` atom, which is a different term id on each chain (`arp.lines.inContextOf` on 1155, checked with
   `isTermCreated`). The RPC must answer that chain id, or the service does not start.
2. ~~**On 1155, skill listings only.** `POST /list-tool` is the one spending route open; every other `POST` answers 403
   with `rule: "chain"`. Skills come first; lines, deposits, categories and x402 follow, each with its own task.~~
   **Amended by ADR `0232`, task 194:** `POST /line` is open on 1155 as well, for a line about the signer's `caip10:`
   account with no agent and no payment. Deposits, categories, agent lines and x402 still answer 403.
3. **Sends are off on 1155 until `SPONSOR_MAINNET_SENDS=on`.** Unset or `off`, `/list-tool` (and since ADR `0232` `/line`) answers 503 with
   `rule: "mainnet-off"`. The user sets it after confirming the first send in session (ADR `0228` item 6).
4. **The budget's default is the chain's**: 10 tTRUST on 13579 (ADR `0229`), 5 TRUST on 1155 (ADR `0228`).
   `SPONSOR_DAILY_BUDGET_WEI` overrides it on 13579. On 1155 it may lower the cap, never raise it: above 5 TRUST the
   service refuses to start (`dailyBudgetFor`), because ADR `0228` moves its cap only by an amendment, never by an
   environment variable.
5. **The pings of ADR `0228` item 5 are a `POST` to `SPONSOR_ALERT_URL`**, once per UTC day per event: `cap-reached`
   and `balance-low`. The body names the event, the chain, the wallet, its balance and the time, and nothing about a
   user. No URL, no ping; a failed ping is logged and never fails a request. On both chains.
6. **The user's refusal names the reset**: the daily-budget reason ends "it resets at 00:00 UTC".
7. **Recorded for the tasks that follow, not built here.**
   - **On 1155 a line is about the writer's `caip10:` account**, as a buyer's x402 line already is on testnet
     (ADR `0215`): no ERC-8004 registry to mint in, nothing minted.
   - **On 1155 a content receipt is accepted as a line's evidence without a price**, as on testnet (ADR `0109`), for a
     period the task that opens lines sets.

## Alternatives considered

- **Two services, one per chain, from two codebases.** Rejected: the routes are the same, and a fork drifts.
- **Open every route on 1155 at once.** Rejected: the user put skills first, and each other route needs a port of its
  own (an agent without a registry, a priced proof, the x402 terms).
- **Sends on by default on 1155.** Rejected: ADR `0228` item 6 waits for the user's confirmation in session; a
  deploy must not be that confirmation.

## Consequences

- A mainnet service can be deployed and read (`GET /`, `/stats`, the feeds) before it may spend anything.
- The hosted testnet service is unchanged: its env names no chain, so it stays on 13579 with every route.
- On 1155 the x402 reads (funding, offers, observed) still run at start, on Base, read only. They feed nothing that is
  open there yet.
- The key is the testnet one for now (ADR `0228` item 1, as amended), so one mainnet deployment holds a key that can
  also spend testnet's balance, and the other way round.
