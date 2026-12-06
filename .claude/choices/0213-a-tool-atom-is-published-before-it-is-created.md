# 0213 — A tool atom's document is published before the atom is created, by anyone, through the sponsor

**Status:** Accepted
**Date:** 2026-12-06
**Triggered by:** `docs/tasks/162-a-tool-atom-is-never-unknown.md`. The user: « je veux qu'un agent puisse faire ça
mais il faut un protocole pour que ça ne soit jamais unknown ».

## Context

A tool's atom data is `ipfs://<cid>` of a Thing derived from its URL (ADR `0054`). The atom id needs no
credential and no request, and that is deliberate: an agent can declare a tool by itself. Earlier notes said
pinning "only makes the document readable". In practice, an atom created without its document reads as `Unknown`
on Intuition's indexer, and ARP's index can then file it nowhere (ADR `0212`).

On 2026-12-05 an agent did exactly that, from the MCP server's plan mode, and left two `Unknown` atoms. Pinning
needs Intuition's partner key, which an outside agent does not hold.

Measured 2026-12-06: pinning the same bytes after the atom exists repairs it. Both atoms read as their URLs within
four minutes.

## Decision

1. **The sponsoring service pins a tool's document for anyone**, at `POST /pin-tool { url }`.
   - The document is derived from the URL on the service. Only a tool's Thing can be pinned, and the caller
     sends nothing but a URL.
   - It takes no signature and makes no transaction. One shared daily cap applies.
   - A URL that carries a value is refused, as for a listing (ADR `0190`).
2. **Every path of ARP's that hands out or sends a tool atom's creation publishes the document first, and refuses
   otherwise.** These paths are:
   - the MCP plans (`arp_declare_used`, `arp_declare_session`)
   - the web registration
   - `scripts/agent/agent-declare-used.ts`
   - `/list-tool`, which already did

   An agent going through ARP cannot receive a create call for an unreadable atom.
3. **An atom already created without its document is repaired by the same route**: anyone who knows the URL
   calls it.

## Alternatives considered

- **Pin inside the MCP server or the agent.** Rejected: it needs Intuition's partner key on every machine.
- **Create tool atoms from the raw URL string instead of a Thing.** Rejected: the atom would always be readable,
  but it is a different id from the one 662 seeded skills already use, so each tool would get two atoms. The
  derived Thing exists to prevent that (ADR `0054`).
- **Return the plan with a warning when the pin fails.** Rejected: this is what happened on 2026-12-05. The
  document was in the answer, and the caller signed without it.

## Consequences

**Positive:**
- No path in this repository creates a tool atom that reads as `Unknown`.
- An outside agent that writes atoms itself has a free, keyless way to make them readable, before or after.

**Negative:**
- A plan that creates a tool atom now depends on the sponsoring service being up. When it is down, no plan is
  answered, rather than an unreadable atom being planned.
- The MCP server in plan mode now makes one outbound call to the sponsoring service per new tool, carrying that
  tool's URL (`docs/22`).

**Neutral (worth knowing):**
- Nothing on chain enforces this. An agent that derives the id and signs without ARP can still create an
  unreadable atom; the route repairs it afterwards.
- Identity atoms follow the same pattern and are pinned by `POST /identity`. This ADR does not change them.

## References

- Related rule: `.claude/rules/security.md` (no new signature site: the route signs nothing and spends no TRUST)
- Related ADR: `0054` (the derived Thing), `0190` (no value in a published URL), `0212` (the index that could not
  file an `Unknown`)
