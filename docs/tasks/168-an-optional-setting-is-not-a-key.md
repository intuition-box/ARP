# Task 168 — a setting the code can do without is not shown as a key

**Status:** complete 2026-12-15 on `task/168-optional-key` (`210e48f0`, rebased on `dev` `af4d568c`); `ui-reviewer` and `task-verifier` PASS, post-mortem `.claude/learning/157-an-optional-setting-is-not-a-key.md`. Written 2026-12-15 at
Maxime's request.
**Evidence ladder:** skill column, declared tier: the check reads what a skill's own files declare, and this makes one
of its readings say less than before where the files show less. It does not move ARP up the ladder; it keeps a
declared-tier fact from overstating.
**Rules:** `code.md`, `claims.md`, `workflow.md`. Gates: `packages/protocol` test (90 %), `apps/hook` and `apps/cli`
tests, `check:node`, `packages --check` (the hook bundles the scan), root `bun run check`, root `bun run test`.
**Required skills:** `arp-contributing`.

## What was seen

2026-12-15, ARP's check before install (`apps/hook/src/pre-install.ts`), run on
`npx skills add obra/superpowers --skill brainstorming` at that day's `HEAD`:

```
Before you install: 1 key · no paid services · nothing to install named · 4 scripts
Asks for: BRAINSTORM_TOKEN (scripts/server.cjs:133); 16 other settings it reads
```

The skill does not ask for that token. `skills/brainstorming/scripts/server.cjs` reads it only to use a value the
person chose:

```js
function initialToken() {
  if (process.env.BRAINSTORM_TOKEN) {
    return { value: process.env.BRAINSTORM_TOKEN, source: 'env' };
  }
  …  // otherwise the server makes its own
```

and the server listens on `127.0.0.1` by default (`server.cjs:100`). So the summary line "1 key" overstates what a
person must provide. The scan does say "Asks for", which is the claim that is wrong here.

## Cause

`keysIn` (`packages/protocol/src/skill-needs.ts:54`), fed by `settingsIn` (`skill-contents.ts`), counts a setting the code reads as a
key whenever its name has a key's shape (`KEY_NAMED`: `_KEY`, `_TOKEN`, `_SECRET`, `_PASSWORD`, …). Whether the code
goes on without it is not read.

## What to build

1. Tell a **required** setting from one the code **falls back** from, from the code alone. These are the shapes to
   recognise at the read site, in the languages `READS_IN_CODE` covers:
   - a default after the read: `||`, `??`, `or`, `.get(NAME, default)`, `getenv(NAME, default)`, `${NAME:-x}`;
   - a read used only as a condition whose `else` branch goes on, as in `initialToken` above.
2. A key with a fallback is reported as **optional** and stays visible: "optional key: BRAINSTORM_TOKEN
   (scripts/server.cjs:133)". It is not hidden, and it does not count in "N keys" on the summary line.
3. A key named in a SKILL.md's prose stays required unless the prose itself says it is optional. Prose is not
   parsed for that in this task.
4. Where the shape cannot be told, keep today's reading (required). A wrong "optional" is worse than a wrong "key".
5. Unit tests from recorded files: the `brainstorming` case above (copied as a fixture with its source and date), one
   of each fallback shape, a key with no fallback, and an unknown shape kept as required.

## Do not do in this task

1. Change what counts as a key's name (`KEY_NAMED`).
2. Rank, hide or judge a skill by its keys. Facts only, as ADR `0165` requires.
3. Change the line format or anything on chain.

## Acceptance

1. The check before install on `obra/superpowers --skill brainstorming` says "no keys" on its summary line and names
   `BRAINSTORM_TOKEN` as optional. The run's output goes into `data/measurements/`.
2. The same run on three skills whose key is required (pick them from the catalogue and name them) still says
   "1 key" or more.
3. `docs` and the CHANGELOG say what "optional" means.

## What changed

1. `SkillKey.why` gains `"optional"` (`packages/protocol/src/skill-needs.ts`). `keysIn` gives it to a secret by its
   name when SKILL.md does not name it, not even in prose, and `fallsBackFrom` holds.
2. `fallsBackFrom(files, name)`: the name is read at least once in a script (a test file, Markdown and data files
   prove nothing), and every read is one of:
   - a default that is not empty: `|| x`, `?? x`, `or x`, `.get(NAME, x)`, `getenv(NAME, x)`, `ENV.fetch(NAME, x)`
     or with a block, `${NAME:-x}`, `${NAME-x}`, `${NAME:=x}`;
   - a use only when set: a ternary on it, `${NAME:+…}`, and any read in the branch either opens on the same line;
   - a read inside a positive condition on it (`if (process.env.X) {…}`, `if os.getenv("X"):`), when the two lines
     of code after the block, `else` included, do not stop.

   It stays a key on anything else, and when any line names it beside `throw`, `raise`, `exit`, `abort`, `die`,
   "required", "missing", "not set" or "must be set". An empty default (`""`, `null`, `undefined`, `None`, `nil`,
   `${NAME:-}`) is not a fallback: the code still has nothing, and what it does next is not read.
3. `before-install.ts`: "N keys" counts `secret` only; "Asks for" lists the asked keys, then
   `optional key(s): NAME (file:line)`. An optional key still names the paid service it reaches (`PAID_SERVICES`):
   the skill can use that service, and leaving it out would understate.
4. The web panel (`BeforeInstall.tsx`) says "no keys" when every key is optional and marks each "optional, ".
   `apps/web/src/data/skill-contents.json` is a dated reading and was not rebuilt; its entries keep `secret` until
   the next build.
5. `apps/web/public/docs/concepts.md` and the CLI CHANGELOG say what "optional" means.

## Acceptance, as run

`scripts/measure/optional-keys-live.ts`, run from outside the repository on 2026-12-15; output with the run on `main`
(`3e35e69c`, before this task) in `data/measurements/optional-keys-2026-12-15T1109.json`:

| skill | before | after |
| --- | --- | --- |
| `obra/superpowers` · brainstorming | `1 key` · `Asks for: BRAINSTORM_TOKEN (scripts/server.cjs:133)` | `no keys` · `Asks for: no keys; optional key: BRAINSTORM_TOKEN (scripts/server.cjs:133)` |
| `heygen-com/hyperframes` · figma | `2 keys` | `2 keys` |
| `vercel-labs/agent-skills` · vercel-cli-with-tokens | `1 key, 2 settings` | `1 key, 2 settings` |
| `designed-by-ai/skills` · design-mobile-apps | `1 key` | `1 key` |

The three required keys are all named in their SKILL.md, so they stay keys before `fallsBackFrom` is asked; the unit
tests cover keys read only in code with no fallback.

## Note for whoever runs it locally

Bun loads the repository's `.env` by itself. On 2026-12-15 that file held a `GITHUB_TOKEN` GitHub refused (401), and
the check then reported "the repository did not answer" on every skill. Run the check from outside the repository, or
with a valid token.
