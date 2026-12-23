# 0241 — Mainnet 1155 is the clients' default, and the hosted sponsor serves 1155 alone

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** task 205. The user, 2026-12-23: « on oublie le sponsor testnet du coup je men fou du testnet », then,
told that the published 0.0.16 still writes on testnet and would be refused by a 1155 service: « oui, prépare la 0.0.17
en mainnet par défaut ».

## Context

ADR `0236` left the launch as two edits, `DEFAULT_TARGET = 'mainnet'` and `arp.sponsorUrl` set in
`data/deployments/1155.json`, and kept testnet as the default because no 1155 sponsor was hosted. One process serves one
chain (`SPONSOR_CHAIN_ID`, ADR `0230`). The user chose not to host a second instance: the hosted sponsor at
`https://sponsor.arp.intuition.box`, whose wallet already holds TRUST on 1155 (ADR `0228` as amended), moves to 1155 and
testnet loses its sponsor.

## Decision

1. **`DEFAULT_TARGET` is `'mainnet'`** (`apps/hook/src/line-chain.ts`). The installer's `SERVER_ENV`, the plugins, the
   `.mcpb`, `arp line`, `arp share send`, the hook and `arp check` follow it, as ADR `0236` item 2 arranged.
2. **1155's `arp.sponsorUrl` is `https://sponsor.arp.intuition.box`**, the same host the testnet service had. No second
   application, no second domain.
3. **The user-facing wording follows the default**: the `.mcpb`'s description and its sharing toggle, the plugin's
   commands and skill, `arp --help`, `arp_declare_used`'s description, `README.md` and `skills/arp/SKILL.md`. ADR `0236`
   item "neutral" kept them testnet while testnet was the default; it is not any more.
4. **Testnet stays reachable, unserved.** `ARP_TARGET=testnet` still reads 13579; a testnet write needs `ARP_SPONSOR`
   naming a 13579 service, since none is hosted. Nothing testnet-only is deleted.
5. **Order of the switch**, none of it done by this task: the hosted sponsor reconfigured for 1155 (its own `/data`
   volume, `SPONSOR_CHAIN_ID=1155`, sends off); the first 1155 send confirmed by the user in session and
   `SPONSOR_MAINNET_SENDS=on` (ADR `0228` item 6); then the release. **This branch reaches `main` only after the
   sponsor serves 1155**: its `nginx.conf` forwards `/feeds/x402-outcomes-1155.json` to `sponsor.arp.intuition.box`,
   which until then serves testnet's feed, and the site would print testnet records under mainnet's name.

## Alternatives considered

- **A second application at `sponsor-mainnet.arp.intuition.box`**, testnet kept (`apps/web/DEPLOY.md`, ADR `0237`). The
  plan until now; not chosen, the user does not want testnet served.
- **Keep the default testnet and switch the sponsor only.** Not chosen: every installed client would send testnet
  requests to a 1155 service and be refused.

## Consequences

**Positive:**

- One sponsor, one wallet, one chain: what a client writes is on the chain the site and the index now read first.

**Negative:**

- **The published 0.0.16 and earlier stop writing** once the hosted sponsor serves 1155: their requests name 13579 and
  are refused. Reads are unaffected.
- **An install made before 0.0.17 keeps `ARP_TARGET=testnet`** written in its runtime config by `arp init`; it moves
  when `arp init` runs again. The plugin and the `.mcpb` move with their update.
- On 1155 a line's domain is written on demand from testnet's tree (task 204, ADR `0240`), and `arp_file_category`
  is still refused; the hosted read-only MCP endpoint still reads testnet (`apps/mcp/src/hosted.ts`).

**Neutral (worth knowing):**

- `apps/web`'s `VITE_ARP_SPONSOR_URL` (13579) and `VITE_ARP_SPONSOR_URL_MAINNET` (1155) are build settings on Coolify:
  the second becomes `https://sponsor.arp.intuition.box`, the first is unset.

## References

- Related ADR: `0236` (amended: its item 5 is done here, its neutral item reversed), `0237` (amended: item 3, the 1155 feed is forwarded to `sponsor.arp.intuition.box`, and testnet's feed is the committed snapshot alone), `0228`, `0230`, `0233`, `0234`
- Related doc: `docs/27_THE_PASSAGE_TO_MAINNET.md` §3 row 3, `apps/web/DEPLOY.md`
- Task: `docs/tasks/205-mainnet-default.md`
