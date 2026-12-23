# 194 — Mainnet 1155 the clients' default, for 0.0.17

**Task:** `docs/tasks/205-mainnet-default.md`
**Completed:** 2026-12-23
**Commit:** `5aae3f77` (on `2c3807ba`, branch `task/205-mainnet-default`)
**Verifier verdict:** PASS (second pass; the first failed on claims.md §5)

## What shipped

- `apps/hook/src/line-chain.ts`: `DEFAULT_TARGET = 'mainnet'`, which the installer's `SERVER_ENV`, the plugins, the `.mcpb`, `arp line`, `arp share send`, the hook and `arp check` all follow.
- `data/deployments/1155.json`: `arp.sponsorUrl = https://sponsor.arp.intuition.box`, the one hosted sponsor, which serves 1155 alone.
- Wording that names the default chain, in `apps/cli/{scripts,assets,src}`, `apps/mcp/src/tools.ts`, `apps/mcp/src/desktop/handlers.ts` (mainnet `supported_by`), `README.md`, `skills/arp/SKILL.md` and `docs/28` line 59.
- Tests in 10 files, plus `desktop-handlers-mainnet.test.ts` in the fix. Testnet behaviour is tested under an explicit `ARP_TARGET=testnet`.
- `apps/web/nginx.conf`: the 1155 feed is forwarded to `sponsor.arp.intuition.box`. Testnet's feed is served from its committed snapshot. Not run: no nginx here.
- `apps/web/DEPLOY.md`: the mainnet section covers moving the one sponsor to 1155. `CHANGELOG` has an Unreleased entry; `packaging/` is regenerated.
- `apps/web/public/feeds/x402-outcomes-1155.json`: `signed_requests_from` names the hosted sponsor. `scripts/build/build-x402-feed.ts` no longer falls back to `sponsor-mainnet`.

## Surprises

- Switching the default chain made false every sentence about **whose name a position is in**, not only the sentences naming the chain. On 1155 the positions are the service's (ADR `0232`); on 13579 they are the agent's. The first pass fixed this in `plugin-skill.md` only, and missed `skills/arp/SKILL.md:81`, `tools.ts` and `handlers.ts`.
- A planned host, `sponsor-mainnet.arp.intuition.box`, had leaked into a committed feed snapshot and a build-script fallback. ADR 0241 dropped that host; the grep found both copies.

## Decisions made

- **One sponsor, moved to 1155; no second instance.** ADR: `.claude/choices/0241-mainnet-is-the-clients-default.md` (amends `0236`, `0237`).

## Rules touched

- `.claude/rules/claims.md` §5: sufficient, and it is what caught the defect. When a default changes, grep the claims that **depend on** the old default, not only the claims that name it.

## Suggestions for future tasks

- When a chain default flips, grep "in your name", "in the agent's name", "deposits" and the old hostnames over `apps/*/src`, `skills`, `apps/web/public/feeds` and `scripts`.
- Before `main`: run this branch only after the hosted sponsor serves 1155 (ADR 0241 item 5). Its nginx would otherwise label testnet's feed as mainnet's.
- `apps/web/public/docs/x402-feed.md` still names `sponsor-mainnet`. It is deferred to the site-docs follow-up.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier: installed clients' lines now land on mainnet 1155, where the index and the site read. That moves ARP up once the sponsor serves 1155 and sends are on, because a stranger's declared line is then on the chain that counts.
