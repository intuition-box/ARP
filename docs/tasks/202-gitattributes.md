# Task 202 — GitHub's language bar shows the code, not the bundles

**Status:** done 2026-12-23, `f0e84231`, verified, post-mortem `.claude/learning/191-gitattributes.md`. Maxime, 2026-12-23: « oui fais le .gitattributes », after asking why the repository shows so
many languages.
**Evidence ladder:** no column, no tier. It changes how GitHub draws the repository page and nothing ARP states; it
moves ARP up nothing, and that is the honest answer for a presentation change.
**Rules:** `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`.

## Deliverables

1. `.gitattributes` at the root: `packaging/**` and `.claude-plugin/**` marked `linguist-generated`.

## Do not do in this task

- Delete or move any script, or hide real code (`scripts/`, `contracts/`, the Python and Shell files) from the bar.
- Touch `packaging/`'s contents, `apps/cli`, the version or `server.json`.

## Measured

`gh api repos/intuition-box/ARP/languages`, 2026-12-23, before the change, bytes: TypeScript 8,702,701, JavaScript
4,635,981, Solidity 70,375, CSS 68,256, Shell 27,307, Python 15,799, HTML 12,750, Dockerfile 10,382.
Measured on `main`, the branch the bar is drawn from, the three bundles in `packaging/claude/arp/bin/` hold 4,627,329 of
those JavaScript bytes, and five hand-written `.js`/`.mjs` files outside `packaging/` the other 8,652, which stay in the
bar:

```
git ls-tree -r --name-only origin/main | grep -E '^packaging/.*\.js$' | while read f; do git cat-file -s origin/main:$f; done | paste -sd+ | bc
git ls-tree -r --name-only origin/main | grep -E '\.(js|mjs)$' | grep -v '^packaging/' | while read f; do git cat-file -s origin/main:$f; done | paste -sd+ | bc
```

`docs/` is already left out as documentation by linguist, which is why `docs/design`'s HTML does not show.

## Check

```
git check-attr linguist-generated -- packaging/claude/arp/bin/arp.js .claude-plugin/marketplace.json apps/web/eslint.config.js
```

The first two print `set`, the third `unspecified`. The bar itself changes only once the file reaches `main`, the
branch GitHub draws it from; check `gh api repos/intuition-box/ARP/languages` then.
