# 0228 — On mainnet, ARP's sponsoring wallet pays for its users, within 5 TRUST a day

**Status:** Accepted; item 1 amended 2026-12-23 (below)
**Date:** 2026-12-23
**Triggered by:** Maxime, 2026-12-23: « on passe par le wallet qui paye pour les user je le recharge en trust », then
« ok 5 trust par jour, fais l'adr », then « et si la limite est atteinte il faut une notification pour les user ,
par exmeple un ping qui me reviens et qui me permet de refeill ». The question was `docs/27_THE_PASSAGE_TO_MAINNET.md` §4, "who signs ARP's
mainnet writes".

## Context

On testnet 13579 the sponsoring service (`apps/sponsor`) pays for what a user writes: a line, a tool listing, a
category, a buyer's x402 line, and the positions on them. It signs with ARP's treasury key, automatically, within daily
caps and a global budget (ADRs `0092`, `0094`, `0110`, `0123`, `0124`, `0144`, `0214`, `0215`). A user needs no TRUST.

`.claude/rules/security.md` forbids the same thing on mainnet 1155: "No ARP agent, script or automated process may sign
a mainnet transaction with ARP's own funds", and every sponsoring row of its table says "testnet 13579 only". `docs/27`
§4 left the choice open: each declarer pays their own writes, or a relay pays under a cap fixed in advance.

On 1155 each atom and each triple costs about 0.1 TRUST in fees that do not come back, 100 times testnet
(`.claude/rules/portability.md`, measured 2026-10-19; read from the chain at call time, never from a copy).

## Decision

**On mainnet 1155, the sponsoring service pays for its users as it does on testnet, from a wallet Maxime refills with
TRUST, and spends at most 5 TRUST per UTC day, fees and deposits together.**

1. ~~**The wallet is its own.** A key used on 1155 and nowhere else, not the testnet treasury key.~~ **Amended
   2026-12-23, the user: « pour le moment meme wallet on changera plus tard ».** For now the wallet is the testnet
   sponsor's, `0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9`: one key, two balances. That key, held by the hosted
   service, can spend the mainnet balance too, so a leak costs both. A dedicated mainnet key replaces it later. Its balance is the
   hard limit behind the cap: Maxime refills it by hand, so the most a defect or an abuse can cost is what it holds.
2. **The cap is global and counted before signing.** The service adds the `value` of every transaction it is about to
   send on 1155 to that day's total and refuses the write that would pass 5 TRUST (`5 × 10^18` wei). It is the same
   ledger and the same refusal as testnet's `dailyBudget`, with its own figure. The per-writer and per-kind daily caps
   of the testnet rows apply as well.
3. **What it may pay for** is what the testnet rows list, where the thing exists on 1155: a line and its positions,
   a tool listing, a category and its tag, a buyer's x402 line, and the atoms these need. Nothing on Base: ARP owns no
   registry on mainnet (ADR `0025`), so there is no mint gas and no `register()` to pay.
4. **It changes the rule, not its spirit.** `security.md`'s sentence keeps forbidding a script or an agent that spends
   ARP's funds on mainnet, with one exception: this service, this wallet, this cap. Its table gets the row.
5. **When the cap or the balance stops a write, two people are told.**
   - **The user**: the refusal says that ARP's budget for the day is spent and when it resets (the next UTC midnight),
     in the answer of the tool that asked (`arp_declare_used`, `arp line`, the hook's line). Nothing the user wrote is
     sent anywhere for later.
   - **Maxime**: a ping, once per event and not once per refused write, on two events:
     - the day's cap is reached (5 TRUST spent): information, it resets alone at midnight UTC;
     - the wallet's balance falls below one day's cap (5 TRUST): refill it, because the next day cannot be paid in full.
     The ping names the event, the balance, the wallet's address and the time; nothing about the user or what they wrote.
     The channel (mail, a push service) is chosen when the service is ported, and is not a secret in the repository.
   Refilling the wallet does not raise the day's cap: only an amendment to this ADR does.
6. **Nothing is sent yet.** This ADR authorises the model. The first transaction on 1155 waits for the port (`docs/27`
   §3: `previewTripleCreate`, the catalogue, the service on 1155) and for Maxime's explicit confirmation in the session
   that sends it, as every mainnet step does.

## Alternatives considered

- **Each declarer pays** (`docs/27` §4, option A). Rejected by Maxime: a user would need TRUST before writing a
  line, and the testnet flow, which works, would not carry over.
- **No cap, the balance as the only limit.** Rejected: a writer looping on lines would empty the wallet in a day; the
  cap turns that into a refusal the service can report.
- **The testnet treasury key on both chains.** Chosen for now by the amendment below; first rejected: one leak would cost both, and the testnet key sits in places
  a mainnet key should not.

## Consequences

**Positive:**
- A user writes on mainnet with no TRUST, as on testnet.
- The worst day costs 5 TRUST, and the worst case is the wallet's balance.

**Negative:**
- ARP pays every write. At about 0.1 TRUST per atom or triple, 5 TRUST a day is a few tens of writes: a line costs
  several, and its figure on 1155 is not measured yet. Past the cap, writes are refused until the next UTC day.
- The rule that ARP's own funds never sign automatically on mainnet is no longer absolute. `CLAUDE.md`,
  `.claude/STATE.md` and the ADRs that quote it point at `security.md`, which carries the change.

**Neutral (worth knowing):**
- A refused write is a refusal, not a queue: the user writes it again after the reset.
- The cap can move only by a new ADR or an amendment to this one, never by an environment variable alone.
- The tester round before anything official and the wait for Intuition's validation are separate decisions; this ADR
  does not lift them.

## References

- Related rule: `.claude/rules/security.md` (the mainnet-signing bullet and its table), `.claude/rules/portability.md`
- Related doc: `docs/27_THE_PASSAGE_TO_MAINNET.md` §3, §4
- Related ADR: `0017`, `0025`, `0035`, `0092`, `0094`, `0144`, `0214`, `0215`

## Amendment 2026-12-23 — one wallet for both chains, for now

The user sent 50 TRUST on 1155 to the testnet sponsor's address `0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9`
(balance 50, nonce 0, read 2026-12-23), then chose to keep one wallet: « pour le moment meme wallet on changera plus
tard ». Item 1 is amended. The cap, the pings and the confirmation before the first send do not change. The hosted
service is bound to chain 13579 (`SPONSOR_CHAIN_ID`) and cannot spend the mainnet balance until it is ported. Anyone
who holds the key can. The separate key the item first named is the later step.
