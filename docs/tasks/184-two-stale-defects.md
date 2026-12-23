# Task 184 — two known defects closed: one stale, one `as any`

**Status:** in progress on `task/184-two-stale-defects`. Maxime's « oui merge sur main et continue » after task 183;
two rows of `.claude/STATE.md`'s known defects.
**Evidence ladder:** agent column, declared tier. `erc8004-registry` reads an agent's ERC-8004 registration file, the
declared tier's source for an agent; its base64 decode is now typed without `any`, and a defect row about a write path
that no longer exists is closed. It moves ARP up no tier: nothing new is read or written.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` lint and test; `apps/web` `tsc -b` (it
imports the package); `apps/cli packages --check` (it bundles the package).
**Required skills:** `arp-contributing`.

## What changed

- `packages/protocol/src/sources/erc8004-registry/index.ts`: `(globalThis as any).Buffer` and its eslint-disable
  replaced by `(globalThis as unknown as NodeBufferGlobal).Buffer`, a one-member type for the call made; the
  `binary as string` cast the `any` required is gone. `git grep -n "as any" packages/protocol/src` now matches only a
  comment's words (`discover.ts:120`).
- `.claude/STATE.md`: the `as any` row closed; the `ensureAtomForURI` row closed as stale — the function was deleted in
  `42892e8d` (2026-11-02; `git log -S ensureAtomForURI -- '*.ts' '*.tsx'`). The 18 atoms it minted stay on testnet.

## Not done, on purpose

No other known defect is touched. The historical docs that name `ensureAtomForURI` stay as record.
