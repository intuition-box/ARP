# 0251 — `/x402` shows the x402 list's most called endpoints, their payees read in advance

**Status:** Accepted. Amends ADR `0223` on where the observed record is served and when the chain is read, and ADR `0222` on its drift check that a third party's list "moves no order": here the list chooses and orders the 25 endpoints `/x402` shows.
**Date:** 2026-12-31
**Triggered by:** `docs/tasks/230-x402-list.md`. Maxime, 2026-12-31: « ok mais rien ne me permet de voir quoi que ce soit dans le front ? », then « ok go sur la liste /x402 ».

## Context

ADR `0223` serves the observed record on `GET /x402/endpoint` only, and reads a payee's chain the first time someone
asks about it. The site's `/x402` lists only the endpoints of ARP's x402 outcomes feed, which held no record on 1155
on 2026-12-31. So `/x402` showed « No endpoint yet », with no link and no field, and the observed card was reachable only
by typing an endpoint's URL into the address bar.

Other networks were the alternative. `scripts/measure/x402-networks.ts` read the list on 2026-12-31 at 08:50 UTC
(`data/measurements/x402-networks-2026-12-31T0850.json`). Of its 58,282 resources, 194 accept neither spelling of Base,
and they carry 26,785 of its 6,109,071 30-day calls. Among those 194, 92 resources with 26,413 calls accept Solana
mainnet, which would need a reader of its own; 91 with 303 calls accept `eip155:84532` and 3 with 26 accept
`base-sepolia`, two spellings of the Base Sepolia testnet. A resource can accept several networks, so these rows overlap.
A new network would add little coverage, and nothing anyone could see.

## Decision

- **`GET /x402/listed`** on the sponsoring service serves the list's 25 most called resources that name a payee on
  Base in USDC. They are ordered by the list's own `calls_30d`, ties by URL, and a resource with no calls is left out.
  Each row carries the payee's `chain` read, the same read as `GET /x402/endpoint`.
- **The advance read.** The top 25 are computed once per read of the list. Their payees are queued after each read of
  the list, and checked every hour for a read older than the 6-hour TTL, so a row usually has its figure when first
  asked. The queue, its cap of 50, and
  the rule that only payees the list or the feed names are read, are ADR `0223`'s.
- **`/x402` on the site** has three parts:
  - a field that opens any endpoint's page from its URL;
  - ARP's own records, under « Paid through ARP »;
  - the 25 rows as a table, the list's figures in two columns and the chain's in two more, never summed. A `Hint`
    says which is which.
- The site forwards `/x402/listed` to the service, as it does `/x402/endpoint` and `/x402/payee`.

## Alternatives considered

- **Other networks first.** Rejected for now, on the measurement above.
- **Order by ARP's chain read.** Rejected: rows still being read would move, and the order would be an ARP ranking of
  endpoints. ADR `0222` keeps the observed record from ordering anything ARP ranks; this ADR lets the list order one
  table, its own top, stated as the list's, and nothing else: no search, feed or score reads it.
- **Every listed endpoint, read on demand.** Rejected: 58,282 resources on 2026-12-31 (the measurement above), against a queue of 50.

## Consequences

- After a list read, 25 payees at most are queued, each read up to about 30 s (ADR `0250`). On a cold start the
  table fills over several minutes.
- The table is the list's ranking, and anyone can list a resource with any `payTo` (ADR `0223`). A row is the list's
  claim beside a chain read, not an ARP judgement of the endpoint.
- The observed record is now on three routes, not one. The feed file and its schema are still unchanged.
