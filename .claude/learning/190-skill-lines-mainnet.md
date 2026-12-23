# 190 — The skill lines feed on mainnet 1155

**Task:** `docs/tasks/201-skill-lines-mainnet.md`
**Completed:** 2026-12-23
**Commit:** 679a965b, c704312b, 4d3fe73d (branch `task/201-skill-lines-mainnet`)
**Verifier verdict:** PASS

## What shipped

- `scripts/build/build-skill-lines-feed.ts` — `--mainnet` reads `data/deployments/1155.json` (graph, MultiVault, `arp.lines.inContextOf`, sponsor as sole payer) and writes `apps/web/public/feeds/skill-lines-1155.json` by default; both chains pass `accountOf`; the edge scan takes the skill from a versioned object `(skill, version, digest)`.
- `packages/protocol/src/skill-lines-feed.ts` — `accountOf` input, `account` field (schema stays `/1`), set only when the account's address is the row's writer; no skip for such a row.
- `packages/protocol/test/skill-lines-feed.test.ts` — account line with and without the rule; a stranger's row on an account atom gets no `account`.
- `apps/web/public/docs/skill-lines-feed.md`, `docs/34` feed table — the 1155 file, `account`, the versioned object.
- `.claude/choices/0238-the-skill-lines-feed-reads-1155-and-names-accounts.md`.

## Surprises

- The first draft set `account` on any row whose subject was a `caip10:` atom, so a stranger writing on someone's account atom would have been labelled as that account. The intuition-integrator caught it; the guard now matches the pulse's (`pulse-usage.ts:338`).
- A versioned line's object comes back from the index as `object: null`, so a skill whose every line is versioned was invisible to the edge scan. Latent: 0 versioned `uses` edges on either chain on 2026-12-23.

## Decisions made

- **`account` added to `/1`, not `/2`** — one new nullable field, nothing changed meaning. ADR `0238`.
- **No signed-request verification in the feed** — the feed stands on the pulse's label rule until `getPulseUsage` returns level ids. ADR `0238`, Alternatives.
- **1155 domains written `null`** — no ARP domain tree on 1155, and 1155 refuses a line with a domain (ADR `0232` item 6).

## Rules touched

- `.claude/rules/claims.md` — sufficient; every figure in the docs names its date and chain (1155: 0 skills on 2026-12-23).
- `.claude/rules/portability.md` — sufficient; the two records' shapes differ (`arp.lines` vs `arp.endpointBinding`), and the script maps each rather than copying an id across chains.
- `.claude/rules/code.md` — sufficient.

## Suggestions for future tasks

- The versioned-object branch of the edge scan lives in a script and has no test; if a third feed needs the same scan, move it into `packages/protocol` and test it there.
- When a feed adopts a pulse rule, copy the pulse's guard (whose row it is), not just its label parser.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: 1155's lines become readable by a registry beside its own listing, but no line exists on 1155 yet, so it moves ARP up no tier today.
