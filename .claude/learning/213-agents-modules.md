# 213 — The agents group: the registration document, the registry's population and the sieve's reading, as modules

**Task:** `docs/tasks/224-agents-modules.md`
**Completed:** 2026-12-30
**Commit:** uncommitted (branch `task/224-agents-modules`)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/registration-document.ts` — `tokenUri`, `ownerOf`, `decodeDataUri`, `fetchDocument`, `DOCUMENT_IPFS_GATEWAYS`; a Buffer-equivalent base64 decoder, no `Buffer`.
- `packages/protocol/src/erc8004-population.ts` — `highestTokenId(exists)` over an injected `TokenExists`, `ownerOfExists(rpcUrl, registry)`; no address or RPC named.
- `packages/protocol/src/agent-sieve-reading.ts` — `SieveRow`, `latestSieveRows`, `agentSieveCatalogue` with chain id and name passed in.
- Wrappers: `scripts/helpers/registration-document.ts` (re-export), `scripts/helpers/erc8004-population.ts` (old signature, canonical registry and default RPC kept), `scripts/build/build-agent-sieve.ts`, `scripts/measure/agent-sieve.ts`.
- Tests in the package: `registration-document.test.ts` (moved from `scripts/test/`, extended), `erc8004-population.test.ts`, `agent-sieve-reading.test.ts`. None of the three modules is exported from the index.

## Surprises

- `atob` is not a drop-in for `Buffer.from(_, 'base64')`: four inputs differ (base64url, leading BOM, text after `=`, characters outside the alphabet). Latent: 0 of 152 recorded base64 `data:` URIs. `intuition-integrator` caught it; the fix is a small decoder tested against `Buffer` per case.
- The directory `_note` had "testnet" baked in; a moved function that formats output needs every literal in it reviewed, not only its constants.

## Decisions made

- **Own base64 decoder over `atob`** — reads as `Buffer` does so no recorded walk could read differently. No ADR; follows ADR `0249`'s "no output byte changed".
- **Not exported from the index** — as task 223: no product caller, and an export enters the CLI bundle.

## Rules touched

- `.claude/rules/code.md` — sufficient. Package gate (90 % total) holds: the three files 99 % lines, 91 % branches.
- `.claude/rules/claims.md` — sufficient; "byte-identical" was re-run by the verifier (no git diff on `data/` or `apps/web/public`).
- `.claude/rules/portability.md` — sufficient; the chain id and name now come from the caller.

## Suggestions for future tasks

- When replacing a Node API with a browser one in a move, diff their outputs over the recorded inputs before the review, not after.
- Nit left: a doubled blank line where `SieveRow` was removed in `scripts/measure/agent-sieve.ts` (lines 83–84); `scripts/` has no linter.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Agent column, observed tier (the directory is read from a walk of registries and documents no agent wrote by hand); it does not move ARP up, it puts those reads under the package's tests and its 90 % gate with the output unchanged.
