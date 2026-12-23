# 193 — Domains on mainnet 1155, on demand

**Task:** `docs/tasks/204-domains-on-demand.md`
**Completed:** 2026-12-23
**Commit:** 22856d96, 03761592, 3ee82114 (on origin/dev 93dab2f2)
**Verifier verdict:** PASS

## What shipped

- `packages/protocol/src/declare/domain-path.ts` — `planDomainPath`: the path of a domain copied from a reference tree up to the first node the local tree reaches. The predicate's atom, the ancestors' atoms and the edges are created top down; existing edges are returned for backing. 4 tests.
- `apps/sponsor` — `domainReferenceGraph` (13579's on 1155, null on testnet), `lines.domainTrees`, and `categoryTree().tree`. In `/line`: the domain is normalised, then its path is planned, and the path calls go after the line's own calls. An unbacked existing edge gets one `depositAmount`. The value is counted in the ledger, and the tree is invalidated after a write. 4 route tests on 1155.
- `apps/mcp` — `writeAccountLine` sends the domain and retries without it on 422 `unknown_domain`, saying `domainDropped`. `arp_file_category`'s refusal is reworded.
- ADR `0240`. ADR `0232` item 6 is struck. The 1155 row of `security.md`, `docs/27` row 2, the mcp README, the CHANGELOG, the feed script header and `skill-lines-feed.md` are updated, and packaging is regenerated.

## Surprises

- The local tree on 1155 reaches what the service writes only because the 1155 sponsor (`0x7793…`, the testnet key) is in `ARP_DOMAIN_ATTESTORS`. With a separate mainnet key, every line would re-plan the path, and searches would not place the domain.

## Decisions made

- **Path after the line's calls** — the line's plan creates the domain's own atom, and the x402 feed's call indices stay the line's. ADR: `.claude/choices/0240-domains-on-mainnet-on-demand.md`.
- **Backing only the service's own position, at `depositAmount`** — on 1155 no other attestor holds any position, and the ledger already counts that amount. This deliberately differs from `planCategory`'s `backing`. ADR `0240` item 3.

## Rules touched

- `.claude/rules/security.md` — the 1155 row was widened, which ADR `0240` records. Sufficient.
- `.claude/rules/claims.md` — the tree counts in ADR `0240` (244 nodes; depths 14/76/153) cite `readDomainTree` but no committed script. The cost figures re-derive: 0.66 = 0.11 for the predicate + 2 × 0.11 for atoms + 3 × 0.11 for edges.

## Suggestions for future tasks

- If the 1155 sponsor ever gets its own key, add it to `ARP_DOMAIN_ATTESTORS` in the same change, or 1155's tree never reaches what it wrote.
- Two concurrent first lines naming the same new branch both plan to create the same edge, and the second send reverts. This is latent while sends are off. Look at it before the first send.
- On 1155, `--parent`/`--why` are not forwarded by `writeAccountLine`. This predates the task. A new category on 1155 stays refused (ADR `0240` item 6).

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

The skill column at the declared tier: a declared line on 1155 can now name its domain, so a search can place it. It moves ARP up no tier today, because nothing has been sent on 1155 and its sends are off.
