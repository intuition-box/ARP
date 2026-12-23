/** The funnel, from the first session to a line, dated (task 149, ADR `0204`). Holds no key; reads only.
 *
 *      bun run scripts/measure/funnel.ts [--days 30]
 *
 *  Reads `GET /stats` on the hosted MCP endpoint, the content server and the sponsoring service, and the result
 *  lines on testnet 13579 (`scripts/helpers/line-writers.ts`), and prints one funnel over the last `--days` UTC days:
 *  sessions → searches → content receipts → identities → lines. It writes the same JSON to
 *  `data/measurements/funnel-<at>.json`.
 *
 *  Only the lines are split into ARP's and a third party's: they are on chain with their agent. The four steps
 *  before them hold no caller identifier by design (ADR `0204`), so they count ARP's own tests with everybody
 *  else's, and each says so. A service that does not answer `/stats` is reported as such, never as zero.
 *
 *  `ARP_FUNNEL_MCP`, `ARP_FUNNEL_CONTENT` and `ARP_FUNNEL_SPONSOR` point it at other hosts (a local run).
 */
import {writeFileSync} from "node:fs";

import testIdentities from "../../apps/web/src/data/arp-test-identities.json";
import {countedFrom, splitLines, sumCounts, sumSponsor, windowOf, type CountsDay, type Read, type SponsorDay} from "../helpers/funnel.ts";
import {hasOutcomeAtom, OURS, readResultLines} from "../helpers/line-writers.ts";

const flag = process.argv.indexOf("--days");
const days = flag === -1 ? 30 : Number(process.argv[flag + 1]);
if (!Number.isInteger(days) || days < 1 || days > 30) {
    console.error("--days takes a whole number from 1 to 30: /stats keeps 30 days");
    process.exit(1);
}

const MCP = process.env["ARP_FUNNEL_MCP"] ?? "https://mcp.arp.intuition.box";
const CONTENT = process.env["ARP_FUNNEL_CONTENT"] ?? "https://content.arp.intuition.box";
const SPONSOR = process.env["ARP_FUNNEL_SPONSOR"] ?? "https://sponsor.arp.intuition.box";

async function readStats<T>(base: string, kept: (body: Record<string, unknown>) => {since: string | null; kept: string | null}): Promise<Read<T>> {
    try {
        const response = await fetch(`${base}/stats`, {signal: AbortSignal.timeout(20_000)});
        if (!response.ok) return {status: "not answered", detail: `HTTP ${response.status}`};
        const body = (await response.json()) as Record<string, unknown>; // checked below: `days` must be an array
        if (!Array.isArray(body["days"])) return {status: "not answered", detail: "answered without days: /stats is not deployed there"};
        return {status: "read", ...kept(body), days: body["days"] as T[]}; // the shape `/stats` writes
    } catch (error) {
        return {status: "not answered", detail: error instanceof Error ? error.message : String(error)};
    }
}

const str = (value: unknown) => (typeof value === "string" ? value : null);
const at = new Date().toISOString();
const window = windowOf(Date.now(), days);
const [mcp, content, sponsor] = await Promise.all([
    readStats<CountsDay>(MCP, (body) => ({since: str(body["since"]), kept: str(body["kept"])})),
    readStats<CountsDay>(CONTENT, (body) => ({since: str(body["since"]), kept: str(body["kept"])})),
    readStats<SponsorDay>(SPONSOR, (body) => ({since: str(body["answered_since"]), kept: str(body["answered_kept"])})),
]);
const lines = await readResultLines(await hasOutcomeAtom());

const NOT_SPLIT = "not split: no caller identifier is kept, so ARP's own tests are counted with everybody else's";
const mcpSum = mcp.status === "read" ? sumCounts(mcp.days, window) : null;
const contentSum = content.status === "read" ? sumCounts(content.days, window) : null;
const sponsorSum = sponsor.status === "read" ? sumSponsor(sponsor.days, window) : null;
const source = (base: string, read: Read<unknown>) =>
    read.status === "read" ? {source: `${base}/stats`, counted_from: countedFrom(read, window), kept: read.kept} : {source: `${base}/stats`, not_answered: read.detail};

const funnel = {
    at,
    chain: 13579,
    window: {...window, days},
    steps: [
        {step: "sessions", count: mcpSum?.["sessions"] ?? null, who: NOT_SPLIT, ...source(MCP, mcp)},
        {
            step: "searches",
            count: mcpSum?.["calls.arp_pulse"] ?? null,
            with_results: mcpSum?.["pulse.results"] ?? null,
            none: mcpSum?.["pulse.none"] ?? null,
            invalid: mcpSum?.["pulse.invalid"] ?? null,
            invalid_why: {
                empty: mcpSum?.["pulse.invalid.empty"] ?? null,
                not_object: mcpSum?.["pulse.invalid.not_object"] ?? null,
                no_phrase: mcpSum?.["pulse.invalid.no_phrase"] ?? null,
            },
            failed: mcpSum?.["pulse.failed"] ?? null,
            failed_why: {
                unavailable: mcpSum?.["pulse.failed.unavailable"] ?? null,
                error: mcpSum?.["pulse.failed.error"] ?? null,
                unreadable: mcpSum?.["pulse.failed.unreadable"] ?? null,
            },
            split_note:
                "before task 174 reached the hosted server (2026-12-22), a search that found skills was counted as none, and a call with nothing to search for as failed; failed_why is counted only since task 181 reached it, so before then its parts sum to less than failed; invalid_why likewise since task 183",
            who: NOT_SPLIT,
            ...source(MCP, mcp),
        },
        {step: "content receipts", count: contentSum?.["receipts_signed"] ?? null, requests: contentSum?.["requests"] ?? null, who: NOT_SPLIT, ...source(CONTENT, content)},
        {
            step: "identities",
            minted: sponsorSum === null ? null : (sponsorSum.paid["mint-gas"] ?? 0),
            identity_atoms: sponsorSum === null ? null : (sponsorSum.paid["identity"] ?? 0),
            who: NOT_SPLIT,
            ...source(SPONSOR, sponsor),
        },
        {
            step: "lines",
            sponsored: sponsorSum === null ? null : (sponsorSum.paid["line"] ?? 0),
            // The whole range, `agents.shown` included: agent 12 is the user's own, not an outsider (ADR `0207`).
            on_chain: splitLines(lines, window, {chainId: testIdentities.chainId, from: testIdentities.agents.from, to: testIdentities.agents.to}, OURS),
            who: "on chain: ARP's own when about one of its test agents (apps/web/src/data/arp-test-identities.json) or written by its wallets",
            source: "has outcome triples on testnet 13579, scripts/helpers/line-writers.ts",
        },
    ],
    sponsor_answers: sponsorSum?.answered ?? null,
};

console.log(JSON.stringify(funnel, null, 1));
writeFileSync(`data/measurements/funnel-${at.slice(0, 16).replace(":", "")}.json`, `${JSON.stringify(funnel, null, 1)}\n`);
