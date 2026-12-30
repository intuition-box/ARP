/** Build the skill lines feed from testnet 13579 (task 102, ADR `0171`), or with `--mainnet` from 1155 (task 201, ADR `0238`).
 *  Holds no key; reads only.
 *
 *      bun run scripts/build/build-skill-lines-feed.ts [--out apps/web/public/feeds/skill-lines.json]
 *      bun run scripts/build/build-skill-lines-feed.ts --mainnet [--out apps/web/public/feeds/skill-lines-1155.json]
 *
 *  Reads every `(agent, uses, tool)` edge on Intuition testnet 13579 whose tool is a skill
 *  (`github.com/<owner>/<repo>?skill=<name>`), then each line on it the way `arp_pulse` reads it
 *  (`getPulseUsage`): domain, outcome, reasons, `needs` and `with`. A domain must be a node of ARP's tree
 *  as read from the chain now, or it is written `null`. Schema: `/docs/skill-lines-feed`.
 *
 *  A line the sponsoring service wrote about a wallet's own `caip10:` account, after that wallet signed it, is the
 *  wallet's, as `arp_pulse` reads it (ADR `0215`, `0232`): its `writer` is the address and `account` the label. On
 *  1155 every line from ARP's clients is one (ADR `0233`). On 1155 ARP's tree holds the domains lines have named, each
 *  written there on demand (ADR `0240`); a domain outside it is written `null` and counted.
 *
 *  Such a line is listed only beside the request its account signed, read back from the sponsoring service's
 *  `GET /line-request?line=<outcome level>` and checked here, and carried as `signed_request` (task 213, ADR `0244`).
 *  The service is `ARP_SPONSOR`, or with `--mainnet` the one 1155's record names; with neither, no account line is listed.
 *
 *  The file is a dated snapshot (ADR `0154`): rerun it to refresh. A failed read writes nothing.
 */
import {mkdirSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";

import {createGraphqlTransport, defaultFetch} from "../../packages/graphql/src/index.ts";
import {stringToHex, type Hex} from "viem";

import mainnetRecord from "../../data/deployments/1155.json";
import testnetRecord from "../../data/deployments/13579.json";
import testIdentities from "../../apps/web/src/data/arp-test-identities.json";
import {ARP_DOMAIN_ATTESTORS} from "../../packages/protocol/src/arp/attestors.ts";
import {x402FeedDeployment} from "../../packages/protocol/src/arp/x402-feed-deployment.ts";
import {multiVaultReads} from "../../packages/protocol/src/declare/multivault.ts";
import {BECAUSE_LABEL, HAS_OUTCOME_LABEL} from "../../packages/protocol/src/declare/usage-context.ts";
import {NEEDS_LABEL, WITH_LABEL} from "../../packages/protocol/src/declare/line-need.ts";
import {readSkillLinesFeed} from "../../packages/protocol/src/skill-lines-read.ts";
import {sponsorLineRequests} from "../../packages/protocol/src/x402-feed-sources.ts";

const mainnet = process.argv.includes("--mainnet");
const at = process.argv.indexOf("--out");
const out = at === -1 ? `apps/web/public/feeds/skill-lines${mainnet ? "-1155" : ""}.json` : (process.argv[at + 1] ?? "");
if (out === "") {
    console.error("--out takes a path");
    process.exit(1);
}

// The same deployment fields the x402 feed reads: the chain, its MultiVault, its `in context of`, and ARP's payers there.
const deployment = x402FeedDeployment(mainnet ? "mainnet" : "main", {testnet: testnetRecord, mainnet: mainnetRecord});
const graphqlUrl = deployment.chain.graphqlUrl;
const reads = multiVaultReads({address: deployment.multiVault as Hex, chainId: deployment.chain.chainId, rpcUrl: deployment.chain.rpcUrl}); // an address in this repo's record
const [hasOutcome, because, needs, withAtom] = await Promise.all(
    [HAS_OUTCOME_LABEL, BECAUSE_LABEL, NEEDS_LABEL, WITH_LABEL].map((label) => reads.atomId(stringToHex(label))),
);

// ADR `0244`: an account line's request, by its outcome level, where the service keeps it.
const sponsor = (process.env["ARP_SPONSOR"] ?? deployment.defaultSponsorUrl).trim().replace(/\/+$/, "");
const feed = await readSkillLinesFeed({
    transport: createGraphqlTransport({url: graphqlUrl, fetch: defaultFetch(), timeoutMs: 20_000}),
    graphqlUrl,
    chainId: deployment.chain.chainId,
    inContextOf: deployment.inContextOf,
    predicates: {hasOutcome, because, needs, with: withAtom},
    // 1155 has no deployer of ARP's: its sponsor is the one payer there.
    payers: deployment.payers,
    testWallets: testIdentities.addresses.map((row) => row.address),
    // Agent 12 is shown (ADR `0207`): its lines are the user's own use, not ARP's rehearsal.
    testAgents: {chainId: testIdentities.chainId, from: testIdentities.agents.from, to: testIdentities.agents.to, shown: testIdentities.agents.shown},
    attestors: ARP_DOMAIN_ATTESTORS,
    ...(sponsor === "" ? {} : {lineRequest: sponsorLineRequests(sponsor).readRefused}),
    generatedAt: new Date().toISOString(),
});

mkdirSync(dirname(out), {recursive: true});
writeFileSync(out, `${JSON.stringify(feed, null, 1)}\n`);
const lines = feed.skills.reduce((sum, skill) => sum + skill.lines.length, 0);
const outside = feed.skills.reduce((sum, skill) => sum + skill.lines.filter((line) => !line.arp_test).length, 0);
console.log(`${feed.skills.length} skills, ${lines} lines (${outside} not ARP's tests), ${feed.skipped.count} skipped, truncated ${feed.truncated}: ${out}`);
