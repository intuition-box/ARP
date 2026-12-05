/** Every line written on testnet 13579 since a date by a wallet that is neither ARP's nor the user's own (task 152).
 *  Holds no key; reads only.
 *
 *      bun run scripts/measure/outside-lines.ts [--since 2026-11-11]
 *
 *  A line is a `uses` edge, an `in context of` on a `uses` edge, or a `has outcome` (`docs/28`); the reason, need and
 *  `with` levels hang under a `has outcome` and are not counted apart. A line sponsored by ARP is created by the
 *  sponsor and held by the agent (ADR `0144`), so the wallets of a line are its creator and every holder, and the
 *  agent is the `uses` edge's subject.
 *
 *  ARP's and the user's own, all read here, none typed by hand but the list in `scripts/helpers/line-writers.ts`:
 *  - ARP's three wallets (`OURS`: the operator key, which is the user's own, the deployer and the hosted sponsor);
 *  - every address in `apps/web/src/data/arp-test-identities.json` (owners of ARP's test agents);
 *  - for each test agent, its owner and its `agentWallet` read on ARP's registry now: agent 12's is
 *    `0x56BC…ec42`, the key the x402 end-to-end run signed with (`docs/tasks/91`).
 *  A line is outside when one of its wallets is none of these, or its agent is not one of ARP's test agents. Agents
 *  minted after the list's last id are printed with their owner, so a new identity of ours is seen and not counted
 *  as a stranger silently.
 *
 *  Deposits on a line since the date are read too: a wallet can stand behind a line written earlier.
 *
 *  The output is written to `data/measurements/outside-lines-<at>.json` (ADR `0064`).
 */
import {writeFileSync} from "node:fs";

import {createPublicClient, defineChain, getAddress, http, parseAbi, type Hex} from "viem";

import deployment from "../../data/deployments/13579.json";
import testIdentities from "../../apps/web/src/data/arp-test-identities.json";
import {graphql, hasOutcomeAtom, OURS, USES} from "../helpers/line-writers.ts";

const sinceAt = process.argv.indexOf("--since");
const since = new Date(`${sinceAt === -1 ? "2026-11-11" : (process.argv[sinceAt + 1] ?? "")}T00:00:00Z`);
if (Number.isNaN(since.getTime())) {
    console.error("--since takes a date, YYYY-MM-DD");
    process.exit(1);
}

const chain = defineChain({
    id: deployment.chain.chainId,
    name: deployment.chain.name,
    nativeCurrency: deployment.chain.nativeCurrency,
    rpcUrls: {default: {http: [deployment.chain.rpcUrl]}},
});
const client = createPublicClient({chain, transport: http(deployment.chain.rpcUrl)});
const registry = testIdentities.registry as Hex; // the registry the list was read on, `identityRegistry` in the deployment record
const REGISTRY_ABI = parseAbi([
    "function totalAgents() view returns (uint256)",
    "function ownerOf(uint256) view returns (address)",
    "function getAgentWallet(uint256) view returns (address)",
]);

const total = Number(await client.readContract({address: registry, abi: REGISTRY_ABI, functionName: "totalAgents"}));
const agents: {id: number; owner: string; wallet: string | null; ours: boolean}[] = [];
for (let id = 1; id <= total; id += 1) {
    const [owner, wallet] = await Promise.all([
        client.readContract({address: registry, abi: REGISTRY_ABI, functionName: "ownerOf", args: [BigInt(id)]}),
        client.readContract({address: registry, abi: REGISTRY_ABI, functionName: "getAgentWallet", args: [BigInt(id)]}),
    ]);
    // The whole range, `agents.shown` included: agent 12 is shown on the site, never counted as a stranger (ADR `0207`).
    const isTest = id >= testIdentities.agents.from && id <= testIdentities.agents.to;
    agents.push({id, owner, wallet: /^0x0{40}$/i.test(wallet) ? null : wallet, ours: isTest});
}

const known = new Map<string, string>();
const mark = (address: string, role: string) => {
    const key = address.toLowerCase();
    if (!known.has(key)) known.set(key, role);
};
for (const wallet of OURS) mark(wallet, "ARP's wallets (scripts/helpers/line-writers.ts)");
for (const row of testIdentities.addresses) mark(row.address, row.role);
for (const agent of agents.filter((row) => row.ours)) {
    mark(agent.owner, `owner of test agent ${agent.id}`);
    if (agent.wallet !== null) mark(agent.wallet, `agentWallet of test agent ${agent.id}`);
}

const hasOutcome = await hasOutcomeAtom();
const inContextOf = deployment.arp.endpointBinding.inContextOf;
const PAGE = 250;
type Row = {
    term_id: string;
    created_at: string;
    transaction_hash: string;
    creator_id: string;
    predicate_id: string;
    subject: {label: string | null} | null;
    object: {label: string | null} | null;
    subject_term: {triple: {predicate_id: string; subject: {label: string | null} | null; object: {label: string | null} | null; subject_term: {triple: {predicate_id: string; subject: {label: string | null} | null; object: {label: string | null} | null} | null} | null} | null} | null;
    positions: {account_id: string}[];
};
const rows: Row[] = [];
for (let offset = 0; ; offset += PAGE) {
    const page = await graphql<{triples: Row[]}>(
        `query($p: [String!]!, $t: timestamptz!, $l: Int!, $o: Int!) { triples(where: {predicate_id: {_in: $p}, created_at: {_gte: $t}}, order_by: [{created_at: asc}, {term_id: asc}], limit: $l, offset: $o) {
            term_id created_at transaction_hash creator_id predicate_id subject { label } object { label }
            subject_term { triple { predicate_id subject { label } object { label } subject_term { triple { predicate_id subject { label } object { label } } } } }
            positions(where: {shares: {_gt: "0"}}) { account_id }
        } }`,
        {p: [USES, inContextOf, hasOutcome], t: since.toISOString(), l: PAGE, o: offset},
    ).then((data) => data.triples);
    rows.push(...page);
    if (page.length < PAGE) break;
}

const AGENT = /^Agent ([0-9]+):([0-9]+)$/;
const testAgent = (label: string | null) => {
    const match = label === null ? null : AGENT.exec(label);
    return match !== null && Number(match[1]) === testIdentities.chainId && Number(match[2]) >= testIdentities.agents.from && Number(match[2]) <= testIdentities.agents.to;
};

const lines = rows.flatMap((row) => {
    const parent = row.subject_term?.triple ?? null;
    let level: "uses" | "in context of" | "has outcome";
    let uses: {subject: {label: string | null} | null; object: {label: string | null} | null} | null;
    if (row.predicate_id === USES) {
        level = "uses";
        uses = row;
    } else if (row.predicate_id === inContextOf) {
        if (parent?.predicate_id !== USES) return []; // an endpoint binding, not a line
        level = "in context of";
        uses = parent;
    } else {
        level = "has outcome";
        uses = parent?.predicate_id === USES ? parent : parent?.subject_term?.triple?.predicate_id === USES ? parent.subject_term.triple : null;
    }
    const agent = uses?.subject?.label ?? null;
    const wallets = [...new Set([row.creator_id, ...row.positions.map((position) => position.account_id)].map((address) => getAddress(address)))];
    const strangers = wallets.filter((wallet) => !known.has(wallet.toLowerCase()));
    return [{
        termId: row.term_id,
        level,
        at: row.created_at,
        transaction: row.transaction_hash,
        agent,
        tool: uses?.object?.label ?? null,
        value: level === "uses" ? null : (row.object?.label ?? null),
        creator: getAddress(row.creator_id),
        wallets: wallets.map((wallet) => ({wallet, ours: known.get(wallet.toLowerCase()) ?? null})),
        outside: strangers.length > 0 || !testAgent(agent),
    }];
});

// A wallet can also stand behind a line written earlier, by a deposit on it: every deposit since the date on a
// triple of the three predicates, by a sender or for a receiver that is none of ours.
const deposits: {sender_id: string; receiver_id: string; term_id: string; created_at: string}[] = [];
for (let offset = 0; ; offset += PAGE) {
    const page = await graphql<{deposits: typeof deposits}>(
        `query($p: [String!]!, $t: timestamptz!, $l: Int!, $o: Int!) { deposits(where: {created_at: {_gte: $t}, term: {triple: {predicate_id: {_in: $p}}}}, order_by: [{created_at: asc}, {id: asc}], limit: $l, offset: $o) { sender_id receiver_id term_id created_at } }`,
        {p: [USES, inContextOf, hasOutcome], t: since.toISOString(), l: PAGE, o: offset},
    ).then((data) => data.deposits);
    deposits.push(...page);
    if (page.length < PAGE) break;
}
const outsideDeposits = deposits.filter((row) => !known.has(row.sender_id.toLowerCase()) || !known.has(row.receiver_id.toLowerCase()));

const outside = lines.filter((line) => line.outside);
const at = new Date().toISOString();
const result = {
    at,
    chain: deployment.chain.chainId,
    since: since.toISOString(),
    registry,
    agents: {total, testRange: {from: testIdentities.agents.from, to: testIdentities.agents.to}, after: agents.filter((row) => !row.ours)},
    treatedAsOurs: [...known].map(([wallet, role]) => ({wallet: getAddress(wallet), role})),
    lines: {total: lines.length, byLevel: Object.fromEntries(["uses", "in context of", "has outcome"].map((level) => [level, lines.filter((line) => line.level === level).length])), outside: outside.length},
    outside,
    deposits: {total: deposits.length, outside: outsideDeposits},
    ours: lines.filter((line) => !line.outside).map(({termId, level, at: written, agent, tool, value}) => ({termId, level, at: written, agent, tool, value})),
};
console.log(JSON.stringify({...result, treatedAsOurs: result.treatedAsOurs.length}, null, 1));
const day = since.toISOString().slice(0, 10);
console.log(outside.length === 0 ? `No line since ${day} by a wallet outside ARP's and the user's own.` : `${outside.length} line(s) since ${day} outside ARP's and the user's own wallets.`);
console.log(`${outsideDeposits.length} of ${deposits.length} deposits on a line since ${day} by or for a wallet outside them.`);
writeFileSync(`data/measurements/outside-lines-${at.slice(0, 16).replace(":", "")}.json`, `${JSON.stringify(result, null, 1)}\n`);
