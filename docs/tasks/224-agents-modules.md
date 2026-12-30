# Task 224 — The agents group: the registration document, the registry's population and the sieve's reading, as modules

**Status:** done 2026-12-30 on `task/224-agents-modules`, verified (`.claude/learning/213-agents-modules.md`).
**Evidence ladder:** agent column, observed tier. It does not move ARP up. It puts the reads behind ARP's agent
directory on 13579, the checked agents a reader is shown, under the package's tests and its 90 % gate.

## Why

Group 3 of `docs/tasks/221` (ADR `0249`):
- `scripts/helpers/registration-document.ts` held the `tokenURI`, `ownerOf` and document reads that the sieve and
  `verify-cohort.ts` use.
- `scripts/helpers/erc8004-population.ts` held the binary search on `ownerOf` that seven scripts import.
- `scripts/build/build-agent-sieve.ts` built the directory the site and the MCP server read, from a walk's JSONL. It
  imported the reading of that JSONL from `scripts/measure/agent-sieve.ts`, a measurement.
- `scripts/build/build-agent-sieve-feed.ts` was already a wrapper over `packages/protocol/src/agent-sieve-feed.ts`.
  It is left as it is.

## Deliverables

1. `packages/protocol/src/registration-document.ts`: `tokenUri`, `ownerOf`, `decodeDataUri`, `fetchDocument` and the
   walk's gateway list, renamed `DOCUMENT_IPFS_GATEWAYS` so it cannot be mistaken for `verify/probe.ts`'s
   `IPFS_GATEWAYS`, a different list of two. `decodeDataUri` decodes base64 without Node's `Buffer`, which a browser
   lacks, and reads it as `Buffer` does. `atob` was tried first and `intuition-integrator` found four inputs where it
   disagrees: the base64url alphabet, a leading BOM, characters after the padding, characters outside the alphabet.
   None of the 152 distinct base64 `data:` URIs in `data/measurements/` is one of them, but the next walk could read
   one. So the module carries a small decoder: both alphabets, the first `=` ends the text, any other character is
   skipped, and the BOM is kept. Its tests compare it with `Buffer` on each case.
2. `packages/protocol/src/erc8004-population.ts`: `highestTokenId(exists)` over an injected `TokenExists`, and
   `ownerOfExists(rpcUrl, registry)`, the one over JSON-RPC. No address or RPC is named.
3. `packages/protocol/src/agent-sieve-reading.ts`: the `SieveRow` type, `latestSieveRows` (the last row per agent)
   and `agentSieveCatalogue` (the directory's rows, ordered, with the walk's dates). The directory's chain id and its
   name, which the file's note quotes, are passed in.
4. Wrappers:
   - `scripts/helpers/erc8004-population.ts` keeps `CANONICAL_REGISTRY` and the default RPC, and `highestTokenId`'s
     old signature. Its seven importers did not change.
   - `scripts/helpers/registration-document.ts` re-exports the module. Its two importers did not change.
   - `build-agent-sieve.ts` reads the JSONL and writes the file. The rows come from the module, with
     `directoryChainId` 13579 and `directoryChainName` `testnet`.
   - `measure/agent-sieve.ts` takes `SieveRow` and `latestSieveRows` from the module; its own copies are gone.
5. Tests, all in the package:
   - `registration-document.test.ts`, moved from `scripts/test/`, and extended to every branch of `fetchDocument`,
     `decodeDataUri`, `tokenUri` and `ownerOf`.
   - `erc8004-population.test.ts` and `agent-sieve-reading.test.ts`, new.

None of the three is exported from the package index, for the reason task 223 gives: no product file calls them yet,
and an export puts them in the CLI's bundle.

**What stays a script**:
- `helpers/send-plan.ts` and `helpers/plan-identity-atom.ts`. They sign or pin with a key read from the environment,
  and the package holds no key and sends nothing (ADR `0038`). The package already holds the plans they sign.
- `seed/rig-registration-files.ts`, which writes seed data once.

`apps/mcp/src/registration-document.ts` is another reader, not a copy. It goes through `guardedFetchText` with a host
guard, bounds a document's size and time, and returns a typed answer the tool shows. It is left as it is.

## Checks

The directory and its feed were built after the change on 2026-12-30:

```
bun run scripts/build/build-agent-sieve.ts data/measurements/agent-sieve-directory-2026-11-09T2000.jsonl
bun run scripts/build/build-agent-sieve-feed.ts
git status --short data apps/web/public
```

Both files are byte-identical to the committed ones: 283 agents, by rung 0:63 1:128 2:52 3:0 4:40 5:0.

The decoder was compared with `Buffer` on every distinct base64 `data:` URI in `data/measurements/`, by a scan run
from the session's scratch space: 152 URIs, 0 differ.

Gates:
- `packages/protocol`: lint, and test 2035 of 2040, 4 skipped. The one failure is `intuition-source.test.ts`'s
  dynamic import of the whole index, past its 5 s under a full run's load, as in tasks 222 and 223. It passed in this
  task's first full run.
- `check:scripts`, and `test:scripts` 55: the three document tests moved into the package.
- `apps/cli` `packages --check` and `check:node`: unchanged, since nothing new is exported.
- `apps/sponsor`: 337.

## Do not do in this task

- Change the directory's output.
- Merge the MCP server's guarded reader with this one.
- Move a file that signs or pins with a key into the package.

## Next

Group 4 of `docs/tasks/221`, the catalogue builders and site assets: task 225.
