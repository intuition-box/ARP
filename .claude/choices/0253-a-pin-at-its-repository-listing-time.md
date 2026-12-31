# 0253 — A skill repository is pinned at its own listing time, and a held pin never moves

**Status:** Accepted. Settles the question task 225 left open (`docs/tasks/225-skill-catalogue-modules.md` lines
72-74). Agrees with that task's judgment and does not reverse it.
**Date:** 2026-12-31
**Triggered by:** `docs/tasks/232-unpinned-skills.md`. Maxime, 2026-12-31: « ok go mesure arp_get_skill sur les 10
dépôts », then « ok go épingle les 10 dépôts ».

## Context

`data/catalogue/skill-pins-13579.json` held 31 of the 41 repositories `skills-13579.json` names. The 10 missing ones
hold the 11 skills added by hand after the record of 2026-10-29:
- `4e99604c`, 2026-11-03T20:01:03Z: easyzoom, JimLiu and softaworks;
- `c7722a0c`, 2026-11-04T08:06:16Z: Melvynx, WyattBlue, affaan-m, clueso-ai and nateherkai;
- `12c17f26`, 2026-11-04T11:02:14Z: browser-use and louisedesadeleer.

The content server refuses a repository with no pin. On 2026-12-31 it answered 404 `unpinned` for all 11 skills, and
`arp_pulse` offers their ids.

`build-skill-pins.ts` pinned every repository at one time, the catalogue's `recordedAt`. Task 225 judged that wrong for
the 10: it gives a commit from before they were listed. Measured on 2026-12-31, it gives a different commit for 3 of
them (`JimLiu/baoyu-skills`, `WyattBlue/auto-editor`, `affaan-m/ECC`), and a different SKILL.md for 2 skills.

Re-run on 2026-12-31, the same script also answered a different commit for 10 of the 31 pins it held. This is the
case its `--check` existed to report: either the history was rewritten, or a commit dated before the listing was
pushed later (`_limits`). Without `--check`, the script would have overwritten those 10 pins silently.

## Decision

- **A pin held is never moved by a rebuild.** Moving one changes the bytes served and what a receipt's digest is
  over. A newer upstream version needs a new listing, which is what the file's `_note` already said.
- **A repository missing a pin is pinned at its own listing time.** That time is the committer date of the first commit
  of this repository whose `skills-13579.json` names it, read with `git log -S`. When it is later than the file's
  `listedAt`, the pin carries it as its own `listedAt` (`SkillPin.listedAt`, optional).
- **`--check` re-derives each pin at its own listing time** and names every one that differs. It writes nothing. On
  2026-12-31 it names the 10 old pins above, and none of the new ones.

## Consequences

- With the 10 new pins, 8 of the 11 skills are served (200). The other 3 answer 409 `ambiguous`: cut-silences and
  cut-mistakes in herk-edit-kit, and video-editing in ECC. Each exists at several paths with different contents, and
  the server's rule is not to pick between them. That rule is unchanged.
- `--check` fails today, and says why. Making it pass would mean moving a served version, which this ADR forbids.
- A row added to the catalogue by hand gets its pin from the history of this repository. A squash that rewrites that
  history would move the listing time. The pins already written do not move, because they are held.
