# 0249 — A script measures; what the product reads or reuses is a module

**Status:** Accepted
**Date:** 2026-12-30
**Triggered by:** `docs/tasks/221-scripts-audit.md`; the user's request of 2026-12-30, before the x402 observed work

## Context

`scripts/` holds 178 `.ts` and `.mjs` files outside `scripts/test/`, and 10 others (`scripts/measure/scripts-audit.ts`,
`data/measurements/scripts-audit-2026-12-30T1457.json`). It is outside every coverage gate (`code.md`). Nothing of
`apps/` or `packages/` imports it. But three kinds of file there do more than measure:
- 21 write a committed file the product reads, or the site serves. These include the x402, skill lines, usage and
  agent sieve feeds, the catalogue files the MCP server, the hook and the web app load, and `og.png`.
- 13 are imported by other scripts, and 2 only by tests.
- One runs as a service: `demo/x402-fake-seller.ts`, the hosted demo seller, through `demo/x402-seller.Dockerfile`.

So logic that reaches users runs by hand and untested. Some of it also re-implements what `packages/protocol`
already does: `scripts/measure/x402-observed.ts` has its own Base log reader beside `readX402ChainObserved`.

The user asked for functions, helpers, services and libs instead, and for the work to go group by group. They kept
`code.md`'s rule on OOP as written: a class for a thing with state, a function otherwise.

## Decision

A file under `scripts/` is one of two things:
- **A measurement or a demo.** It is run to re-derive a figure, and stays a script (ADR `0064`).
- **A thin wrapper.** It reads its arguments and its environment, calls a module of `packages/`, and writes the
  result.

Logic that a served file depends on, or that two scripts share, moves to `packages/protocol`. It goes under
`src/arp/` when it names a chain, and is tested under the package's 90% gate. The move goes group by group, in the
order of `docs/tasks/221`, x402 first. Each move changes no output byte, and checks that by rebuilding the file it
serves.

## Alternatives considered

- **Move everything at once.** 178 code files, most of them measurements with no second caller. A move of that size could
  not be checked byte for byte, and the user chose group by group.
- **Classes for every service, as the default.** `code.md` says a stateless class is a function in a hat. The user
  kept that rule.
- **Leave `scripts/` as it is, and test it in place.** It would cover the logic, but the sponsor still could not call
  a feed builder that lives in a script. That call is what the observed work needs.

## Consequences

**Positive:**
- A served file's logic is tested, and the sponsor can call it as well as the script.
- A measurement that re-implements a package function is pointed at it, so one reader answers both.

**Negative:**
- Five tasks before the move is complete. Until a group is done, its scripts are as they were.

**Neutral (worth knowing):**
- `helpers/shapes.ts` stays in `scripts/`: types 17 scripts import and no product file needs.
- `deploy/deploy.sh` stays: a deployment is a script run once per contract, and the record it writes is its output.
- The audit cannot see a path held in a variable built elsewhere, or a duplicate under another name. Each group reads its own files
  by hand.

## References

- Related rule: `.claude/rules/code.md` (OOP, coverage), `.claude/rules/portability.md` (`src/arp/` names chains)
- Related ADR: `0064` (one file per measurement run), `0041` (the protocol layer)
- Measurement: `data/measurements/scripts-audit-2026-12-30T1457.json` (and `…T1453.json`, the first run, before the
  audit saw templated and joined paths)
