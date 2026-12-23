# 0233 — A client writes a mainnet line as its key's account, opted into, through a named sponsor

**Status:** Accepted; Consequences amended 2026-12-23 by ADR `0234` (below)
**Date:** 2026-12-23
**Triggered by:** task 195. The user, 2026-12-23: « ok go pour la 195 », after ADR `0232` opened `/line` on 1155.

## Context

Since ADR `0232` the sponsoring service on 1155 takes a line with no agent and no payment, about the signer's
`caip10:eip155:1155:` account. Every client line goes through one function, `writeLineHere` (`apps/mcp/src/line.ts`),
called by `arp line` and `arp share send` (the hook starts the latter). It refused any chain but 13579, and its loop
mints an ERC-8004 agent, creates its identity and approves the sponsor, none of which exists on 1155.

## Decision

1. **On 1155 `writeLineHere` writes an account line** (`writeAccountLine`, `apps/mcp/src/desktop/loop.ts`): it signs
   the listing request and the line request for chain 1155 with the machine's agent key, `agentRegistry` and `agentId`
   empty, and posts them. No mint, no identity, no approval: the key signs nothing on chain.
2. **Opted into, never defaulted.** The chain is `ARP_TARGET`, which `arp line`, `arp share send`, the plugin and
   `arp init` still set to `testnet`. A person writes on 1155 by setting `ARP_TARGET=mainnet`.
3. **The sponsor is named, not defaulted.** On 1155 `ARP_SPONSOR` must be set, or the line is refused before anything
   is signed: the built-in default is the testnet service, which would refuse a 1155 request anyway.
4. **A domain is dropped, not refused**, and the answer says `domainDropped`. 1155 has no domain tree yet (ADR `0232`
   item 6), and the hook's lines carry a domain: refusing would lose every hook line on mainnet for a classification.
   A new domain (`--parent`) and an x402 line are refused.
5. **The line's page is Intuition's portal** (`portal.intuition.systems/explore/triple/<uses triple>`): the site reads
   testnet. `recordPublished` takes the page when the writer names one.
6. **The readers know 1155's line context and payer.** `IN_CONTEXT_OF` falls back to `arp.lines.inContextOf`, and
   `data/deployments/1155.json` names `arp.sponsor`, the same wallet as testnet's for now (ADR `0228` item 1 as
   amended), so `arp_pulse` with `ARP_TARGET=mainnet` reads a sponsored line as the account's (ADR `0232` item 4).
7. **The public docs do not change yet.** No 1155 service is hosted and its sends are off: a page that told a reader
   to write on mainnet would describe something that does not answer. `apps/mcp/README.md` and `docs/27` say how.

## Alternatives considered

- **Refuse a domain on 1155**: rejected, item 4.
- **Default `ARP_TARGET` to mainnet in the plugin**: rejected; the launch is the user's step, after a hosted 1155 service
  and the first send confirmed in session.
- **Mint the agent on Base and keep agent lines**: out of scope; ARP holds no registry on mainnet (ADR `0025`).

## Consequences

- A mainnet line needs no TRUST from the writer; it costs ARP what ADR `0232` lists.
- The same key's lines on 13579 are its agent's; on 1155 its account's. The two do not join.
- ~~`arp_get_skill`, the installer, the content receipt and the default target stay on testnet (`docs/27` §3 row 3).~~ _Amended 2026-12-23 by ADR `0234`: `arp_get_skill` and `arp_declare_used` serve and declare on 1155 with a free receipt; the installer and the default target stay on testnet._
