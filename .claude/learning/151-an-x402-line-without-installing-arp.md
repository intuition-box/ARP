# 151 — An x402 line without installing ARP

**Task:** `docs/tasks/163-an-x402-line-without-installing-arp.md`
**Completed:** 2026-12-06
**Commit:** `c671b196` on `task/163-x402-line-without-install` (on `17b33a3f`, `7155c5d5`, `7da3a85d`, from `origin/dev` `29a3eee1`)
**Verifier verdict:** PASS (second round; the first failed on one uncommitted measurement)

## What shipped

- `packages/protocol/src/sponsor/line.ts` — `isBuyerLineRequest`: a v6 request with `agentRegistry` and `agentId` both `""`, valid only with a payment; a half reference is malformed.
- `packages/protocol/src/sponsor/limits.ts` — ledger kind `buyer-agent`, `checkBuyerAgentLimits`; new agents counted by address with mint gas.
- `packages/protocol/src/x402-feed.ts` — `backed_by: "position" | "signature"`; the rebuild keeps a line that only ARP stands behind only when the kept request is a buyer's, signed by the payer, and the payer holds the line's agent. Schema stays 7.
- `apps/sponsor/src/buyer-registrar.ts` — `register()` and `transferFrom` on ARP's registry at the deployment record's address; wired in `main.ts`, off with `SPONSOR_BUYERS=off`.
- `apps/sponsor/src/routes/buyer-agent.ts`, `routes/line.ts` — one agent per address, retry of a failed transfer, `buyerPrecheck` before any mint, positions in the service's name.
- Docs: `skills/arp/SKILL.md`, `apps/web/public/docs/x402-feed.md`, `docs/34`, `apps/sponsor/README.md`, `CLAUDE.md` map, `security.md` (signing list and table row), amendment headers on ADRs `0094` and `0159`, regenerated `packaging/`.
- `data/measurements/outside-lines-2026-12-05T1412.json` — the measurement the ADR cites (`outside: []`, `ours: 17`, 13579, since 2026-11-11).

## Surprises

- The measurement behind the task's whole motivation was cited in an append-only ADR while it was untracked in the main checkout only. The first verification failed on that alone. The figures were correct; the file was missing from the branch.
- The registrar is the service's first call outside the MultiVault, and it bypasses `assertMultiVault`. Its target is fixed from the deployment record, never from a request, and the ADR says so.
- Only the x402 feed attributes a buyer's line to the buyer. The pulse, the agent page and `getWalletLineAgents` show the sponsor's address (found by `intuition-integrator`, left for a decision).

## Decisions made

- **Design B1, one signature, the agent minted by ARP** — the user, 2026-12-06, « b1 ». ADR: `.claude/choices/0214-an-x402-buyer-writes-its-line-with-one-signature.md`.
- **Schema stays `arp.x402-outcomes/7`** — the hook in CLI 0.0.11 reads 5–7 only; `backed_by` is an added field.

## Rules touched

- `.claude/rules/security.md` — amended: signing list and one table row (ADR `0214`).
- `.claude/rules/claims.md` — sufficient; the failure was citing a file that was not committed, which "commit the script, not the number" and ADR `0064` already cover.

## Suggestions for future tasks

- Before citing a `data/measurements/` file in an ADR, run `git ls-files <path>` on the branch; an untracked copy in another checkout is not a citation.
- Before `main` publishes `skills/arp/SKILL.md`, set `SPONSOR_REGISTRIES` (with ARP's registry) and `INTUITION_PIN_API_KEY` on the hosted sponsor, or the buyer instructions answer 503.
- `SPONSOR_NEW_AGENTS_PER_DAY` is off by default. Buyer agents are now bounded only by one per address and the payment; consider setting it on the host.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The agent column at the observed tier: x402 lines cite a payment checked on its own chain. It moves ARP up because it removes the onboarding cost that kept outside wallets from writing such lines. On testnet 13579, from 2026-11-11 to 2026-12-05, 0 outside lines were written (`data/measurements/outside-lines-2026-12-05T1412.json`).
