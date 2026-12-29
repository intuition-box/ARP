# 207 — The first line on 1155, and the feed that shows it

**Task:** `docs/tasks/218-first-line-1155.md`
**Completed:** 2026-12-29
**Commit:** uncommitted (branch `task/218-first-line-1155`, off `origin/dev` `f51134bb`)
**Verifier verdict:** PASS (second round)

## What shipped

- On chain, 1155: edge `0xff46…25c4` (`caip10:eip155:1155:0x28D9…F284` `uses` `write-better`) and level `0xe917…90e7` (`has outcome` `worked`), both created by the sponsor. They are the account's only triples, and the level is the edge's only one.
- `apps/web/public/feeds/skill-lines-1155.json` — 1 skill, 1 line, 0 skipped. The signer recovered from `signed_request` is the `writer`. A rebuild with `--mainnet` matches it apart from `generated_at`.
- `apps/web/public/docs/skill-lines-feed.md` — « Where it is » rewritten with `plannotator/write-better`. It says who wrote the line and that `wallets_outside_arp` counts it.
- `docs/27` row 26 and the `docs/34` feeds row — the 1155 feed as it is, each saying the line is ARP's agent's.
- `.claude/choices/0248-an-arp-agent-line-counts-as-a-person.md` — new.

## Surprises

- The first round failed on claims, not on chain. Only the feed's doc disclosed who wrote the line. `docs/27` and `docs/34` summarised « 1 skill, 1 line » while the feed's `wallets_outside_arp` said 1. Those are the two copies a reader looking for traction reads.
- The sponsor first refused with a GitHub 401, and replacing `GITHUB_TOKEN` on Coolify unblocked it (task file).
- `arp check` on 0.0.18 still says 2 wallets. The fix is task 219, which reaches the CLI only with the next release.

## Decisions made

- **ARP's working agent's real use counts as a person's line** — `arp_test` stays false, so `wallets_outside_arp` counts it. Every count names it as ARP's. ADR: `.claude/choices/0248-an-arp-agent-line-counts-as-a-person.md` (precedent ADR `0207`).

## Rules touched

- `.claude/rules/claims.md` — sufficient. Check 2 (an adjective the data contradicts: "outside") caught the undisclosed copies, and check 5 (grep every copy) closed them.

## Suggestions for future tasks

- When a line ARP's own agent wrote enters a count, put the disclosure in every summary of that count, not only in the feed's doc.
- `skill-lines-feed.md` does not define `wallets_outside_arp` in its field list. Define it the next time that doc is touched.

## Evidence ladder

**Which column and tier of the evidence ladder does this serve, and does it move ARP up it?**

Skill column, declared tier. It moves ARP up the ladder on 1155 from no declaration to one, signed by its writer and recoverable from the feed. It is not observed (nothing proves the use), and it is one wallet, ARP's own agent's.
