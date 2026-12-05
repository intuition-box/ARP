/** The reference normalisation to [0, 100] of `docs/34_ARP_AS_A_SIGNAL_GENERATOR.md` § 5, computed from a skill lines feed (task 151).
 *
 *      bun run scripts/measure/signal-reference-score.ts [--feed <path or URL>] > data/measurements/signal-reference-score-<date>.json
 *
 *  `--feed` defaults to `https://arp.intuition.box/feeds/skill-lines.json`. The domain tree, which sets which
 *  domains are near one another, is read from testnet 13579 the way `arp_pulse` reads it.
 *
 *  It is **a reference, not ARP's verdict**: ARP's own score (`packages/protocol/src/pulse-score.ts`,
 *  `pulse-score-5`) is per search, starts from the search's order, and is never attached to a subject. This
 *  is that same formula with the search's order replaced by a neutral prior of 0.5, so a reader holding only
 *  the feed gets a number per skill, and per skill and domain. The weights, the 3-wallet threshold and the
 *  per-wallet rule are `pulse-score.ts`'s own functions, imported, not retyped.
 *
 *  Read-only: an HTTP read of the feed and GraphQL reads of the tree. Nothing signed or sent.
 */
import deployment from "../../data/deployments/13579.json";
import {ARP_DOMAIN_ATTESTORS} from "../../packages/protocol/src/arp/attestors.ts";
import {USAGE_OUTCOMES, USAGE_REASONS, type UsageOutcome, type UsageReason} from "../../packages/protocol/src/declare/usage-words.ts";
import {type DomainTree, readDomainTree} from "../../packages/protocol/src/domains.ts";
import {SCORE_VERSION, scoreFrom, signalOf, WALLETS_TO_MOVE, type Capability, type SignalContext} from "../../packages/protocol/src/pulse-score.ts";
import type {PulseDeclaration, PulseUsage} from "../../packages/protocol/src/pulse-usage.ts";
import type {SkillLineRecord, SkillLinesFeed} from "../../packages/protocol/src/skill-lines-feed.ts";
import {HAS_TAG, IS_A_SUB_DOMAIN_OF} from "../../packages/protocol/src/sources/intuition/terms.ts";

const REFERENCE_VERSION = "arp-reference-1";
/** The search's order is absent from a feed, so the prior is the middle of `pulse-score.ts`'s range, 0.2 to 0.8. */
const NEUTRAL_PRIOR = 0.5;
const ROOT = "tool";

// Widened to string[] only to ask `includes`; the guard is what narrows.
const isUsageOutcome = (word: string): word is UsageOutcome => (USAGE_OUTCOMES as readonly string[]).includes(word);
// Same widening, same reason.
const isUsageReason = (word: string): word is UsageReason => (USAGE_REASONS as readonly string[]).includes(word);

export type ReferenceOptions = {
    /** `null`: no domain, every line counts in full. */
    domain: string | null;
    /** The domains above (the root excepted) and below `domain`, as `arp_pulse` derives them. */
    near: ReadonlySet<string>;
    /** What the reader can supply. Empty by default, as in `arp_pulse` without `can_provide`. */
    canProvide: ReadonlySet<Capability>;
    /** Count the lines the feed marks `arp_test`. False in the reference. */
    includeArpTest: boolean;
};

export type ReferenceScore = {
    /** `100 · (0.5 + W) / (1 + W + F)`, two decimals. 50 when nothing reached the threshold. */
    score: number;
    /** Whether any outcome reached {@link WALLETS_TO_MOVE} distinct wallets. When false the score is 50 and says nothing. */
    moved: boolean;
    /** The weights behind each outcome, after the threshold: `W` and `F`. */
    worked: number;
    failed: number;
    /** Wallets heard below the threshold, which moved nothing. */
    heard: {worked: number; failed: number};
    /** Wallets whose failure the reader's `canProvide` excuses. */
    failures_that_do_not_apply: number;
};

/** The feed's lines as the declarations `signalOf` reads: one per line, its writer the wallet. */
function usageFromLines(lines: readonly SkillLineRecord[], includeArpTest: boolean): PulseUsage {
    const declarations: PulseDeclaration[] = [];
    for (const [index, line] of lines.entries()) {
        if (!includeArpTest && line.arp_test) continue;
        if (line.outcome === null || !isUsageOutcome(line.outcome)) continue;
        declarations.push({
            tripleId: `line-${index}`,
            agent: {atomId: line.agent_atom, label: line.agent},
            writer: line.writer,
            declaredAt: line.declared_at,
            domains: line.domain === null ? [] : [line.domain],
            outcomes: [line.outcome],
            lines: [{domain: line.domain, outcome: line.outcome, reasons: line.reasons.filter(isUsageReason), form: "nested"}],
        });
    }
    return {declarations, agents: 0, wallets: 0, byDomain: {}, byOutcome: {}, byReason: {}, byOthers: [], truncated: false};
}

export function referenceScore(lines: readonly SkillLineRecord[], options: ReferenceOptions): ReferenceScore {
    const context: SignalContext = {domain: options.domain, near: options.near, canProvide: options.canProvide};
    const {worked, failed, failuresThatDoNotApply, heard} = signalOf(usageFromLines(lines, options.includeArpTest), context);
    return {
        score: Math.round(100 * scoreFrom(NEUTRAL_PRIOR, worked, failed) * 100) / 100,
        moved: worked > 0 || failed > 0,
        worked,
        failed,
        heard,
        failures_that_do_not_apply: failuresThatDoNotApply,
    };
}

/** The domains near `domain`: every node below it, and every node above it but the root, as `apps/mcp/src/handlers/pulse.ts` builds them. */
export function nearDomains(tree: DomainTree, domain: string): Set<string> {
    const near = new Set(tree.subtree(domain));
    const above = tree.pathToRoot(domain);
    if (above.found) for (const label of above.path) if (label !== ROOT) near.add(label);
    near.delete(domain);
    return near;
}

async function readFeed(source: string): Promise<SkillLinesFeed> {
    const text = /^https?:\/\//.test(source) ? await (await fetch(source)).text() : await Bun.file(source).text();
    return JSON.parse(text) as SkillLinesFeed; // the feed's own schema, checked on the next line
}

async function main(): Promise<void> {
    const at = process.argv.indexOf("--feed");
    const source = at === -1 ? "https://arp.intuition.box/feeds/skill-lines.json" : (process.argv[at + 1] ?? "");
    const feed = await readFeed(source);
    if (feed.schema !== "arp.skill-lines/1") throw new Error(`unexpected schema ${String(feed.schema)}`);
    const tree = await readDomainTree({
        graphqlUrl: deployment.chain.graphqlUrl,
        hierarchyPredicate: IS_A_SUB_DOMAIN_OF,
        tagPredicate: HAS_TAG,
        root: ROOT,
        attestor: ARP_DOMAIN_ATTESTORS,
    });
    if (tree.truncated) throw new Error("the domain tree read was cut");
    const none = new Set<Capability>();
    const skills = feed.skills.map((skill) => {
        const domains = [...new Set(skill.lines.flatMap((line) => (line.domain === null ? [] : [line.domain])))].sort();
        return {
            url: skill.url,
            atom_id: skill.atom_id,
            lines: skill.lines.length,
            lines_outside_arp_test: skill.lines.filter((line) => !line.arp_test).length,
            reference: referenceScore(skill.lines, {domain: null, near: new Set(), canProvide: none, includeArpTest: false}),
            by_domain: Object.fromEntries(
                domains.map((domain) => {
                    const near = nearDomains(tree, domain);
                    return [domain, {near: [...near].sort(), reference: referenceScore(skill.lines, {domain, near, canProvide: none, includeArpTest: false})}];
                }),
            ),
            // Not the reference: ARP's own rehearsal lines counted, to show what they would do.
            with_arp_test: referenceScore(skill.lines, {domain: null, near: new Set(), canProvide: none, includeArpTest: true}),
        };
    });
    const out = {
        at: new Date().toISOString(),
        reference: REFERENCE_VERSION,
        formula: `100 * (${NEUTRAL_PRIOR} + W) / (1 + W + F), ${SCORE_VERSION}'s scoreFrom with a neutral prior; W and F from signalOf, zero below ${WALLETS_TO_MOVE} wallets`,
        feed: {source, schema: feed.schema, generated_at: feed.generated_at, trace: feed.trace},
        tree: {graphql: deployment.chain.graphqlUrl, attestors: ARP_DOMAIN_ATTESTORS},
        skills,
        summary: {
            skills: skills.length,
            moved: skills.filter((skill) => skill.reference.moved).length,
            moved_with_arp_test: skills.filter((skill) => skill.with_arp_test.moved).length,
            scores: [...new Set(skills.map((skill) => skill.reference.score))],
        },
    };
    console.log(JSON.stringify(out, null, 1));
}

if (import.meta.main) await main();
