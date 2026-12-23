# 173 — Two known defects closed: one stale, one `as any`

**Task:** `docs/tasks/184-two-stale-defects.md`
**Completed:** 2026-12-23
**Commit:** 231b216b, 0ba448ba on `task/184-two-stale-defects`
**Verifier verdict:** PASS (second pass; the first failed on a detached JSDoc)

## What shipped

- `packages/protocol/src/sources/erc8004-registry/index.ts` — `(globalThis as any).Buffer` and its eslint-disable replaced by a cast from `unknown` to a one-member `NodeBufferGlobal` type, with a one-line reason; the `binary as string` cast dropped. Runtime JS unchanged.
- `.claude/STATE.md` — the `as any` known-defect row closed; the `ensureAtomForURI` row closed as stale (deleted in `42892e8d`, 2026-11-02; the 18 testnet atoms stay).

## Surprises

- The first commit put the new type between `decodeBase64`'s JSDoc and the function, so the doc attached to the type. Fixed in `0ba448ba` by moving the type below the function. A declaration inserted above a function lands under its doc block; check that the doc still sits on the function.
- No test reaches the `Buffer` branch: Node and vitest both have `atob`. Pre-existing, unchanged by this task.

## Decisions made

- **Narrow type over `@types/node`** — the package compiles against the DOM lib; a one-member type for the single call avoids pulling Node's globals into a browser-shared package. No ADR.

## Rules touched

- `.claude/rules/code.md` — sufficient. `git grep -n 'as any' packages/protocol/src` now matches only `discover.ts:120`, a comment's words.
- `.claude/rules/claims.md` — sufficient. The stale-defect claim ships with `git log -S ensureAtomForURI --oneline -- '*.ts' '*.tsx'`; `git grep ensureAtomForURI` hits only docs, ADRs and learning.

## Suggestions for future tasks

- Before closing a known-defect row, run the `git log -S` on the symbol: a row can outlive its code by weeks.
- When adding a type next to a documented function, put it above the doc block or below the function.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Agent column, declared tier: `erc8004-registry` reads an agent's ERC-8004 registration file, and the change only types its base64 decode, so nothing new is read or written and ARP moves up no tier.
