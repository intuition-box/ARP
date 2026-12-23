# 0236 — One word decides the clients' default chain, and it stays testnet until the launch

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** task 199. The user, 2026-12-23, chose to make mainnet 1155 the default target, then, told that a
release carries whatever is on `dev` while no 1155 sponsor is hosted: « Préparer, défaut inchangé ».

## Context

The MCP server already defaults to mainnet (`apps/mcp/src/config.ts`). Testnet is the clients' default because the
installer writes `ARP_TARGET=testnet` into every runtime (`SERVER_ENV`, task 38), `arp line` and `arp share send` set it
when unset, and the hook and `arp check` read 13579's record whatever `ARP_TARGET` says: its index, its `in context
of`, its payers, and a sentence that names it. 1155's record differs (`arp.lines.inContextOf`, no deployer), so the
hook could not be pointed at it by swapping a file. Tasks 195 and 197 made the writes work on 1155 when opted into;
the reads beside them did not follow.

Switching the default now would ship in the next release, and every write on 1155 needs a hosted 1155 sponsor, which
does not exist yet.

## Decision

1. **`apps/hook/src/line-chain.ts` is the one place**: `DEFAULT_TARGET` (`'testnet'`), `targetFrom(env)` and
   `lineChainFor(env)`, which gives the chain id, the sentence's name for it, the index URL, the `in context of`
   atom, the payers and the hosted sponsor URL from that chain's record. Pure, two JSON imports, so the published hook
   imports it by path (ADR `0145`).
2. **Every client default reads it**: the installer's `SERVER_ENV` (and so `init`, the plugins and the `.mcpb`, which
   spread it), `arp line` and `arp share send` when `ARP_TARGET` is unset.
3. **The hook and `arp check` read `ARP_TARGET`'s chain.** A failure's answer, the pre-install lines and `arp check`
   read that chain's index with its own `in context of` and payers, and the sentence names it; ARP's own test
   identities, which are testnet's, are left out on testnet only. The share question and `arp share`'s listing name the
   chain a line would be public on. A name the hook cannot read answers nothing; `arp check` refuses it.
4. **A 1155 line's sponsor defaults to the record's `arp.sponsorUrl`**, `null` in `data/deployments/1155.json` until the
   service is hosted: `ARP_SPONSOR`, else that URL, else the refusal of ADR `0233`.
5. **The launch is two edits**: `DEFAULT_TARGET = 'mainnet'`, and `arp.sponsorUrl` set to the hosted 1155 service. Then
   `bun run packages`. Neither is made here.

## Alternatives considered

- **Switch the default on `dev` now** (the user's first choice). Not chosen once the release question was put: the
  next release would send users to a chain with no sponsor answering.
- **Switch it on a branch kept off `dev`.** Not chosen: the branch would drift for as long as the launch waits, and
  the reads would still be testnet-only on `dev`.
- **A per-chain sponsor default in `apps/cli/package.json`'s `config`.** Not chosen: the release owns that file, and
  the URL belongs with the chain's other addresses, in its deployment record.

## Consequences

**Positive:**

- `ARP_TARGET=mainnet` is now consistent across the server, the CLI and the hook: what is read is the chain written on.
- The launch is a reviewed two-line change rather than a sweep.

**Negative:**

- The hook takes `ARP_TARGET` from its own environment, which the runtime gives it; the plugin's `.mcp.json` sets it
  for the MCP server only. A person who opts into mainnet for the server and not in the shell gets a hook reading
  testnet. At the launch the default makes them agree.
- `DEFAULT_TARGET` lives in the hook's folder because the published hook can import nothing else; the CLI imports it
  from there.

**Neutral (worth knowing):**

- The user-facing descriptions that say testnet (the `.mcpb`'s, the plugin commands', `README.md`, `skills/arp/SKILL.md`)
  are true of the default and are not changed (ADR `0233` item 7).

## References

- Related ADR: `0233`, `0234`, `0145`, `0230`, `0228`
- Related doc: `docs/27_THE_PASSAGE_TO_MAINNET.md` §3 row 3
- Task: `docs/tasks/199-mainnet-ready.md`
