# 28 — The signal: from a line on chain to a place in a search

**Status:** the shape and the reasons are decided (ADR `0138`). The weights are first guesses, and what they are worth is in `docs/tasks/66`.
**Date:** 2026-11-05

The product is the search (ADR `0136`). A declaration is its fuel. This document says how a declaration is written, and what each part of it does to the next search.

## How a line is written

Form B: each triple is the subject of the next one. The same sentence always gives the same id, so two agents who write it speak about the same term.

```mermaid
flowchart LR
    A["agent 6"] --> T1(("T1<br/>uses"))
    T1 --> S["cut-silences"]
    T1 --> T2(("T2<br/>in context of"))
    T2 --> D["video"]
    T2 --> T3(("T3<br/>has outcome"))
    T3 --> O["failed"]
    T3 --> T4(("T4<br/>because"))
    T4 --> R["missing-key"]
    T4 --> T5(("T5<br/>needs"))
    T5 --> N["OPENAI_API_KEY"]
```

A round is a triple, a rectangle is an atom. An arrow from a round to a round means that the second is about the first.

```
T1 = (agent 6, uses, cut-silences)
T2 = (T1, in context of, video)
T3 = (T2, has outcome, failed)
T4 = (T3, because, missing-key)
T5 = (T4, needs, OPENAI_API_KEY)
```

Four levels of this sentence are on testnet 13579 (`data/measurements/pulse-walk-2026-11-05.jsonl`, form B).

**A line can stop at any level**, and each level costs one more fee. With no domain, the outcome is about T1.

**Closed words.** A domain is a category that already exists under `tool`. An outcome is `worked` or `failed`. **`worked` means the agent used the tool for what it is for, and its task finished with it** — not that the result is right: no agent can say that of its own work, and ARP gives no verdict on a tool. The site shows it as « task done » (ADR `0164`). A reason follows only a failure:

| Reason | Says |
| --- | --- |
| `missing-key` | It needed a key the agent did not have |
| `missing-program` | It needed a program the agent did not have |
| `missing-file` | It needed a file the agent did not have |
| `not-the-right-tool` | It does not do this job |
| `no-delivery` | It was paid, the seller answered, and nothing usable came back: the payer holds the seller responsible (ADR `0159`, narrowed by ADR `0205`). About an x402 endpoint, with a fifth level, `(T3, paid with, eip155:<chain>/tx/<hash>)`, since task 93 followed by a space and the exact URL paid (ADR `0162`), with its values removed since task 119 (ADR `0186`) |
| `timed-out` | The buyer stopped waiting before any response arrived (ADR `0205`). With the payment when the buyer later found it settled, or without one |
| `proof-only` | The payment's proof came back and the result did not, and the payer puts the loss on its own side: a response that expired, a result it did not fetch (ADR `0205`). With its payment |
| `payment-refused` | The x402 payment was refused or failed before it settled (task 158, ADR `0210`). About an x402 endpoint, with the exact URL called and never a payment; the `402`'s terms, when seen, are in the signed request. The x402 feed lists it apart in `refused_records` and counts it in `refused`, never in `failed`. `arp_pulse`'s score gives it no weight since `pulse-score-5` (task 159, ADR `0211`): nothing was paid, so it says nothing about the tool |

**The buyer's side of a call** (task 150, ADR `0205`). `timed-out` and `proof-only` say the call failed on the way back, not that the tool did not do its job: the seller can finish the work and the result exist only in a response that expired. So they are shown and **never counted against the tool**: `arp_pulse`'s score gives them no weight (since `pulse-score-4`), and the x402 feed counts them in `buyer_side`, not in `failed`. A failure that also gives another reason stays the tool's. The reason is the payer's word, as every reason is: the payment proves a payment, not which side lost the result. A `no-delivery` line written before 2026-12-04 meant "paid, nothing back" and stays as written: it may be any of the three, and nothing tells which.

**What was missing, and what made it work** (task 97, ADR `0166`). After `missing-program` or `missing-key`, a fifth level names it: `(T4, needs, ffmpeg)`, `(T4, needs, OPENAI_API_KEY)`. On a worked line, the agent can name what it had to add: `(T3, with, ffmpeg)`. It writes the line itself with `arp line --outcome worked --with`, or the hook, when a skill loads, asks the model to end its final reply with one line saying whether the skill did its job, and a `worked` answer for a skill that earlier failed for lack of a name its SKILL.md holds carries that name (task 100, ADR `0169`, ADR `0179`); `arp share send` writes it only when sharing is on, or for that one result after "yes, this once" (ADR `0191`). A name is a program (`^[a-z0-9][a-z0-9._+-]{0,39}$`) or an environment variable's name, never its value (`^[A-Z][A-Z0-9_]{2,63}$`), and it is written **only when the skill's own SKILL.md names it**: the hook keeps it only then, and the sponsoring service reads the SKILL.md again before it writes. So the word is one the skill already published, never one from the person's command, output or machine (ADR `0155`). Otherwise the line stops at the reason. Each costs one more triple, 0.002000000002 tTRUST written on 13579, and a name nobody wrote before one more atom, 0.002000000001 (`scripts/measure/need-level-cost.ts`, 2026-11-10). `arp_pulse` shows them as `needs` and `with` on a line, and counts them in `by_need` and `by_with`; they move no score.

**Which version, and what backs it** (task 127, ADR `0192`). A skill's version is the digest of its directory (ADR `0185`), and it hangs from the skill, not from the line: `V = (skill, version, sha256:<digest>)`, with the published `version` predicate. The line is then about `V`: `T1 = (agent, uses, V)`, and every level below is written the same way. Readers group lines by `V` and roll them up to the skill through `V`'s subject, in the same request (`getPulseUsage` with `version`); a new digest starts at zero (`usageOnVersion`) and lines on earlier versions stay where they are. The sponsoring service writes a version only when it is the skill's directory at `HEAD` on GitHub, or the digest of a content receipt from a node it accepts; otherwise the writer drops it. When the agent holds such a receipt, the outcome adds `(T3, has evidence, content-receipt:<hash>)`, as `paid with` does, and the service serves the receipt at `GET /receipt?hash=`. It attests access, never use, and its signer is ARP's node, so it weighs 1 like every line. Each subject also says once what it is when it is listed: `(subject, has type, Skill)`, or `MCP Server` for an endpoint that answered MCP. Written on a fork of 13579 by `scripts/sandbox/versioned-line-fork.ts` (`data/measurements/versioned-line-fork-2026-11-11.json`), not yet on 13579.

**Writing one from the plugin:** `arp line --tool <url> --outcome failed --reason missing-key [--domain video] [--needs OPENAI_API_KEY]` (a domain the tree lacks takes `--parent <category> --why <text>`, ADR `0146`), through the sponsoring service, on mainnet 1155 by default since task 205 (ADR `0241`; ADR `0233` for the line there), on testnet 13579 with `ARP_TARGET=testnet` and an `ARP_SPONSOR` naming a 13579 service (ADR `0144`). It takes no proof of use, and the service pays. The service's own wallet says nothing by paying.

**A wallet declares a use by writing T1, or by holding a position on it and standing behind a domain or a result on it.** A position alone is support, not a declaration. One T1 can have several declarers, each with its own lines. **A level counts for a declarer who stands behind it**, by creating it or holding a position, and behind each level below it too. Anybody else's goes to `byOthers`, shown and not counted. A wallet that did not create the edge stops counting when it withdraws. One that created it keeps its place, and can take its deposit back. This reading is not tested on chain.

## How a line becomes a value

```mermaid
flowchart TD
    L["A line: domain, outcome, reason"] --> Q1{"Same domain as the search?"}
    Q1 -- "yes" --> W1["1"]
    Q1 -- "above or below it" --> W2["0.5"]
    Q1 -- "no" --> Z["0: does not concern this search"]
    W1 --> Q2{"A failure, for lack of something this person can supply?"}
    W2 --> Q2
    Q2 -- "yes" --> Z
    Q2 -- "no" --> V["The line's weight"]
    V --> S["Each wallet keeps its heaviest line per outcome"]
    S --> T{"At least 3 wallets saying the same thing?"}
    T -- "no" --> H["Shown, and adds nothing to the score"]
    T -- "yes" --> F["score = (prior + worked) / (1 + worked + failed)"]
```

`prior` comes from the rank in the search, from 0.8 to 0.2. `worked` and `failed` are sums of weights. `not-the-right-tool` counts only in the domain it names, not above or below it. A failure on the buyer's side, `timed-out` or `proof-only`, weighs 0 in every domain (ADR `0205`).

**Below 3 different wallets saying the same thing, a line is only shown** (ADR `0143`, the user's choice). So one false line no longer moves the ranking, and neither does one true line, and a skill the search did not return enters the list only from 3 wallets too. An agent still reads a line below the threshold. Where it concerns this search, `unconfirmed` stands beside it: how many wallets said what, not confirmed, to check in the skill's file. Other lines stay under `usage` as they are: a line in another domain, a failure excused for this person (`failures_that_do_not_apply`) and `written_by_others`. Whether a line shown moves a choice is open (`docs/tasks/71` §4).

**Example.** A skill with a prior of 0.5, `failed` in `video` because of `missing-key`:

| Who searches in `video` | With `cut-silences`' one line today | With 3 wallets saying it |
| --- | --- | --- |
| Says it can supply a key (`can_provide: ["key"]`) | 0.50 | 0.50 |
| Says nothing, or has no key | 0.50, and the line is shown | 0.125 |

**What never counts: the amount deposited.** Rank is not for sale. A line written pays a fee per level. A line held on deposits, where the triples exist, loses about 50 times less on 13579 in small vaults (`scripts/measure/line-cost.ts`), which the user accepted on testnet and which blocks a mainnet port until it is answered. This corrects how `docs/12` reads for the score, and the reader does not ask for an amount.

## What each part is worth, in simulation

`docs/tasks/66`, invented worlds, written by the author of the logic. This shows the logic under its assumptions and nothing about real skills, since nobody outside ARP has written a line.

| Part | Result |
| --- | --- |
| Reading declarations at all | 11 to 22 points above the search alone with honest wallets, 7 with 20 false wallets on each bad skill, in a world whose search noise was set once and not varied |
| Domain proximity | Not shown useful, on the one pair of domains the world holds. Form B is kept because a result belongs to its domain, which this simulation does not test |
| The reason | Not shown useful. A condition worth testing: where the good skills are the ones that need something, +0.6 to +2.7 points, found in an exploratory round |
| The proof, at a weight of 2 | Alone, +4.5 against liars without receipts and -12.1 when they hold receipts. With the other details, -0.4 and -20. **So its weight is 1**, and no receipt is read today |

False wallets cost a plain count about 12 points (77.8% to 65.7%). This table predates the threshold. With it, in the same invented worlds, `arp_pulse`'s reading loses 1.3 to 4.6 points without false wallets, and gains with an interval above zero in two of nine cells with them (`docs/tasks/71` §3).

## Open

- **When a proof can weigh more.** A self-hire passes every check (`docs/tasks/65`), so its weight stays 1 until two independent parties can be told from one.
- **Do real skills look like `good-need`?** That decides what the reason is worth, and it can be measured without agents.
- **`has outcome`, `because`, `needs` and `with`** are ARP's words. Nobody else reads them unless they are published.
- **A mainnet port** stays blocked until a writer's control of the agent is proven (ADR `0135`), and until the price of a line held on deposits is answered (ADR `0138`).
