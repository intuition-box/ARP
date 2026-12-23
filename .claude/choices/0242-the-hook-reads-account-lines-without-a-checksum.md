# 0242 — The hook reads a wallet's account line as that wallet's, with no checksum check

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/206-hook-account-lines.md`; ADR `0232` item 4

## Context

`readSkillLines` (`packages/protocol/src/failure-lines.ts`) is what the hook's failure answer, its read before an
install and `arp check` use. It passed no `accountOf`, because the hook ships with no dependency (ADR `0145`) and
`arp_pulse`'s rule, `buyerOfSubjectLabel`, checks the address's EIP-55 checksum with viem. So a line the sponsoring
service wrote for a wallet's `caip10:` account stood for nobody there. Since task 199 those readers follow
`ARP_TARGET`, and on 1155 every line ARP's clients write is such a line (ADR `0233`): with `ARP_TARGET=mainnet` they
would have shown none of them.

## Decision

`readSkillLines` passes `accountOfLabel`, a viem-free rule: a subject label `caip10:eip155:<chain>:0x<40 hex>` stands
for that address, whatever its case. No checksum is checked, because none is needed for safety:

- since ADR `0239` only a **payer's** rows on such an edge are read as the account's, and any other wallet's row
  stays its own;
- the sponsoring service writes and deposits on a `caip10:` subject only under the checksummed label it builds from
  the address that signed (`buyerSubjectLabel`, ADR `0232`);
- on its two other paths that write on a subject it did not build, an agent's line at `/line` and a proof-gated
  deposit at `/deposit`, the subject is the agent's identity atom, reached through a permissionless `same as`. Before
  this task nothing stopped that atom from being a `caip10:`-labelled one, so a stranger who wrote
  `(caip10:…:<victim>, same as, <their agent's caip19>)` could have had the service's rows read as the victim's — by
  this reader and, since ADR `0239`, by `arp_pulse`'s too. `resolveIdentityAtomStrict`
  (`packages/protocol/src/declare/resolve-subject.ts`) now answers `ambiguous` for an identity atom whose label
  starts with `caip10:`, in any case, and both routes refuse it with a 409. That gap was latent: no payer row sits on a
  `caip10:` subject on either chain (below), and on 1155 neither path is open.

So a payer's row on a label spelled any other way does not exist to be misread. `arp_pulse` keeps its checksum check.

## Alternatives considered

- **A keccak in the hook**: rejected. It adds a dependency, or a hand-written keccak, to buy a check the invariant
  above already gives.
- **Leave the hook without account lines**: rejected. On 1155 the hook, the read before an install and `arp check`
  would show none of ARP's clients' lines.

## Consequences

**Positive:**
- On 1155 the three readers count the lines ARP's clients write, under each writer's address.

**Negative:**
- The readers differ by one check. If the service ever wrote on a label it did not build from a signer, the hook would
  read it as an account where `arp_pulse` would not.

**Neutral (worth knowing):**
- Reachability on 2026-12-23: no `caip10:` subject under ARP's `uses` term (`INTUITION_USES_TERM_ID`) on either
  chain (ADR `0239`'s read), so no answer changes today. Testnet 13579 has five lowercase `caip10:` subjects under
  another `uses` atom, which no ARP reader reads.
- The refusal of a `caip10:`-labelled identity atom also reaches the web app's line check, which resolves through the
  same function: such an agent reads as ambiguous there. The agent pulse's `resolveAgentAtom` may still resolve it by
  its controller or canonical fallback; that is a read, and pays for nothing.
