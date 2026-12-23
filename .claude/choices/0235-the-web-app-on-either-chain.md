# 0235 — The web app on either chain: one deployment record per chain, and the switch offered by default

**Status:** Accepted; item 3's x402 feed amended 2026-12-23 by ADR `0237`: mainnet has its own feed.
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/198-the-web-app-on-either-chain.md`; the user, 2026-12-23: « tout doit s'adapter », and
« oui tout est validé par intuition on y va ».

## Context

The chain switch moved graph reads and MultiVault reads and writes (ADR `0061`). Everything that read ARP's own
deployment record stayed on testnet, because `lib/deployments.ts` bundled 13579's file alone: Pulse, the line words,
the paying wallets, Signals, the explorer links. Two of these were wrong on mainnet in a way no gate saw. The `in
context of` atom a line is written with is a different atom on 1155, so a mainnet line would have been read with
testnet's word. And `sponsorAddressFor` answered `null` on 1155, though the sponsoring service has had a recorded
wallet there since ADR `0230`. The x402 feed's cache key had no chain, and the hosted site hid the switch (task 74)
until Intuition had validated ARP. The user reported that validation on 2026-12-23.

## Decision

1. **One deployment record per chain, carried on the choice.** `deploymentFor(chainId)` reads both
   `data/deployments/*.json`, and `ChainChoice.deployment` gives a page that chain's MultiVault, `in context of`,
   sponsor, line payers and registry (`null` on 1155). A reader takes the record from the choice and does not import
   a file. The chain id goes in every cache key.
2. **Mainnet's sponsor comes from its record only.** `VITE_ARP_SPONSOR_ADDRESS` remains testnet's override. On 1155 it is
   ignored, so an address configured for one chain never counts on the other.
3. **What a chain lacks, the page says it lacks.** No x402 feed is built for 1155, because no line there names a
   payment (ADR `0232`), so the x402 pages show "No x402 feed on mainnet yet" instead of testnet's records. Each sponsor
   route goes to that chain's own service (`VITE_ARP_SPONSOR_URL_MAINNET`). Unset, it is not offered. The category
   route stays testnet only, as on the service (`MAINNET_ROUTES`). The import stays testnet only (task 129), and ARP's
   testnet domain tags are not shown on mainnet.
4. **The switch is offered unless a build says `VITE_ALLOW_MAINNET=0`.** Before, `1` was required. Legal and `llms.txt`
   now name both networks.
5. **`check:chain-binding` gates it.** It fails on an import of testnet's record, of `intuitionTestnet` or of a
   `-13579.json` reading outside a list where each entry gives its reason.

## Alternatives considered

- **Show testnet's x402 feed on mainnet, labelled.** Rejected: a list of payments under a mainnet chain control is
  testnet records under a mainnet label, the one-number-one-context failure (`claims.md` §2).
- **Keep the switch behind `VITE_ALLOW_MAINNET=1` and set it on Coolify.** Rejected: the default is what a fresh deploy
  does, and the gate it encoded (validation by Intuition) has passed.
- **One sponsor URL for both chains.** Not possible: one service runs per chain (`apps/sponsor/src/chain-config.ts`).

## Consequences

**Positive:**
- Pulse, lines and payers read on mainnet with mainnet's own atoms and wallets. Signals reads mainnet's sponsor too.
- A new testnet binding fails a gate instead of shipping silently.

**Negative:**
- Mainnet has no x402 feed, no agent sieve reading and no domain tags. Each is a build of its own, outside this task.
- Signals stays empty on 1155. Its queries (`packages/graphql/src/queries/tool-listing.ts`) only count a sponsor deposit made for another account on a subject with a `same as` identity. A mainnet line (ADR `0232`) is about a `caip10:` account with no `same as`, and its positions are the service's own. The figure is empty, not wrong (intuition-integrator, 2026-12-23).
- A deposit from the panel on the hosted site can now spend real TRUST. ADR `0017`'s safeguards apply.

**Neutral (worth knowing):**
- The sponsoring service's mainnet sends are still off (ADR `0228` item 6). A listing on 1155 gets the service's
  refusal until the user turns them on.

- `README.md` and `docs/31_HOW_IT_WORKS.md` name both chains since the user asked on 2026-12-23. `docs/01_PROJECT_CONTEXT.md:144`
  still says testnet until Intuition validates: it is the user's positioning document, left for him.

## References

- Related rules: `.claude/rules/portability.md`, `.claude/rules/ui.md` (gates)
- Related ADRs: `0059`, `0061`, `0105`, `0228`, `0230`, `0232`; task 74
