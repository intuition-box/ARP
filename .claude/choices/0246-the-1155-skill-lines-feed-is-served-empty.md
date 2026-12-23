# 0246 — The 1155 skill lines feed is served, empty, before any line exists

**Status:** Accepted
**Date:** 2026-12-23
**Triggered by:** `docs/tasks/216-skill-lines-1155-served.md`; the user's decision of 2026-12-23 (« Publier vide »)

## Context

ADR `0238` gave the skill lines feed a mainnet build (`--mainnet`, `apps/web/public/feeds/skill-lines-1155.json`) and
committed no file, since 1155 held no line. The x402 feed's 1155 file was committed and is served
(`/feeds/x402-outcomes-1155.json`, task 200). So an aggregator reading ARP on mainnet had a URL for paid calls and a 404
for skills, the side ARP puts forward.

## Decision

Commit the 1155 file, built with `--mainnet` on 2026-12-23: 0 skills, 0 lines, 0 skipped. nginx serves every file under
`/feeds/` (`try_files $uri =404`, CORS `*`), so committing it is the whole change. It is a dated snapshot like the
testnet file (ADR `0154`): a rebuild refreshes it, and `generated_at` says when it was read.

## Alternatives considered

- **Wait for the first line on 1155**: the user chose against it. A fixed URL lets an aggregator wire the feed once.

## Consequences

**Positive:**
- `/feeds/skill-lines-1155.json` answers once `main` is deployed, beside `x402-outcomes-1155.json`.

**Negative:**
- An empty file can be read as "nobody uses these skills". The schema doc says why it is empty and when it was read.

**Neutral (worth knowing):**
- Nothing rebuilds it automatically, as with the other feeds: a rebuild is `bun run scripts/build/build-skill-lines-feed.ts
  --mainnet`, which reads the hosted sponsor's kept requests (ADR `0244`).
