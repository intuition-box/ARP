/** Write `data/catalogue/skills-<chainId>.json` — the record of what ARP put on chain for the skills.
 *
 *      ARP_TARGET=testnet bun run scripts/seed/record-skills-catalogue.ts
 *
 *  Read-only against the **indexer**, so it costs nothing from the RPC's byte quota (ADR `0079`).
 *  Signs nothing.
 *
 *  ## Why a record at all, when the ids are re-derivable
 *
 *  Every id here is a pure function of a URL or a word (ADR `0077`, `0054`), so a reader can
 *  recompute the whole set with no credential and no network. That is the design and it is why this
 *  file is *not* a source of truth.
 *
 *  What is **not** re-derivable is which of them ARP actually wrote, when, at what price, and what
 *  it later withdrew. 203 tags were retired on 2026-10-29 because a keyword table ordered general
 *  before specific; nothing in the id scheme records that they were ever asserted. The chain does,
 *  and this file is the readable form of that.
 *
 *  `domain-tree-13579.json` and `registered-13579.json` are the same thing for earlier seeds.
 */
import {writeFileSync} from "node:fs";

import {getAddress} from "viem";

import measured from "../../data/measurements/skill-domains-2026-10-29.json";
import {createGraphqlTransport, defaultFetch} from "../../packages/graphql/src/index.ts";
import {readHeldTags} from "../../packages/protocol/src/skill-catalogue-reads.ts";
import {skillsRecord} from "../../packages/protocol/src/skill-catalogue-files.ts";
import {HAS_TAG} from "../../packages/protocol/src/sources/intuition/terms.js";

const TARGETS = {
    mainnet: {chainId: 1155, graphql: "https://mainnet.intuition.sh/v1/graphql"},
    testnet: {chainId: 13579, graphql: "https://testnet.intuition.sh/v1/graphql"},
} as const;

const targetName = (process.env["ARP_TARGET"] ?? "testnet") as keyof typeof TARGETS; // checked on the next line
const target = TARGETS[targetName];
if (target === undefined) {
    console.error(`ARP_TARGET must be one of ${Object.keys(TARGETS).join(", ")}`);
    process.exit(1);
}

const raw = process.env["ARP_DOMAIN_ATTESTOR"] ?? process.env["AGENT_ADDRESS"];
if (raw === undefined || !/^0x[0-9a-fA-F]{40}$/.test(raw)) {
    console.error("AGENT_ADDRESS (or ARP_DOMAIN_ATTESTOR) must be the 0x address holding the positions.");
    process.exit(1);
}
const attestor = getAddress(raw);

const transport = createGraphqlTransport({url: target.graphql, fetch: defaultFetch(), timeoutMs: 30_000});
const record = skillsRecord({
    rows: measured.rows,
    held: await readHeldTags(transport, attestor, HAS_TAG),
    chainId: target.chainId,
    attestor,
    recordedAt: new Date().toISOString(),
});

const path = `data/catalogue/skills-${target.chainId}.json`;
writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`);
console.log(`${record.counts.skills} skills · ${record.counts.tagged} tagged · ${record.counts.untagged} deliberately untagged`);
console.log(`written to ${path}`);

// A module, not a global script — see the note in scripts/measure/predicate-objects.ts.
export {};
