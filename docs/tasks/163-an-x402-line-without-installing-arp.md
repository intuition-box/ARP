# Task 163 — An x402 line without installing ARP

**Status:** complete 2026-12-06 on `task/163-x402-line-without-install` (from `origin/dev`; `17b33a3f`, `7155c5d5`, `7da3a85d`, `c671b196`).
`intuition-integrator` PASS (second round), `task-verifier` PASS (second round), post-mortem
`.claude/learning/151-an-x402-line-without-installing-arp.md`.
**Post-mortem:** `151`.
**ADR:** `0214`; amended by `0215` (B2, below).
**Amended 2026-12-06 (B2):** complete on `task/163-b2-wallet-subject` (`39ce7bf0`, `1df53b2b`), `intuition-integrator` FAIL then fixed, `task-verifier` PASS (second round), post-mortem `152`. the user, « B2: yes », with a condition. Nothing is minted any more; the line is about the buyer's own `caip10:` account. See [the amendment](#amendment-b2-the-buyers-own-account).
**Rules:** `code.md`, `security.md`, `portability.md`, `workflow.md`, `claims.md`.
**Required skills:** `arp-contributing`, `intuition`.

## Why

The user, 2026-12-06, on "a buyer who has just paid should be able to write its line in one gesture, without
registering an agent": « ça c'est intéressant, mais alors comment éviter les abus, ou alors on lui crée une identité
de notre côté ».

The x402 feed exists to tell the next buyer whether an endpoint delivered. Today it holds the lines of ARP's own
agents only. On testnet 13579, from 2026-11-11 to 2026-12-05, no wallet outside ARP wrote a
line. The measurement is `data/measurements/outside-lines-2026-12-05T1412.json`, taken 2026-12-05 at 14:12 UTC:
`outside: []`, `ours: 17`. The cost of entry is the likely cause, and it is all on ARP's side.

## What a buyer must do today

Read from `apps/sponsor/src/routes/` on `dev` at `29a3eee1`. The wallet acts on testnet 13579, where it holds
nothing:

1. Sign a mint-gas request (`/mint-gas`, ADR `0116`). The sponsor sends gas.
2. Send `register()` to ARP's `IdentityRegistry`, a transaction the wallet signs. It mints an ERC-8004 agent to
   `msg.sender`.
3. Ask `/identity`. The sponsor creates the agent's atoms.
4. Send `approve(sponsor, DEPOSIT)` to the MultiVault, a transaction the wallet signs. Only the wallet can grant it
   (`packages/protocol/src/sponsor/approval.ts`). Without it the sponsor cannot deposit in the wallet's name, and
   `/line` answers 409 with the approval to sign.
5. Sign the line request (EIP-712, version 6) with the payment, the URL paid and the terms, and send it to
   `/line`.

That is two transactions on a chain the buyer has never used, two signed messages, and in practice ARP's CLI or MCP
server to put them together. The payment check that comes after does not change in either design below: the payer
is read from the transfer on Base, the transfer must pay the signed `payTo` at least the signed price, and one
payment is spent once (ADR `0159`, `0189`).

## The constraint that decides the design

The feed keeps a record only when **a wallet other than ARP's stands behind every level** of the line
(`packages/protocol/src/x402-feed.ts`, `writers` in the record builder; ADR `0159` point 6). "Stands behind" means
the wallet holds shares on each level. Shares in the buyer's name need step 4, a transaction the buyer signs on
13579. So a line in one gesture is not possible under the feed's present rule. Either the gesture is longer, or
the rule changes.

## Two designs

### A. One command, every step automated

`npx @arp-protocol/cli x402-line --tx 0x… --url … --outcome worked` with the paying key. The command does steps 1
to 5 itself, with gas from the sponsor. Nothing changes in the protocol, the sponsor or the feed.

- For: no rule changes, and the buyer owns its position as every writer does today.
- Against: it needs the paying key on the machine and a shell. A hosted or smart wallet (a contract account on Base)
  has no code on 13579, so it cannot send steps 2 and 4. Most x402 buyers that are not a local agent are excluded.
  It is still "install something", only shorter.

### B. One signature, ARP writes the rest (recommended)

The buyer signs **one** EIP-712 message: the present line request, version 6, unchanged in its fields. It sends no
transaction and needs no chain switch, so a browser wallet can sign it on a page of the site, and an agent can sign
it with a `curl`. The sponsor then:

- checks the payment exactly as today, with the signer as the only accepted payer;
- gives the wallet an identity it does not have to create (below);
- writes the line, the deposits on each level in the **sponsor's** name;
- keeps the signed request and serves it at `GET /line-request` (ADR `0188`), as for every x402 line today.

The feed's rule changes for this case only: a level that ARP alone stands behind is kept when the signed request
kept beside it recovers to the payer of the payment it names. The signature is then what stands behind the line,
and the feed says which kind each record is (`backed_by: "position" | "signature"`).

- For: one gesture, and it works for any wallet that can sign a message. It removes the onboarding cost, which is
  the measured barrier.
- Against: it changes ADR `0159` point 6, and a signed-only line has no position of its own. On testnet the
  sponsor already pays every deposit, so the difference is whose name the shares carry, not who pays. Smart wallets
  need the signature checked through ERC-1271 on Base, a read the sponsor does not make today. The first version
  can refuse them with a clear `rule`.

### The identity in design B

A line is a claim about an identity (ADR `0032`). Two ways to give the wallet one:

- **B1. The sponsor mints an ERC-8004 agent for it on ARP's testnet registry and transfers it to the wallet**
  (ERC-721 `transferFrom`; `register()` mints to `msg.sender`). The line's subject is then an agent atom, which
  every reader of the partner guide sees. It costs one mint and the identity atoms per new buyer, inside the same
  caps as `/mint-gas`.
- **B2. The subject is the wallet's CAIP-10 account atom.** No mint. The x402 feed reads it, because it keys on the
  payer. Readers that follow `docs/07` do not see it, which is the reason ADR `0032` rejected that subject for
  `uses`.

Recommended: **B1.** It keeps ADR `0032`, and the buyer gets an agent it can use later with the CLI or the MCP
server, with nothing to migrate.

## Abuse

The payment is the gate in both designs. These hold today and do not change:

- **No payment, no line.** A line about an endpoint needs a transfer on Base from the signer, to the signed `payTo`,
  of at least the signed price. A hundred false lines cost a hundred payments, paid to the seller they attack.
- **One payment, one line.** The sponsor's ledger key is the payment.
- **A refused payment** (`payment-refused`, ADR `0210`) is the one line without a payment. It stays checked against
  the probe's reading or a live read of the URL, and stays one per agent, endpoint and domain. In design B a new
  wallet is a new agent, so this line needs its own daily cap per endpoint.

The one abuse the payment does not stop is **a seller that rates itself**: it pays its own endpoint from other
wallets and writes `worked`. What answers it:

- the feed already counts distinct payers, and ARP's ranking counts an outcome only once 3 distinct wallets say it
  (ADR `0143`);
- the feed can mark a record whose payer is the `payTo` itself, which today is only refused as "to someone else";
- the reader's own trusted set decides the weight (relative reputation, 2026-11-11). A thousand wallets nobody
  trusts weigh nothing for a reader who trusts none of them.

A wallet funded by the `payTo` just before it pays is a stronger signal. Reading it means tracing funding on Base,
which is out of scope here.

## Not in this task

- Mainnet. Every write stays on testnet 13579 (ADR `0092`, `0159` point 7).
- Lines about a skill. Only an x402 line has a payment to stand on.
- A page on the site for signing. Design B makes one possible; it is a separate task once the route exists.

## Decision asked of the user

1. A or B?
2. If B, B1 or B2 for the identity?
3. In design B, may the feed keep a record backed by a signature alone, marked apart from one backed by a position?

**Answered 2026-12-06: « b1 ».** Design B with B1; question 3 comes with B, so yes. ADR `0214`.

## Build

1. `packages/protocol/src/sponsor/line.ts`: a buyer's request, `agentRegistry` and `agentId` both `""`, valid only
   beside a payment (`isBuyerLineRequest`). Still version 6.
2. `packages/protocol/src/sponsor/limits.ts`: the ledger kind `buyer-agent` and `checkBuyerAgentLimits`, one agent
   per address, counted by address with mint gas against `newAgentsPerDay`.
3. `apps/sponsor/src/buyer-registrar.ts`: `register()` and `transferFrom` on ARP's registry at the deployment
   record's address, the agent's id read from its `Registered` log. Wired in `main.ts`, off with `SPONSOR_BUYERS=off`.
4. `apps/sponsor/src/routes/buyer-agent.ts` and `/line`: after the payment and its terms check, the buyer gets its
   agent (found again in the ledger, or minted, handed over and given its identity atoms), the line is about it, the
   positions are the service's, and the answer names the agent.
5. `packages/protocol/src/x402-feed.ts`: `backed_by` on every record; the chain rebuild keeps a line no outside
   wallet stands behind only as a buyer's signed line. Schema stays 7 (ADR `0214` point 6).
6. Docs: `skills/arp/SKILL.md` (a buyer with nothing installed), `apps/web/public/docs/x402-feed.md` (`backed_by`, A
   buyer's line), `docs/34` (the field), `apps/sponsor/README.md`, `CLAUDE.md`'s map, `security.md`, ADR `0094` and
   `0159` headers.

## Gates

- `packages/protocol`: `bun run test`, 1812 pass, coverage over the thresholds; `bun run lint` clean.
- `apps/sponsor`: `bun run test`, 292 pass (seven buyer tests in `service.test.ts`, three in `buyer-registrar.test.ts`);
  `bun run lint` clean.
- `apps/web`: `tsc -b` clean, `bun run test` 1522 pass. `apps/hook` 229, `apps/mcp` 706, `apps/cli` 113 pass;
  `check:node` PASS; `packages --check` matches; `check:scripts` exit 0.
- Not run against the chain: the registrar's two calls are tested over a fake chain and the recorded log shape. The
  hosted sponsor must list ARP's registry in `SPONSOR_REGISTRIES` and hold `INTUITION_PIN_API_KEY` for it to turn on.

## Known limit, left for a decision

_Under B1. For what changed under B2, see [the amendment](#amendment-b2-the-buyers-own-account)._

The x402 feed is the only reader that attributes a buyer's line to the buyer. ARP's other readers leave the payers'
positions out, and a buyer's line has no other: the pulse counts it in `agents` but not in `wallets` and shows its
outcome in `written_by_others` under the sponsor's address (`packages/protocol/src/pulse-usage.ts`,
`apps/web/src/pages/PulsePage.tsx`), and the agent page and `getWalletLineAgents` do not name the buyer. Found by
`intuition-integrator` on 2026-12-06. Changing those readers is outside this task.

## Amendment: B2, the buyer's own account

The user, 2026-12-06, after B1 shipped: « un wallet qui a payé peut aller farmer une identité 8004 et l'assigner à
un agent ? c'est inutile non ? », then « B2: yes. Condition: the docs say B2 lines are not visible to a reader
following the 8004 partner guide, and the design keeps a way to join them later when the buyer sets that wallet as an
8004 agent's agentWallet. » ADR `0215`.

What changed, on `task/163-b2-wallet-subject` from `origin/dev` at `8aad9830`:

1. `/line` writes a buyer's line about `caip10:<network paid on>:<payer, checksummed>` (`buyerSubjectLabel`),
   creating that atom first among the calls when it is missing. The answer names `subject.atomId` and
   `subject.label`, no agent.
2. Removed: `apps/sponsor/src/buyer-registrar.ts`, `apps/sponsor/src/routes/buyer-agent.ts`, their test,
   `buyerPrecheck` (nothing is spent before the lock any more), the `buyer-agent` ledger kind and
   `checkBuyerAgentLimits`. The sponsor calls the MultiVault and nothing else again. `buyers` is a boolean,
   `SPONSOR_BUYERS=off` still refuses, and the hosted service needs no new configuration for it.
3. The feed keeps a signature-only line when its subject is exactly `buyerSubjectLabel(network paid on, payer)`
   (`buyerOfSubjectLabel`), instead of reading the owner of an agent.
4. The condition, in the docs: `apps/web/public/docs/x402-feed.md` "A buyer's line", `skills/arp/SKILL.md` and
   `docs/34` say the line is invisible to a reader that starts from an ERC-8004 agent, and how to join it: read the
   agent's `agentWallet`, build the same label, find the lines. The join needs no write.

The known limit above changes in one respect. The pulse still shows the line in `written_by_others` under the
sponsor's address, as its only position is the sponsor's; the subject it counts in `agents` is now the buyer's
`caip10:` atom, whose label is the buyer's address, instead of an agent ARP minted.

Gates on the amendment: `packages/protocol` `bun run test` (1812 pass, coverage lines 98.61%, branches 91.73%),
`apps/sponsor` `bun test` (283 pass) and `tsc --noEmit`, root `bun run check`, `bun run test:scripts` (58 pass).

