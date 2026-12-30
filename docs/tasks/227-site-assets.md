# Task 227 — The site's assets: why their two builders stay scripts

**Status:** done 2026-12-30 on `task/227-site-assets`, verified (`.claude/learning/216-site-assets.md`).
**Evidence ladder:** skill column, declared tier, the column and tier of the group it closes (tasks 225 and 226). It
does not move ARP up: no code changes and no fact is added. It says why the group's last two files, which write the
site's share card and favicon, stay in `scripts/`, so group 4 of `docs/tasks/221` closes with every file decided.

## Why

`docs/tasks/221` put two asset builders in group 4, because each writes a file the site serves:
- `scripts/build/og-image.ts` writes `apps/web/public/og.png`, the share card;
- `scripts/build/brand-assets.py` writes `apps/web/public/favicon.svg` and the README's two lockups.

ADR `0249` moves into `packages/protocol` the logic a served file depends on. It also says each group reads its own
files by hand, because the audit counts paths and cannot judge them. Read by hand, neither file holds logic of that
kind.

## Decision

Both stay scripts.

- **`og-image.ts` is a capture, not a computation.** It starts Chromium with `Bun.spawn`, drives it over the DevTools
  Protocol, and saves a screenshot of the built site. What `og.png` shows is the landing, and the landing's code is in
  `apps/web`. `packages/protocol` starts no process and runs in a browser, so the driver has no place there.
  - Its one pure function, `chromePath`, is tested already, by `scripts/test/og-image.test.ts`.
  - `scripts/measure/landing-fit.ts` drives Chromium the same way, with its own copy and a fixed browser path. That is
    two copies in measurement tooling, not shared product logic, and it is left as it is.
- **`brand-assets.py` converts a font into paths.** It instances Archivo at weight 800 and width 125% with fontTools,
  and writes the wordmark as SVG paths, because GitHub draws a README image without a webfont.
  - Porting it to TypeScript would add a font-parsing dependency, for a file run by hand when the brand changes. It
    last ran for `84e5ef09`, which wrote the two lockups; the favicon is unchanged since `6d52b60e`.
  - Its three rings repeat `apps/web/src/components/brand/SourceMark.tsx`'s `RINGS`: radius, count and dot size, 18/6/4.4,
    33/12/3.4, 47/18/2.2, read on 2026-12-30. The two are the mark's one definition written twice, in two languages. A
    change to the mark changes both, and the favicon is rebuilt by running the script.

## Deliverables

1. This file.
2. `.claude/STATE.md`: group 4 closed.

## Checks

No code changed, so no gate is needed. The ring values above were read from both files with
`grep -n "RINGS" -A4 scripts/build/brand-assets.py apps/web/src/components/brand/SourceMark.tsx`, and `bun test scripts/test/og-image.test.ts`
covers `chromePath`.

## Do not do in this task

- Move a browser driver or a Python script into `packages/protocol`.
- Add a font-parsing dependency.

## Next

Group 5 of `docs/tasks/221`, the two files only tests import (`measure/discovery-eval.ts`,
`measure/signal-reference-score.ts`): task 228.
