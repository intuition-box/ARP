/**
 * Pin the canonical Thing for a tool URL, so its atom is readable rather than a bare id.
 *
 *   bun run scripts/seed/pin-tool.ts https://github.com/crytic/slither [more urls…]
 *
 * Signs nothing and creates no on-chain state. Pinning is content-addressed, so re-running is
 * idempotent: the same URL always yields the same document, the same CID and the same atom id —
 * which is the whole point of deriving the Thing from the URL (`declare/tool-thing.ts`).
 *
 * Nothing on chain needs this to create, declare or stake, but without it Intuition's indexer cannot
 * resolve `value.thing` from the CID and labels the atom `Unknown`; run after the fact, it repairs the
 * label (ADR `0213`). Same split as the identity atom's (ADR `0016`) — the plan needs no credential, the
 * readability does. The sponsoring service's `POST /pin-tool` does the same for anyone without a key.
 *
 * Exits non-zero if the API's serialisation disagrees with the local recipe, because a mismatch
 * means the bytes that got pinned are not the bytes the atom id derives from.
 */
import { pinThing } from '../helpers/intuition-pin.js';
import { requirePinAuth } from '../helpers/pin-env.js';
import {
  isToolUrl,
  normaliseToolUrl,
  toolAtomUri,
  toolThing,
} from '../../packages/protocol/src/declare/tool-thing.js';

const urls = process.argv.slice(2);
if (urls.length === 0) {
  console.error('usage: bun run scripts/seed/pin-tool.ts <tool-url> [more…]');
  process.exit(2);
}

// `requirePinAuth` reads the credential from the environment (ADR `0016`), header name resolved.
const auth = requirePinAuth();
let failed = 0;

for (const raw of urls) {
  if (!isToolUrl(raw)) {
    console.error(`${raw}\n  SKIP  not an http(s) URL, so no Thing can be derived from it`);
    failed += 1;
    continue;
  }
  const normalised = normaliseToolUrl(raw);
  const expected = toolAtomUri(normalised);
  const result = await pinThing(toolThing(normalised), auth);

  console.log(raw);
  if (raw !== normalised) console.log(`  normalised ${normalised}`);
  if (result.status !== 200 || result.uri === undefined) {
    console.log(`  FAIL  http=${result.status} ${result.body.slice(0, 200)}`);
    failed += 1;
    continue;
  }
  if (result.uri !== expected) {
    console.log(`  FAIL  pinned ${result.uri}\n        expected ${expected}`);
    failed += 1;
    continue;
  }
  console.log(`  ok    ${result.uri}`);
}

process.exit(failed === 0 ? 0 : 1);
