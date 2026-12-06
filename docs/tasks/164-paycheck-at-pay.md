# Task 164 — PayCheck's grade at pay time, as a named source beside ARP's counts

**Status:** complete 2026-12-06 on `task/164-paycheck-at-pay`, `task-verifier` PASS (second round), post-mortem `.claude/learning/153-paycheck-at-pay.md`. Brief from Maxime after an exchange with Lumière PayCheck (2026-12-05 and 06). Written as 163 in a private plan; renumbered 164 because 163 is the x402 buyer line (ADR `0214`).
**ADR:** `0216`, amending `0209` (the x402 feed at pay time): a second read at pay time, from a third party, and what leaves the machine.
**Rules:** `code.md`, `security.md` (a network call at pay time, third-party data shown to the agent), `claims.md` (what ARP says PayCheck is and does), `portability.md`, `workflow.md`. Gates as task 157: `packages/protocol`, `apps/hook` (per-file coverage threshold), root `bun run check`, `test:scripts`, root `bun run test`.
**Required skills:** `arp-contributing`.

## Why

1. Before a paid call, ARP's hook gives the agent one sentence from ARP's x402 feed (task 157). Today the feed holds one record, Maxime's own test payment, so for almost every endpoint the hook says nothing.
2. Lumière PayCheck (https://lumierepaycheck.org) says it monitors over 221,000 x402 endpoints, makes real paid tests on Base, Solana and Keeta, confirms a failure with a re-test, and gives each endpoint a grade and a verdict backed by Ed25519-signed per-test receipts. These are its own claims, not checked by ARP.
3. It offers a private lookup that fits ARP's privacy promise closely: the hook sends a 3-character prefix of a SHA-256 hash, gets back every graded endpoint in that range, and matches locally. PayCheck never sees the URL, the wallet or the amount.
4. Agreed with PayCheck (2026-12-06):
    1. PayCheck shows as a **named source on its own line**, never merged into ARP's counts.
    2. **On by default**, with a one-line notice at install, an easy switch to turn it off, and docs that say exactly what leaves the machine.
    3. A **1 to 2 second timeout**, nothing shown on failure.
    4. PayCheck asked to review the docs wording on what leaves the machine before it ships, and offered to share the hook on PayCheck's side once it ships.
5. PayCheck will not write lines into ARP (its tests rely on private wallets). Linking ARP's records from PayCheck's pages is "to revisit once the feed has records from several payers per endpoint". This task gives PayCheck a channel; it is a deliberate choice for the agent's benefit while ARP's feed is nearly empty.

## The call, as PayCheck described it (2026-12-06)

1. `GET https://lumierepaycheck.org/v1/range/{prefix}`. Free, no key, 60 requests a minute per IP. Responses cacheable 5 minutes. Plain JSON over HTTPS, **not signed**.
2. **PayCheck's canonical URL, not ARP's.** Lowercase scheme and host, no default port, **no query string and no fragment at all**, no trailing slash except the root, and **`www.` kept**. Example: `https://API.example.com/v1/quote/?q=1` becomes `https://api.example.com/v1/quote`. SHA-256 of that string, first 3 hex characters sent. ARP's own `endpoint_canonical` stays as it is for ARP's records; only this lookup uses PayCheck's form.
3. The response: every graded endpoint in the range, about 50 today. Look for the full hash locally; absent means not monitored.
4. Each entry: `hash` (full SHA-256), `grade` (A to F), `verdict`, `score` (0 to 100), `delivery` (`verified` if a paid test confirmed delivery, else `unverified`), `quotes` (network, `payTo`, amount seen in its `402` over 7 days), `declaredPayTo` (wallets the seller publishes, or null), `payToMode` (`fixed`, or `per_request` when the seller uses a new address per request).
5. Verdicts: `proceed`, `caution`, `avoid`, plus `insufficient_data` (fewer than 3 checks) and `free` (no payment needed). About half the catalog is `caution`, because healthy but not yet paid-tested.
6. Networks: mostly CAIP-2 (`eip155:8453`); some older quotes say `base`, same network. EVM addresses compared lowercased; Solana addresses are case-sensitive. Amounts in atomic units (USDC 10000 = $0.01).
7. Stability: PayCheck says it will only add fields, never rename or remove them.
8. PayCheck publishes a client, `https://lumierepaycheck.org/sdk/paycheck-private.js`. **Do not ship it in the hook**: the published hook carries no dependency (ADR `0145`), and third-party code at pay time is a supply-chain risk. Read it as a reference, reimplement in `packages/protocol` as a pure module, and test against recorded responses.

Before building, fetch `https://lumierepaycheck.org/docs/private-checks` and one live `/v1/range/{prefix}` response, and check them against this list. If they differ, the live API wins; note the difference in the task.

## The live API, checked 2026-12-06

`https://lumierepaycheck.org/docs/private-checks`, its client `sdk/paycheck-private.js` and two live ranges (`3fa`, 50
entries; `cb5`, 59 entries, recorded in `packages/protocol/test/fixtures/paycheck-range-*.2026-12-06.json`) were read
before building. Where they differ from the brief above, the live API won:

1. **A fourth rule.** The client also flags a network the endpoint was never seen on. Built.
2. **The price rule has a 2% tolerance** (`priceTolerance` 0.02 in the client), not "above the highest price seen".
   Built with 2%.
3. **The payee rule compares the quotes on the network asked for**, plus `declaredPayTo`, and is skipped when that set
   is empty. Built so.
4. **More fields than listed**: `walletUnconfirmed` per entry, `recommendedPrefixLength`, `hash` and `client` at the top.
   Not read.

Also seen, not differences: the docs say about 20 entries a range on average, the two ranges read held 50 and 59;
the docs do not mention `www.`, and the client keeps the host as written, so `www.` is kept; the client does not map
`base` to `eip155:8453`, and the ranges read hold only CAIP-2 networks, so the mapping is kept as the brief asks;
`/e?url=` answers a monitored endpoint's page, and `404` "Not monitored yet" for another. Responses carry
`cache-control: public, max-age=300` and `ratelimit-limit: 60`.

## The live run (acceptance 4)

`bun run scripts/measure/paycheck-live.ts --json data/measurements/paycheck-live-<ts>.json` runs the hook's
`atPayContext` against the real API with a fetch that records every request, and fails when anything but a 3-character
range prefix was sent. Its run of 2026-12-06 (`data/measurements/paycheck-live-2026-12-06T1355.json`): a call naming
`https://2s.io/api/aviation/taf?station=KJFK` sent one `GET https://lumierepaycheck.org/v1/range/cb5`, header
`accept: application/json`, no body, and the agent saw `PayCheck (independent paid tests, lumierepaycheck.org) on
https://2s.io/api/aviation/taf: grade A, proceed, delivery verified.` with PayCheck's page.

## What to build

### A. A pure module: PayCheck's key and the match

In `packages/protocol/src/` (dependency-free, like `x402-at-pay.ts`):

1. `paycheckCanonical(url)` and `paycheckKey(url)` (SHA-256 hex), per the rules above, with tests on the edge cases: case, default ports, query and fragment, trailing slash, root, `www.`.
2. `paycheckMatch(entries, url, ask?)`: the entry whose `hash` matches, or none; and when a `402` ask is known (network, `payTo`, amount), the local rules PayCheck listed:
    1. `verdict` is `avoid`;
    2. the asked `payTo` is in neither `quotes` nor `declaredPayTo` for that network (skipped when `payToMode` is `per_request`);
    3. the asked amount is above the highest price seen.
3. Network names normalized (`base` = `eip155:8453`), EVM lowercased, Solana exact.

### B. The hook: one more read at pay time

In `apps/hook/src/x402-at-pay.ts`, beside the feed read:

1. Only when a call names an http(s) URL, as today.
2. `GET /v1/range/{prefix}` with a **1.5 s** timeout, in parallel with the feed read, inside the existing 3 s bound. Cache each prefix's response 5 minutes in `~/.arp/`. On any failure, timeout or non-JSON, add nothing.
3. Respect PayCheck's limit: never more than one request per prefix per 5 minutes from one machine.
4. `ARP_PAYCHECK=off` turns it off; `ARP_X402=off` turns off both reads, as today.

### C. What the agent sees

1. ARP's sentence stays as it is. PayCheck gets **its own line**, starting with its name and what it is, never merged into ARP's counts:
    1. normal case: `PayCheck (independent paid tests): grade C, caution, delivery unverified, payee matches. https://lumierepaycheck.org/e?url=…`
    2. a rule fired: state the fact, attributed, e.g. `PayCheck: the payee asked for is not among the wallets PayCheck has seen or the seller has declared for this endpoint.` (wording confirmed by PayCheck on 2026-12-06: the rule also accepts `declaredPayTo`) Do not write "possible hijack": ARP states facts, never a verdict (ADR `0209`).
2. Show **nothing** when the endpoint is not in the range, or the verdict is `insufficient_data` or `free`.
3. With `caution`, always show the `delivery` value beside it, so it does not read as a warning.
4. Never a `permissionDecision`; nothing blocks or asks, as today.

### D. Notice, switch, docs

1. A one-line notice at install, and once on the first run after the update for existing installs: what PayCheck is, what leaves the machine (a 3-character prefix of a hash of the URL, nothing else), and how to turn it off (`ARP_PAYCHECK=off`).
2. Docs: `x402-feed.md` (the section "The hook reads it at pay time"), `what-arp-publishes.md` or the page that lists what leaves the machine, `apps/hook/README.md`, `install.md`, changelog. The sentence "the URL is matched on the machine and never sent" stays true; add the prefix, who receives it and why.
3. Say plainly that PayCheck's range responses are not signed, and that its per-test receipts are, on its own pages.
4. Before release, Maxime sends the docs wording on what leaves the machine to PayCheck, as agreed.

## Do not do in this task

1. Merge PayCheck's grade into ARP's counts, score, `SCORE_VERSION`, the feed or any line.
2. Block, delay past the bound, or ask the user anything at pay time.
3. Send anything to PayCheck other than the 3-character prefix: no full hash, URL, wallet, amount, agent id or header that identifies the user beyond the request itself.
4. Ship PayCheck's JavaScript client.
5. Use a PayCheck API key or a paid plan.

## Acceptance

1. Unit tests for `paycheckCanonical`, `paycheckKey` and `paycheckMatch`, from recorded responses, covering each rule, `per_request`, `base` vs `eip155:8453`, EVM case, Solana case, `insufficient_data`, `free`, not in range.
2. Hook tests: PayCheck down, slow (over 1.5 s), non-JSON, rate-limited (`429`): nothing added, ARP's sentence unchanged, total under the 3 s bound.
3. `ARP_PAYCHECK=off`: no request to PayCheck at all (asserted).
4. One live run against the real API on an endpoint PayCheck grades, with the exact request logged and the line the agent saw; and a check that only the prefix was sent.
5. Gates green, coverage threshold kept.
6. Docs and notice as in D.

## Decisions (Maxime, 2026-12-06)

1. **The install notice**, exactly: "ARP now also shows PayCheck's grade before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to lumierepaycheck.org. Turn it off with ARP_PAYCHECK=off."
2. **The link is always shown** with PayCheck's line, not only when a rule fires: it leads to PayCheck's signed receipts, so the grade can be checked rather than believed. It reveals the URL only to whoever opens it.
3. **PayCheck is shown even when ARP's feed holds records** for the endpoint, on its own line: two sources, what payers lived and what PayCheck tested.
