/**
 * The skill lines feed, read from the chain (task 222's group 2, task 223, ADR `0249`). Moved from
 * `scripts/build/build-skill-lines-feed.ts`, so the feed's reads are tested and the sponsoring service can build the
 * same feed. `buildSkillLinesFeed` shapes what is read here; this reads it. No chain is named: the caller passes the
 * transport, the predicates and its deployment's fields.
 */
import {isRecord, readRecord, readString, type GraphqlTransport} from "@arp-protocol/graphql";

import {skillRefFromUrl} from "./content-path.js";
import {readDomainTree} from "./domains.js";
import {getPulseUsage, readThingUrl, type PulseUsage} from "./pulse-usage.js";
import {readAccountLineRequests} from "./skill-line-requests.js";
import {buildSkillLinesFeed, type SkillLinesFeed, type SkillLinesInput} from "./skill-lines-feed.js";
import {buyerOfSubjectLabel} from "./sponsor/line.js";
import {HAS_TAG, IS_A_SUB_DOMAIN_OF, USES, VERSION} from "./sources/intuition/terms.js";

const PAGE = 250;
/** Small batches, so no read reaches the index's 250-row ceiling unseen (`getPulseUsage` flags it anyway). */
const USAGE_BATCH = 20;

/**
 * A versioned line's object is `(skill, version, sha256:<digest>)`, a triple the index gives as `object: null`: its
 * subject is the skill (ADR `0192`), or a skill whose every line names a version would never be found (task 201).
 */
const USES_EDGES = `query($p: String!, $l: Int!, $o: Int!) { triples(where: {predicate_id: {_eq: $p}}, order_by: {term_id: asc}, limit: $l, offset: $o) { object { term_id label data } object_term { triple { predicate_id subject { term_id label data } } } } }`;

/**
 * Every skill that a `uses` edge names, found whether or not it is in ARP's catalogue: the edges paged, each object's
 * label read as a URL without its scheme, and a label the index could not resolve (`Unknown`) read from its document.
 */
export async function readSkillsOfUsesEdges(
    transport: GraphqlTransport,
    readUrl: (data: string) => Promise<string | null> = readThingUrl,
): Promise<{atomId: string; url: string}[]> {
    const objects = new Map<string, {label: string | null; data: string | null}>();
    for (let offset = 0; ; offset += PAGE) {
        const data = await transport.request(USES_EDGES, {p: USES, l: PAGE, o: offset});
        const rows = Array.isArray(data["triples"]) ? data["triples"].filter(isRecord) : [];
        for (const row of rows) {
            const triple = readRecord(readRecord(row, "object_term") ?? {}, "triple");
            const versioned = triple !== null && readString(triple, "predicate_id")?.toLowerCase() === VERSION.toLowerCase();
            const object = versioned ? readRecord(triple, "subject") : readRecord(row, "object");
            const id = object === null ? null : readString(object, "term_id");
            if (object !== null && id !== null) objects.set(id.toLowerCase(), {label: readString(object, "label"), data: readString(object, "data")});
        }
        if (rows.length < PAGE) break;
    }
    const tools: {atomId: string; url: string}[] = [];
    for (const [atomId, {label, data}] of objects) {
        const fromLabel = label !== null && label.includes("?skill=") ? `https://${label.replace(/^https?:\/\//, "")}` : null;
        const url = fromLabel ?? (label === "Unknown" && data !== null ? await readUrl(data) : null);
        if (url !== null && skillRefFromUrl(url) !== null) tools.push({atomId, url});
    }
    return tools;
}

/** What one chain's skill lines feed is read with. */
export type SkillLinesReadConfig = {
    transport: GraphqlTransport;
    graphqlUrl: string;
    chainId: number;
    inContextOf: string;
    /** The `has outcome`, `because`, `needs` and `with` atoms on this chain. */
    predicates: {hasOutcome: string; because: string; needs: string; with: string};
    /** Wallets that pay for lines and say nothing by it: the sponsoring service, and the deployer where ARP has one (ADR `0144`). */
    payers: readonly string[];
    /** ARP's test wallets and identities on this chain (`apps/web/src/data/arp-test-identities.json`). */
    testWallets: readonly string[];
    testAgents: SkillLinesInput["testAgents"];
    /** The wallets whose filings are ARP's domain index (`ARP_DOMAIN_ATTESTORS`). */
    attestors: readonly string[];
    /** The request the sponsoring service kept for an outcome level, `null` when it kept none (ADR `0244`). Absent, none is read. */
    lineRequest?: (levelId: string) => Promise<unknown>;
    generatedAt: string;
    /** For a label the index could not resolve. */
    readUrl?: (data: string) => Promise<string | null>;
};

/**
 * The feed: the skills `uses` edges name, their lines, the account lines' kept requests, and ARP's domain tree.
 * Throws when the tree read was cut, rather than write a feed that would null real domains.
 */
export async function readSkillLinesFeed(config: SkillLinesReadConfig): Promise<SkillLinesFeed> {
    const {transport, graphqlUrl} = config;
    // A line the service wrote for a wallet's own account, after it signed, is that wallet's (ADR `0215`, `0232`).
    const accountOf = (label: string | null) => buyerOfSubjectLabel(label)?.payer ?? null;
    const tools = await readSkillsOfUsesEdges(transport, config.readUrl);
    const payers = [...new Set(config.payers)];
    const usage = new Map<string, PulseUsage>();
    for (let index = 0; index < tools.length; index += USAGE_BATCH) {
        const batch = await getPulseUsage(
            tools.slice(index, index + USAGE_BATCH).map((tool) => tool.atomId),
            // `version`: a line on a version of a skill is a line about the skill (ADR `0192`).
            {graphqlUrl, inContextOf: config.inContextOf, ...config.predicates, version: VERSION, payers, accountOf, levels: true, transport},
        );
        for (const [key, value] of batch) usage.set(key, value);
    }
    const accountLevels = [...usage.values()].flatMap((entry) =>
        entry.declarations
            .filter((declaration) => accountOf(declaration.agent.label)?.toLowerCase() === declaration.writer.toLowerCase())
            .flatMap((declaration) => declaration.lines.flatMap((line) => line.levels ?? [])),
    );
    const accountRequests = config.lineRequest === undefined ? new Map() : await readAccountLineRequests(accountLevels, config.lineRequest, config.chainId);
    const tree = await readDomainTree({
        graphqlUrl,
        hierarchyPredicate: IS_A_SUB_DOMAIN_OF,
        tagPredicate: HAS_TAG,
        root: "tool",
        attestor: config.attestors,
        transport,
    });
    if (tree.truncated) throw new Error("the domain tree read was cut; refusing to write a feed that would null real domains");
    return buildSkillLinesFeed({
        tools,
        usage,
        domains: new Set(["tool", ...tree.subtree("tool")]),
        payers,
        arpWallets: [...payers, ...config.testWallets],
        testAgents: config.testAgents,
        accountOf,
        accountRequests,
        trace: {chain: `eip155:${config.chainId}`, graphql: graphqlUrl},
        generatedAt: config.generatedAt,
    });
}
