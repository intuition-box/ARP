# Task 146 — Check a line: a yes or a no anyone can link to, and a link to each line

**Status:** complete 2026-12-04 on `task-146-check-a-line`, from `dev` `009a587e`, code in `2facde66`, fix in `580492a4`. `ui-reviewer` PASS round 2, `task-verifier` PASS round 2 (round 1: a wording replace had reached task 95's file); post-mortem `.claude/learning/134-check-a-line.md`. Task 146 and post-mortem `134`
allocated by the orchestrator. No ADR (see "What I decided").
**Rules:** `code.md`, `ui.md`, `portability.md`, `claims.md`, `workflow.md`.
**Required skills:** `arp-contributing`.

## Why

The user, 2026-12-04: « fais tout ça ». Two weeks of production brought zero third-party lines. An
engagement loop needs a page where a person, or a quest operator (an Intuition community quest, for
example), sees and proves that an agent wrote a line, and a link that points at the exact line.

Measured 2026-12-04 on testnet 13579 (`https://testnet.intuition.sh/v1/graphql`, the 250 most recent
`uses` triples, by hand with `curl`): every `Agent 13579:N` subject is one of ARP's test agents (1 to 46);
no third-party agent has a line. So the page's "yes" has not been seen on real data; its "no" and its
test-agent answers have (below).

## What changes

1. `packages/graphql/src/queries/pulse-usage.ts`: `WALLET_USES_SUBJECTS_QUERY`, the subjects of the `uses`
   edges a wallet created or holds a position on (`_ilike`, because the index stores an address
   checksummed). No existing read went from a wallet to an agent: the registry has no enumeration and
   no query document took an account on `uses` edges.
2. `packages/protocol/src/agent-lines.ts`: `getWalletLineAgents(wallet, config)`, distinct agents, a floor
   when the read reaches 250. Exported from `@arp-protocol/core`. Tested in
   `packages/protocol/test/wallet-line-agents.test.ts`.
3. `apps/web/src/services/line-check.ts`: parses `13579:47` (or `/`) or a wallet; a bare number is refused,
   since it names no chain. For an agent: `resolveIdentityAtomStrict` (ARP's registry on 13579), then
   `loadAgentLines`, the agent page's own read. For a wallet: `getWalletLineAgents`, then for each agent (10
   at most, then a floor) `resolveAgentRefForAtom` and `loadAgentLines`. **A line counts when it names an
   outcome**; a bare `uses` is listed as "no outcome, not counted". **ARP's tests never pass:** an agent on
   `arp-test-identities.json`, an atom that claims to be one (`hiddenAtomIds`), a listed wallet and a
   wallet that pays for lines (`LINE_VOCABULARY.payers`, the sponsor) all read as ARP's. Several atoms
   claiming one agent read as no, never as a pick (a stranger's `same as` would choose the answer).
4. `apps/web/src/pages/LineCheckPage.tsx`, routes `/check`, `/check/:chainId/:tokenId`,
   `/check/wallet/:address` (`App.tsx`, lazy): a labelled field, then the verdict (Yes, No, ARP test agent,
   ARP test wallet), the subject, the chain and the minute it was checked, in one block a quest operator
   can screenshot; then each line: skill, outcome, day, a `line` link to its row on the agent page and a
   `skill` link to `/atom/:id`. Yes carries a `Hint` (what counts); a read cut at its limit shows « at least » with a `Hint`. No says what makes a line appear and
   links `/docs/install`.
5. The agent page (`AgentClaims`, `ClaimList`'s `Group`): what the agent declared it used is listed as rows
   under "what it used", above the graph's own groups, a line with its words and day. **Every row has
   the id `line-<triple id>`**; the row a URL's fragment names is drawn as selected
   (`--color-raised`, `aria-current`) and scrolled to once the rows are read (`use-hash-target.ts`).
   `AgentLineRow` and `EdgeRow` carry `declaredAt`, the earliest date the edge's declarers carry.
6. `scripts/measure/versioned-queries-valid.ts` sends the new query too.

## What I decided

- **`/check`, not `/quest`.** The page is for anyone, a quest is one use of it, and "Check a line" is the
  site's plain word (`lines.md`). `arp check` is the CLI's check of a skill; the path does not collide
  with any route.
- **The agent page lists what it used, as rows.** Task 95 put them on the field's loupe only (the user,
  2026-11-10: the field, not a second list); a link to one line needs a row to point at, and the user
  asked for line rows linkable one by one. The rows reuse `Group`, the list that already sits under the
  field, so this is the list's other half rather than a new section.
- **The rows carry the support figure the loupe already shows.** `fieldGroups` has put each edge's backing
  and positions on these rows since task 95, where only the field's loupe printed them; the rows print the
  same figure, so nothing new is counted on the page.
- **No ADR**: no rule changes, and the test-identity rule is task 74's, applied.

## Checked

- `bun run scripts/measure/versioned-queries-valid.ts`, 2026-12-04: `WALLET_USES_SUBJECTS_QUERY` ok on 1155
  (0 rows) and on 13579 (5 rows, asked with the sponsor).
- Live, `vite` dev on testnet 13579, headless Chrome: `/check/13579/47` reads "No", "has no identity on this
  graph" (agent 47 does not exist); `/check/wallet/0xf14b…9338` (the wallet behind agent 10's line, not on
  the list) reads "ARP test agent", "stands behind ARP's test agents only", with Agent 13579:10 marked.

## Gates

All on the code commit's tree plus the round-2 fixes, 2026-12-04: `apps/web` `bunx tsc -b` 0, `bun run lint` 0,
`bun run test` 165 files pass, coverage over 90% (lines 98.2, branches 94.19), `bun run check:tokens` ok; root
`bun run check` exit 0; root `bun run test` exit 0; `bun run --cwd apps/cli packages --check`: `packaging/`
matches.

## Completion note

Complete 2026-12-04. Routes `/check`, `/check/:chainId/:tokenId`, `/check/wallet/:address`; an agent's line
rows carry `id="line-<triple id>"`. Post-mortem `.claude/learning/134-check-a-line.md`.

**Evidence ladder:** column agent (and skill), tier declared: the page makes an agent's declared lines
checkable by a third party, such as a quest operator, which is the loop meant to bring the first third-party
lines; it does not by itself move ARP to observed or corroborated.

## Do not do in this task

- No navigation entry: the page is reached by its URL.
- No new figure on the agent page beyond the line's own words and day.
