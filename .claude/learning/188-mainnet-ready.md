# 188 — Mainnet 1155 ready as the clients' default, the default unchanged

**Task:** `docs/tasks/199-mainnet-ready.md`
**Completed:** 2026-12-23
**Commit:** `1193876b`, `ee05cedd` (punch-list fixes) on `task/199-mainnet-ready`
**Verifier verdict:** PASS (second pass; the first failed on two small items)

## What shipped

- `apps/hook/src/line-chain.ts`: `DEFAULT_TARGET` (`'testnet'`), `targetFrom`, `lineChainFor`. It is pure, with JSON imports only, so the published hook can import it.
- `apps/hook/src/{failure-answer,pre-install,share-ask}.ts` and `apps/cli/src/check.ts` read `ARP_TARGET`'s chain: its index, its `in context of` atom, its payers, and the chain's name in the sentence. A bad name returns null.
- `apps/cli/src/install/targets.ts` `SERVER_ENV`, and `cli.ts` for `arp line` and `arp share send`, use `DEFAULT_TARGET`. `share.ts` `describe` names the chain.
- `apps/mcp/src/config.ts` `RECORD_SPONSOR_URL`, read by `line.ts` `writeLineHere` and by `desktop/handlers.ts` `mainnetSponsor` after `ARP_SPONSOR`.
- `data/deployments/1155.json`: `arp.sponsorUrl: null` and its note.
- ADR `0236`, `docs/27` §3 row 3, and the `apps/cli/CHANGELOG.md` Unreleased entry.

## Surprises

- The two records name the `in context of` atom in different fields: 13579 has `endpointBinding.inContextOf`, 1155 has `lines.inContextOf` and no deployer. The hook could not be pointed at 1155 by swapping a file. `line-chain.ts` reads `lines` first; `mcp/config.ts` reads `endpointBinding` first. Both give the same result while each record holds only one of the fields. This is latent.

## Decisions made

- **One constant decides the default; the default stays testnet until a 1155 sponsor is hosted.** A release carries whatever is on `dev`, so this was the user's decision on 2026-12-23: « Préparer, défaut inchangé ». ADR: `.claude/choices/0236-one-word-decides-the-default-chain.md`.
- **ARP's test identities are left out on testnet only.** They are testnet identities, so on 1155 they are counted.

## Rules touched

- `.claude/rules/code.md`: sufficient. The first verification caught a JSDoc separated from its constant when a new constant was inserted between them, and a new branch (the mainnet pre-install read) with no test.
- `.claude/rules/portability.md`: sufficient.

## Suggestions for future tasks

- When inserting a constant next to a documented one, check that each doc block still sits directly on its own constant.
- A branch keyed on the chain gets one test per chain, including a bad `ARP_TARGET`.
- At the launch, switching the default means changing `DEFAULT_TARGET` and setting 1155's `sponsorUrl`. Grep for "testnet by default" in the CLI help and docs at the same time.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. The reads beside a line now follow the chain the line is written on. Nothing is sent and the default does not change, so it moves ARP up no tier today.
