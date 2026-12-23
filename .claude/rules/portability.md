# Portability

Load when writing anything that touches a chain. The goal is mainnet; testnet is a rehearsal.

## The one rule

**New protocol logic goes in `packages/protocol/`, not in `apps/web/`.**

Measured 2026-10-19; the `apps/web` rows updated 2026-12-23 (ADR `0235`):

| where                                | what it binds                                                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `packages/protocol/src` (not `arp/`) | **zero** chain bindings. Config takes `graphqlUrl` and `rpcUrls` keyed by `chainId`; a plan carries its `chainId`.     |
| `packages/protocol/src/arp`          | **names both chains, on purpose** — `defineChain` for 13579 and 1155, plus `TESTNET_DEPLOYMENT` as a visible fallback  |
| `apps/web/src/lib/deployments.ts`         | both records since ADR `0235`: `deploymentFor(chainId)`, carried on `ChainChoice.deployment` |
| `apps/web/src`                            | a testnet binding only in the files `check-chain-binding.ts` lists, each with its reason (ADR `0235`) |

The package's chain references are confined to `src/arp/`, the namespace for ARP's own contracts,
and that is the reason the namespace exists (ADR `0041`). **The rest of the package has none** — that
is the invariant worth protecting, and `src/arp/` is the one place to look when it seems broken.

## The boundary is whose contract it is

A grep for a module name cannot tell you which chain a button is about to spend on: the answer is
per quote, not per import (ADR `0061`, which holds the earlier module-vs-module line). The line is
**whose contract it is**:

| addressed to                                 | chain                          | how                                                                 |
| -------------------------------------------- | ------------------------------ | ------------------------------------------------------------------- |
| Intuition's **MultiVault**                   | either, the reader's choice    | `lib/chain-choice.ts`, and the chain rides on the quote or the plan |
| **ARP's own** contracts (`IdentityRegistry`) | testnet 13579, by construction | `lib/deployments.ts` at module load — they exist on one chain only  |

So "real value is at stake" is answered by `isMainnet` on the chain a quote was priced against, which
the quote carries and the confirmation step prints. If you are adding a write, carry the chain on the
thing you priced; do not re-read a toggle at signing time.

Anything built in `apps/web/` against ARP's own contracts inherits the testnet world and has to be
ported later, site by site. The protocol package does not. So the loop — prepare a call, resolve an
identity, read a tool's standing — belongs there, and does not move into `apps/web/` (ADR `0041`).

## What portable actually requires

Four things, each of which has already been got wrong once in this project:

1. **No chain constant at module scope.** Take it as config, default it, never import it.
2. **Never shortcut a path because two chains happen to coincide.** On testnet ARP's registry and the
   staking are both on 13579; on mainnet the identity is on Base 8453 and the staking on 1155. A
   resolution path that skips the join on testnet will not fail until migration.
   `docs/15_ROADMAP.md` gap 1.
3. **Never tune a number on testnet values; read it from the chain.** The costs are
   governance-configurable and have moved once already. Measured 2026-10-19, 100× apart: `getTripleCost()`
   0.001000000002 TRUST on 13579 against 0.100000000002 on 1155, `getAtomCost()` 0.001000000001 against
   0.100000000001, `minDeposit` 0.001 against 0.01. **Since block 9,974,186 (2026-12-15 23:42 UTC) testnet
   charges mainnet's figures**: 0.100000000002, 0.100000000001 and 0.01 on both (ADR `0229`,
   `scripts/measure/preview-before-create.ts`). A figure that looked harmless on testnet before that date was a
   hundredth of mainnet's, and the next change can go either way. A term cost is a **fee** — it does not come
   back, unlike a deposit.

   `TrustStakeCapEnforcer` decodes `value` out of the execution and nothing else
   (`contracts/src/enforcers/TrustStakeCapEnforcer.sol`; its NatSpec says "Only `value` is
   consumed"), so it is a native-spend cap and a fee counts against it like a deposit (ADR `0040`).
   **The cap bounds the amount, not the kind** — an agent can exhaust an operator's whole cap on
   fees and hold no position. And **direct mode has no enforcer at all**, so nothing is bounded
   there; `DeclarePlan.totalValue` before signing is the only guard.

4. **Never rely on controlling the registry.** On testnet ARP owns the ERC-8004 registry and can mint
   and set URIs at will. On mainnet it owns nothing. Any step that works because ARP can write to the
   registry is not a step, it is a rehearsal prop.

## Read it from the chain, not from a copy

`data/deployments/<chainId>.json` records addresses. It does **not** record governance-configurable
values: `minDeposit`, `getTripleCost()`, `getAtomCost()` and `defaultCurveId` are read from the
contract at call time. `data/deployments/1155.json` says this in its own note about `defaultCurveId` —
"read it, do not trust this copy" — and the same applies to every cost.

## The exception

The trust panel's staking path stays in `apps/web/`. It is UI, it is human-signed, and ADR `0017`'s
safeguards are UI behaviour. Do not move it into the connector: the connector holds no key and
sends nothing (it signs only through a signer the caller injects), and that invariant is worth more
than the symmetry.

The exception is about **where the code lives**, not which chain it targets: the path serves either
chain (ADR `0061`).
