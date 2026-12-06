# 0212 — An Endpoints index on /tools, and no index for an atom that is no address

**Status:** Accepted
**Date:** 2026-12-06
**Triggered by:** `docs/tasks/161-an-endpoints-index-on-tools.md`, the user's question of 2026-12-05 and their choice
of option 1.

## Context

`/tools` showed one read as two indexes, Skills and Repositories. `toolIndexOf` put every row without a skill source
into Repositories. That was right while every tool was a GitHub repository. Since agents write lines about x402
endpoints (tasks 89 onward), an endpoint's URL becomes a tool atom, and these rows landed under Repositories:

- `api.onesource.io/api/chain/block-number`
- `seller…/x402-demo/no-delivery`, whose name dropped its host and read as `owner/repo`
- two atoms the indexer labels `Unknown`: `uses` objects whose data it could not read as a Thing, such as a
  `DefinedTerm`

## Decision

`/tools` has three indexes. A row belongs to the first of these that matches:

- **Skills**: it carries a skill source.
- **Repositories**: it is `owner/repo` on `github.com`. This is the rule the atom page has applied since ADR `0187` point 4.
- **Endpoints**: its label is any other http(s) address with a dotted host.

A label that is not an address is in no index. A tool's label is its URL (`declare/tool-thing.ts`), so an `Unknown`
atom is not a tool. A non-GitHub `owner/repo` shows its whole label as its name.

On the Endpoints index, an endpoint that ARP's x402 feed holds links to `/x402?u=`, where its records are, and any
other endpoint links to its atom page. This is the same rule a line uses on an agent's page (task 154). Signals is the
only order, because an endpoint has no installs and no stars. Where Signals cannot be read, the page offers no order.

## Alternatives considered

- **Keep Repositories for GitHub and drop endpoints from `/tools`.** Rejected by the user. The endpoints would stay
  on `/x402` but would be listed nowhere on `/tools`.
- **Put the `Unknown` atoms under Endpoints.** No: they are not addresses, and a row there would link to nothing
  useful.
- **Narrow `parseToolLabel`'s `repo` kind to GitHub.** It is read by the skill, repository and atom pages. The atom
  page already gates on the host. Changing the parser would widen this task past the list.

## Consequences

**Positive:**
- Repositories holds repositories, and an x402 endpoint is one click from its records.

**Negative:**
- An atom that is not an address, and that an agent declared using, is now listed nowhere on `/tools`. Its atom page
  still exists.

**Neutral (worth knowing):**
- A repository on GitLab or Codeberg would be listed under Endpoints. Measured 2026-10-29: none is in the catalogue
  (`lib/tool-label.ts`, `primaryNameOf`'s comment).

## References

- Related rule: `.claude/rules/ui.md`
- Related ADR: `.claude/choices/0187-an-endpoints-last-purchase-is-read-on-demand-and-shown-beside-the-lines.md` point 4 (the repository page on GitHub only), task 154 (an x402 line links to its records)
