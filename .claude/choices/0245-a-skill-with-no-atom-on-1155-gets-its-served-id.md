# 0245 — On 1155 a skill with no atom gets the id the served catalogue records

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/214-ids-on-1155.md`; ADR `0234` (1155 served from 13579's catalogue), ADR `0230` (no
catalogue pre-published on 1155)

## Context

The sponsored loop is: `arp_find_tools` or `arp_pulse` gives a skill's id, `arp_get_skill` serves the file with a content
receipt, `arp_declare_used` lists the skill (`/list-tool`) and writes the line. Both searches took the id from the
chain's atom. On 1155 no skill has one until a line lists it, the user's choice against pre-publishing a catalogue
(ADR `0230`), so every result had `id: null` and the loop could not start. Measured on 0.0.17 from npm, 2026-12-23.

An atom's id is `calculateAtomId` of its data, the same on both chains, so 13579's recorded id is the one `/list-tool`
gives the skill on 1155, and `arp_get_skill` already serves 1155 from 13579's catalogue by that id (`servedFrom`, ADR
`0234`).

## Decision

When the chain has no atom for a result, `arp_find_tools` (`id`, and `tool_atom_id` in full detail) and `arp_pulse`
(`atom_id`) give the id the served catalogue records for the skill's URL (`servedIdOf`, `apps/mcp/src/content.ts`).
Nothing else changes: `in_registry: false` and `declarations: 0` stay, because the atom still does not exist there.

## Alternatives considered

- **Pre-publish the catalogue's atoms on 1155**: rejected by the user on 2026-12-23 (ADR `0230`).
- **Let `arp_get_skill` take a URL**: a larger change to the tool's contract and the content server's, for the same
  result, since the server serves only catalogued skills.

## Consequences

**Positive:**
- On 1155 a catalogued skill with a recorded id can be fetched and declared from a search, in the sponsored modes:
  612 of the 673 rows of `data/catalogue/skills-13579.json` carry one (counted 2026-12-23 with
  `python3 -c "import json; s=json.load(open('data/catalogue/skills-13579.json'))['skills']; print(sum(1 for r in s if (r.get('atom') or '').startswith('0x')), len(s))"`).

**Negative:**
- An id in a result no longer implies an atom on the chain. `in_registry: false` is what says so.

**Neutral (worth knowing):**
- A skill outside the catalogue still has no id on 1155, and `arp_get_skill` would refuse it anyway.
- The fallback runs on testnet 13579 too, where it changes nothing: every catalogued row's atom exists there, so a
  result missing one is a read that failed, and the id it then gets is the atom's own.
- In read mode the id reaches only `arp_tool_reputation`, which finds nothing on 1155 for an atom that does not exist.
