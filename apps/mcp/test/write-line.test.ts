import {appendFileSync, mkdtempSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {
    contentReceiptHash,
    signContentReceipt,
    TRANSFER_TOPIC,
    verifyCategoryRequest,
    verifyLineRequest,
    X402_DEFAULT_NETWORKS,
    x402Policy,
    type DomainResolution,
    type SignedCategoryRequest,
    type SignedContentReceipt,
    type SignedLineRequest,
    type X402TransferReads,
    USAGE_REASONS,
} from "@arp-protocol/core";
import {getAddress, type Hex} from "viem";
import {privateKeyToAccount} from "viem/accounts";
import {afterEach, describe, expect, it} from "vitest";

import type {AgentSender} from "../src/desktop/agent-key.js";
import {writeAccountLine, writeLine, type LoopConfig} from "../src/desktop/loop.js";
import {buyerPaymentProblem, lineFromArgs, writeLineChecked, x402LineInput} from "../src/line.js";
import {TOOLS} from "../src/tools.js";

const ATOM = `0x${"77".repeat(32)}` as Hex;
const MULTI_VAULT = "0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91";
const SPONSOR = "0x00000000000000000000000000000000000000aa";
const account = privateKeyToAccount(`0x${"11".repeat(32)}`);
const dirs: string[] = [];

afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, {recursive: true, force: true});
});

function setup(
    line: (body: {request: SignedLineRequest}, calls: number) => {status: number; body: unknown},
    category: {status: number; body: unknown} = {status: 200, body: {label: "slides", newCategory: true, created: true}},
    listTool: {status: number; body: unknown} = {status: 200, body: {url: "https://github.com/canonical/repo?skill=s", atomId: ATOM}},
) {
    const categories: SignedCategoryRequest[] = [];
    const stateDir = mkdtempSync(join(tmpdir(), "arp-line-"));
    dirs.push(stateDir);
    writeFileSync(join(stateDir, "agent.json"), JSON.stringify({agentId: "7", identityAtom: `0x${"5b".repeat(32)}`}));
    const asked: string[] = [];
    const sent: unknown[] = [];
    let lines = 0;
    const fake = (async (input: string | URL, init?: RequestInit) => {
        const path = new URL(String(input)).pathname;
        asked.push(path);
        const body = init?.body === undefined ? {} : (JSON.parse(String(init.body)) as Record<string, unknown>); // this test's own requests
        if (path === "/") return Response.json({multiVault: MULTI_VAULT, sponsor: SPONSOR});
        if (path === "/list-tool") return Response.json(listTool.body, {status: listTool.status});
        if (path === "/gas") return Response.json({next: {to: MULTI_VAULT, data: "0x", value: "0"}});
        if (path === "/propose-category") {
            categories.push((body as {request: SignedCategoryRequest}).request);
            return Response.json(category.body, {status: category.status});
        }
        const answer = line(body as {request: SignedLineRequest}, (lines += 1));
        return Response.json(answer.body, {status: answer.status});
    }) as typeof fetch; // the subset of fetch this module calls
    const agent = {
        address: account.address,
        account,
        client: {},
        send: async (call: unknown) => {
            sent.push(call);
            return {logs: []};
        },
    } as unknown as AgentSender; // the members `writeLine` reaches
    const config: LoopConfig = {
        contentUrl: "http://content",
        sponsorUrl: "http://sponsor",
        registry: "0x00000000000000000000000000000000000000bb",
        multiVault: MULTI_VAULT,
        stateDir,
        fetch: fake,
        sleep: async () => undefined,
    };
    return {config, agent, asked, sent, categories};
}

const ok = {status: 200, body: {termId: ATOM, levels: [ATOM], created: true, transactions: []}};
const INPUT = {toolUrl: "https://github.com/old/repo?skill=s", outcome: "failed", reason: "missing-key"} as const;

describe("writeLine", () => {
    it("lists the tool, signs the line, and says which URL it wrote under", async () => {
        let signed: SignedLineRequest | undefined;
        const {config, agent, asked} = setup((body) => {
            signed = body.request;
            return ok;
        });
        const written = await writeLine(config, agent, INPUT);
        expect(written.toolUrl).toBe("https://github.com/canonical/repo?skill=s");
        expect(asked).toEqual(["/", "/list-tool", "/line"]);
        expect(signed?.request).toMatchObject({tool: ATOM, domain: "", outcome: "failed", reason: "missing-key", agentId: "7"});
        expect(await verifyLineRequest(signed, Math.floor(Date.now() / 1000))).toEqual({status: "valid", address: account.address});
    });

    it("names the version, with the receipt held over the same files, and drops a version the sponsor does not find published (task 127)", async () => {
        const digest = `0x${"d1".repeat(32)}`;
        const bodies: {request: SignedLineRequest; receipt?: SignedContentReceipt}[] = [];
        const {config, agent} = setup((body, calls) => {
            bodies.push(body as (typeof bodies)[number]);
            return calls === 2 ? {status: 422, body: {error: "not the skill at HEAD", rule: "version"}} : ok;
        });
        const node = privateKeyToAccount(`0x${"33".repeat(32)}`);
        const served = await signContentReceipt(
            {atom: ATOM, url: "https://github.com/canonical/repo?skill=s", path: "s", digest: digest as Hex, to: account.address, servedAt: 1, nonce: `0x${"01".repeat(32)}`},
            13579,
            node,
        );
        writeFileSync(join(config.stateDir, "receipts.jsonl"), `${JSON.stringify({atom: ATOM, url: served.receipt.url, skill: "s", receipt: served})}\n`);

        const backed = await writeLine(config, agent, {...INPUT, version: digest});
        expect(backed).toMatchObject({version: digest, backed: true});
        expect(bodies[0]?.request.request).toMatchObject({version: digest, evidence: contentReceiptHash(served.receipt, 13579)});
        expect(bodies[0]?.receipt?.signature).toBe(served.signature);

        // Another digest: the receipt is over other files and backs nothing; the sponsor refuses the version.
        const plain = await writeLine(config, agent, {...INPUT, version: `0x${"d2".repeat(32)}`});
        expect(plain).toMatchObject({version: null, backed: false});
        expect(bodies[1]?.request.request).toMatchObject({version: `0x${"d2".repeat(32)}`, evidence: ""});
        expect(bodies[2]?.request.request).toMatchObject({version: "", evidence: ""});
        expect(bodies[2]?.receipt).toBeUndefined();
    });

    it("sends the approval once when the sponsor asks for it, then writes", async () => {
        const {config, agent, asked, sent} = setup((_body, calls) => (calls === 1 ? {status: 409, body: {error: "not approved", approve: {}}} : ok));
        await writeLine(config, agent, INPUT);
        expect(asked.filter((path) => path === "/gas")).toHaveLength(1);
        expect(sent).toHaveLength(1);
    });

    it("waits for the indexer to see a new identity", async () => {
        const {config, agent} = setup((_body, calls) => (calls === 1 ? {status: 403, body: {error: "agent 7 has no identity atom on the graph"}} : ok));
        await expect(writeLine(config, agent, INPUT)).resolves.toMatchObject({termId: ATOM});
    });

    it("waits while the index has no document for the tool, or cannot be read", async () => {
        const first = setup((_body, calls) => (calls === 1 ? {status: 422, body: {error: "no document yet", retry: true}} : ok));
        await expect(writeLine(first.config, first.agent, INPUT)).resolves.toMatchObject({termId: ATOM});
        const second = setup((_body, calls) => (calls === 1 ? {status: 503, body: {error: "the chain could not be read", retry: true}} : ok));
        await expect(writeLine(second.config, second.agent, INPUT)).resolves.toMatchObject({termId: ATOM});
    });

    it("does not wait on a refusal that will not change", async () => {
        const {config, agent} = setup(() => ({status: 422, body: {error: "a sponsored line is about a skill or repository on GitHub", rule: "tool"}}));
        await expect(writeLine(config, agent, INPUT)).rejects.toThrow("about a skill or repository on GitHub");
    });

    it("says why the sponsor would not list the tool, with the refusal's rule, and writes no line", async () => {
        const reason = "https://example.com/page does not answer as an MCP server, an A2A agent card or an x402 payment request (GET 200, initialize 405, agent card 404)";
        const {config, agent, asked} = setup(() => ok, undefined, {status: 422, body: {error: reason, rule: "not-a-tool"}});
        await expect(writeLine(config, agent, INPUT)).rejects.toThrow(`the sponsor would not list ${INPUT.toolUrl} (422, not-a-tool): ${reason}`);
        expect(asked).not.toContain("/line");
    });

    it("says what the sponsor refused", async () => {
        const {config, agent} = setup(() => ({status: 429, body: {error: "5 sponsored lines a day per agent, reached"}}));
        await expect(writeLine(config, agent, INPUT)).rejects.toThrow("the sponsor refused the line (429): 5 sponsored lines a day per agent, reached");
    });

    it("says the service is down, and where it looked", async () => {
        const {config, agent} = setup(() => ok);
        // A fetch that always throws: nothing of the real one is reached.
        const down = {...config, fetch: (async () => {
            throw new TypeError("fetch failed");
        }) as unknown as typeof fetch};
        await expect(writeLine(down, agent, INPUT)).rejects.toThrow("ARP's sponsoring service did not answer at http://sponsor");
    });
});

describe("writeLine with what was missing (ADR 0166)", () => {
    it("signs the name in the request, under version 5", async () => {
        let signed: SignedLineRequest | undefined;
        const {config, agent} = setup((body) => {
            signed = body.request;
            return ok;
        });
        await writeLine(config, agent, {...INPUT, reason: "missing-program", need: "ffmpeg"});
        expect(signed?.request).toMatchObject({reason: "missing-program", need: "ffmpeg"});
        expect(await verifyLineRequest(signed, Math.floor(Date.now() / 1000))).toEqual({status: "valid", address: account.address});
    });

    it("signs an empty need when there is none", async () => {
        let signed: SignedLineRequest | undefined;
        const {config, agent} = setup((body) => {
            signed = body.request;
            return ok;
        });
        await writeLine(config, agent, INPUT);
        expect(signed?.request.need).toBe("");
    });
});

describe("writeLine with a domain the tree lacks", () => {
    const NEW = {...INPUT, domain: "slides", newDomain: {parent: "design", why: "no deck category"}};

    it("files the domain with the agent's signature before the line names it", async () => {
        const {config, agent, asked, categories} = setup(() => ok);
        await writeLine(config, agent, NEW);
        expect(asked).toEqual(["/", "/list-tool", "/propose-category", "/line"]);
        expect(categories[0]?.request).toMatchObject({label: "slides", parent: "design", subject: ATOM, reason: "no deck category", agentId: "7"});
        expect(await verifyCategoryRequest(categories[0], Math.floor(Date.now() / 1000))).toEqual({status: "valid", address: account.address});
    });

    it("waits while the new domain reaches the index", async () => {
        const {config, agent} = setup((_body, calls) => (calls === 1 ? {status: 422, body: {error: '"slides" is not a category', rule: "unknown_domain"}} : ok));
        await expect(writeLine(config, agent, NEW)).resolves.toMatchObject({termId: ATOM});
    });

    it("does not wait on an unknown domain it did not file", async () => {
        const {config, agent} = setup(() => ({status: 422, body: {error: '"slides" is not a category', rule: "unknown_domain"}}));
        await expect(writeLine(config, agent, {...INPUT, domain: "slides"})).rejects.toThrow("is not a category");
    });

    it("stops, and writes no line, when the sponsor refuses the domain", async () => {
        const {config, agent, asked} = setup(() => ok, {status: 429, body: {error: "3 new categories a day for 0x…, reached", rule: "limit"}});
        await expect(writeLine(config, agent, NEW)).rejects.toThrow('the domain "slides" could not be added (429)');
        expect(asked).not.toContain("/line");
    });
});

describe("lineFromArgs", () => {
    const args = {toolUrl: "https://github.com/a/b?skill=s", domain: undefined, reason: undefined};
    /** The four terms flags, as the 402 gave them (ADR 0189). */
    const TERMS_ARGS = {payTo: SPONSOR, asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", price: "20000", termsAt: "1762716700"};

    it("reads the version from --skill-dir, for a skill's URL only (task 127)", () => {
        const dir = mkdtempSync(join(tmpdir(), "arp-skill-"));
        dirs.push(dir);
        writeFileSync(join(dir, "SKILL.md"), "# s");
        expect(lineFromArgs({...args, outcome: "worked", skillDir: dir})).toMatchObject({version: expect.stringMatching(/^0x[0-9a-f]{64}$/)});
        expect(lineFromArgs({...args, toolUrl: "https://github.com/a/b", outcome: "worked", skillDir: dir})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "worked", skillDir: join(dir, "absent")})).toBeInstanceOf(Error);
    });

    it("takes closed words", () => {
        expect(lineFromArgs({...args, outcome: "failed", reason: "missing-key", domain: "video"})).toEqual({
            toolUrl: args.toolUrl,
            outcome: "failed",
            reason: "missing-key",
            domain: "video",
        });
    });

    it("takes --parent and --why together, for a --domain", () => {
        expect(lineFromArgs({...args, outcome: "worked", domain: "slides", parent: "design", why: " no deck category "})).toMatchObject({
            domain: "slides",
            newDomain: {parent: "design", why: "no deck category"},
        });
        expect(lineFromArgs({...args, outcome: "worked", domain: "slides", parent: "design"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "worked", parent: "design", why: "x"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "worked", domain: "slides", parent: "design", why: "  "})).toBeInstanceOf(Error);
    });

    it("takes an x402 payment as a network and a hash, together (ADR 0159)", () => {
        const tx = `0x${"EF".repeat(32)}`;
        expect(lineFromArgs({...args, ...TERMS_ARGS, outcome: "failed", reason: "no-delivery", paymentTx: tx, network: "eip155:8453"})).toMatchObject({
            reason: "no-delivery",
            payment: {network: "eip155:8453", txHash: tx.toLowerCase()},
            terms: {payTo: SPONSOR, asset: TERMS_ARGS.asset, price: "20000", receivedAt: 1_762_716_700},
        });
        expect(lineFromArgs({...args, outcome: "failed", paymentTx: tx})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "failed", paymentTx: tx, network: "base"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "failed", paymentTx: tx, network: "eip155:1"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "failed", paymentTx: "0x1234", network: "eip155:8453"})).toBeInstanceOf(Error);
    });

    it("takes a network the operator added by configuration, and says why a bad setting fails (task 91)", () => {
        const tx = `0x${"ef".repeat(32)}`;
        const sepolia = {...args, ...TERMS_ARGS, outcome: "failed", reason: "no-delivery", paymentTx: tx, network: "eip155:84532"};
        expect(lineFromArgs(sepolia, {})).toBeInstanceOf(Error);
        const env = {ARP_X402_NETWORKS: "eip155:84532=0x036CbD53842c5426634e7929541eC2318f3dCF7e", ARP_X402_RPC_84532: "https://sepolia.base.org"};
        expect(lineFromArgs(sepolia, env)).toMatchObject({payment: {network: "eip155:84532", txHash: tx}});
        const missingRpc = lineFromArgs(sepolia, {ARP_X402_NETWORKS: env.ARP_X402_NETWORKS});
        expect(missingRpc).toBeInstanceOf(Error);
        expect((missingRpc as Error).message).toContain("ARP_X402_RPC_84532"); // checked to be an Error on the line above
    });

    it("asks a paid line for the exact URL called, scheme included (ADR 0162)", () => {
        const tx = `0x${"ab".repeat(32)}`;
        const paid = {...args, ...TERMS_ARGS, outcome: "failed", reason: "no-delivery", paymentTx: tx, network: "eip155:8453"};
        expect(lineFromArgs({...paid, toolUrl: "http://127.0.0.1:4021/x402-demo/no-delivery"})).toMatchObject({
            toolUrl: "http://127.0.0.1:4021/x402-demo/no-delivery",
        });
        expect(lineFromArgs({...paid, toolUrl: "127.0.0.1:4021/x402-demo/no-delivery"})).toBeInstanceOf(Error);
        // With its values removed, and refused with credentials (ADR 0186).
        expect(lineFromArgs({...paid, toolUrl: "https://api.example.com/weather?city=paris#x"})).toMatchObject({
            toolUrl: "https://api.example.com/weather?city=",
        });
        expect(lineFromArgs({...paid, toolUrl: "https://user:pass@api.example.com/weather"})).toBeInstanceOf(Error);
        // A skill's URL without a payment keeps its value: it is the skill's name.
        expect(lineFromArgs({...args, outcome: "worked", toolUrl: "https://github.com/o/r?skill=s"})).toMatchObject({toolUrl: "https://github.com/o/r?skill=s"});
    });

    it("asks a payment for the terms it paid against, all four, and nothing else for them (ADR 0189)", () => {
        const paid = {...args, outcome: "failed", reason: "no-delivery", paymentTx: `0x${"ab".repeat(32)}`, network: "eip155:8453"};
        expect(lineFromArgs({...paid, ...TERMS_ARGS, termsAt: "2025-11-09T19:31:40Z"})).toMatchObject({terms: {receivedAt: 1_762_716_700}});
        for (const missing of ["payTo", "asset", "price", "termsAt"] as const) {
            const {[missing]: _dropped, ...three} = TERMS_ARGS;
            expect(lineFromArgs({...paid, ...three})).toBeInstanceOf(Error);
        }
        for (const bad of [{payTo: "0x12"}, {asset: "usdc"}, {price: "0.02"}, {price: "0"}, {termsAt: "yesterday"}, {termsAt: "99999999999"}]) {
            expect(lineFromArgs({...paid, ...TERMS_ARGS, ...bad})).toBeInstanceOf(Error);
        }
        expect(lineFromArgs({...args, outcome: "failed", reason: "missing-key", ...TERMS_ARGS})).toBeInstanceOf(Error);
    });

    it("refuses no-delivery and proof-only without a payment: both are about a paid call", () => {
        for (const reason of ["no-delivery", "proof-only"]) {
            const refused = lineFromArgs({...args, outcome: "failed", reason});
            expect(refused).toBeInstanceOf(Error);
            expect((refused as Error).message).toContain(`--reason ${reason} is about a paid call`); // checked to be an Error on the line above
        }
    });

    it("takes timed-out with or without a payment, and proof-only with one (ADR 0205)", () => {
        const tx = `0x${"ab".repeat(32)}`;
        expect(lineFromArgs({...args, outcome: "failed", reason: "timed-out"})).toMatchObject({reason: "timed-out"});
        for (const reason of ["timed-out", "proof-only"]) {
            const toolUrl = "https://api.example.com/x402/weather";
            expect(lineFromArgs({...args, ...TERMS_ARGS, toolUrl, outcome: "failed", reason, paymentTx: tx, network: "eip155:8453"})).toMatchObject({
                reason,
                payment: {network: "eip155:8453", txHash: tx},
            });
        }
    });

    it("takes --needs on a missing program or key, and --with on a worked line (ADR 0166)", () => {
        expect(lineFromArgs({...args, outcome: "failed", reason: "missing-program", needs: "ffmpeg"})).toMatchObject({need: "ffmpeg"});
        expect(lineFromArgs({...args, outcome: "failed", reason: "missing-key", needs: "OPENAI_API_KEY"})).toMatchObject({need: "OPENAI_API_KEY"});
        expect(lineFromArgs({...args, outcome: "worked", with: "ffmpeg"})).toMatchObject({need: "ffmpeg"});
        for (const bad of [
            {outcome: "failed", reason: "missing-program", needs: "/home/me/bin/ffmpeg"},
            {outcome: "failed", reason: "missing-key", needs: "sk-live-123"},
            {outcome: "failed", reason: "missing-file", needs: "ffmpeg"},
            {outcome: "failed", reason: "missing-program", with: "ffmpeg"},
            {outcome: "worked", needs: "ffmpeg"},
        ]) {
            expect(lineFromArgs({...args, ...bad})).toBeInstanceOf(Error);
        }
    });

    it("refuses anything else", () => {
        expect(lineFromArgs({...args, outcome: "maybe"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "failed", reason: "the moon"})).toBeInstanceOf(Error);
        expect(lineFromArgs({...args, outcome: "worked", reason: "missing-key"})).toBeInstanceOf(Error);
    });
});

describe("writeLineChecked", () => {
    it("refuses an unknown domain before it reaches the sponsor or makes a key", async () => {
        const {config, asked} = setup(() => ok);
        let keys = 0;
        const steps = {config, isCategory: async () => false, agent: () => {
            keys += 1;
            throw new Error("no key in this test");
        }};
        await expect(writeLineChecked(steps, {...INPUT, domain: "zzz"})).rejects.toThrow('"zzz" is not a category under tool');
        expect(asked).toEqual([]);
        expect(keys).toBe(0);
    });

    it("says how to add an unknown domain, and refuses a parent the tree lacks", async () => {
        const {config} = setup(() => ok);
        const steps = {config, isCategory: async (label: string) => label === "design", agent: () => {
            throw new Error("no key in this test");
        }};
        await expect(writeLineChecked(steps, {...INPUT, domain: "slides"})).rejects.toThrow("--parent <category> --why <reason>");
        await expect(
            writeLineChecked(steps, {...INPUT, domain: "slides", newDomain: {parent: "nowhere", why: "x"}}),
        ).rejects.toThrow('--parent "nowhere" is not a category');
    });

    it("hands the writer one normalised word, and drops --parent when the domain exists", async () => {
        const {config, agent} = setup(() => ok);
        const seen: unknown[] = [];
        const write = (async (_config: unknown, _agent: unknown, input: unknown) => {
            seen.push(input);
            return {agentId: "7", toolUrl: "", termId: ATOM, levels: [], created: true, transactions: [], version: null, backed: false};
        }) as Parameters<typeof writeLineChecked>[0]["write"];
        const steps = {config, isCategory: async (label: string) => label === "design" || label === "video", agent: () => agent, write};
        await writeLineChecked(steps, {...INPUT, domain: " Slides ", newDomain: {parent: "Design", why: "decks"}});
        await writeLineChecked(steps, {...INPUT, domain: "Video", newDomain: {parent: "design", why: "decks"}});
        expect(seen[0]).toMatchObject({domain: "slides", newDomain: {parent: "design", why: "decks"}});
        expect(seen[1]).toMatchObject({domain: "video"});
        expect(seen[1]).not.toHaveProperty("newDomain");
    });

    it("takes a word people use for a node, and names the closest nodes for an unknown one (task 84)", async () => {
        const {config, agent} = setup(() => ok);
        const seen: unknown[] = [];
        const write = (async (_c: unknown, _a: unknown, input: unknown) => {
            seen.push(input);
            return {agentId: "7", toolUrl: "", termId: ATOM, levels: [], created: true, transactions: [], version: null, backed: false};
        }) as Parameters<typeof writeLineChecked>[0]["write"];
        const resolve = async (word: string): Promise<DomainResolution> =>
            word === "slides"
                ? {status: "node", label: "presentation authoring", via: "alias"}
                : {status: "unknown", word, suggestions: ["presentation authoring", "video editing"]};
        const steps = {config, isCategory: async () => false, resolve, agent: () => agent, write};
        await writeLineChecked(steps, {...INPUT, domain: "Slides", newDomain: {parent: "design", why: "x"}});
        expect(seen[0]).toMatchObject({domain: "presentation authoring"});
        expect(seen[0]).not.toHaveProperty("newDomain");
        await expect(writeLineChecked(steps, {...INPUT, domain: "decks"})).rejects.toThrow("Closest: presentation authoring, video editing.");
    });

    it("makes no key when the sponsor does not answer", async () => {
        const {config} = setup(() => ok);
        let keys = 0;
        const down = {...config, fetch: (async () => {
            throw new TypeError("fetch failed");
        }) as unknown as typeof fetch};
        const steps = {config: down, isCategory: async () => true, agent: () => {
            keys += 1;
            throw new Error("no key in this test");
        }};
        await expect(writeLineChecked(steps, {...INPUT, domain: "video"})).rejects.toThrow("did not answer at http://sponsor");
        expect(keys).toBe(0);
    });

    it("asks for the key only once both checks pass", async () => {
        const {config, agent} = setup(() => ok);
        let keys = 0;
        const steps = {config, isCategory: async (label: string) => label === "video", agent: () => {
            keys += 1;
            return agent;
        }};
        await expect(writeLineChecked(steps, {...INPUT, domain: " Video "})).resolves.toMatchObject({termId: ATOM});
        expect(keys).toBe(1);
    });

    describe("with an x402 payment", () => {
        const TX = `0x${"ef".repeat(32)}` as Hex;
        const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
        const word = (address: string) => `0x${address.slice(2).toLowerCase().padStart(64, "0")}` as Hex;
        const reads = (logs: boolean): X402TransferReads => ({
            getTransactionReceipt: async () => ({
                status: "success",
                blockNumber: 1n,
                logs: logs
                    ? [{address: USDC, topics: [TRANSFER_TOPIC, word(account.address), word(SPONSOR)], data: `0x${(20_000).toString(16).padStart(64, "0")}`}]
                    : [],
            }),
            getBlock: async () => ({timestamp: 1n}),
        });
        const payments = (withLogs: boolean) => ({policy: x402Policy(X402_DEFAULT_NETWORKS), readsFor: () => reads(withLogs)});
        const TERMS = {payTo: SPONSOR, asset: USDC, price: "20000", receivedAt: 1_762_716_700};
        const PAID = {...INPUT, reason: "no-delivery", payment: {network: "eip155:8453", txHash: TX}, terms: TERMS} as const;

        it("refuses terms the payment does not match, before any key, and a payment without terms", async () => {
            const {config, asked} = setup(() => ok);
            let keys = 0;
            const steps = {config, isCategory: async () => true, payments: payments(true), agent: () => {
                keys += 1;
                throw new Error("no key in this test");
            }};
            for (const terms of [{...TERMS, payTo: account.address}, {...TERMS, price: "20001"}, {...TERMS, asset: SPONSOR}]) {
                await expect(writeLineChecked(steps, {...PAID, terms})).rejects.toThrow("check --pay-to, --asset and --price");
            }
            const {terms: _none, ...bare} = PAID;
            await expect(writeLineChecked(steps, bare)).rejects.toThrow("names the terms it paid against");
            expect(asked).toEqual([]);
            expect(keys).toBe(0);
        });

        it("signs the terms beside the payment (ADR 0189)", async () => {
            let signed: SignedLineRequest | undefined;
            const {config, agent} = setup((body) => {
                signed = body.request;
                return ok;
            });
            await writeLineChecked({config, isCategory: async () => true, payments: payments(true), agent: () => agent}, PAID);
            expect(signed?.request).toMatchObject({payTo: SPONSOR, asset: USDC, price: "20000", termsAt: 1_762_716_700});
        });

        it("reads the payment before any key, and refuses one that moves no accepted asset", async () => {
            const {config, asked} = setup(() => ok);
            let keys = 0;
            const steps = {config, isCategory: async () => true, payments: payments(false), agent: () => {
                keys += 1;
                throw new Error("no key in this test");
            }};
            await expect(writeLineChecked(steps, PAID)).rejects.toThrow("moves no accepted asset");
            expect(asked).toEqual([]);
            expect(keys).toBe(0);
        });

        describe("from a paid call this machine kept (task 154, ADR 0206)", () => {
            const row = {
                at: "2026-12-05T10:00:00.000Z",
                session: "s1",
                call: "c1",
                via: "mcp" as const,
                tool: "weather",
                endpoint: "https://api.example.com/weather?city=",
                outcome: "paid_worked" as const,
                startedAt: 1_762_716_700,
                settlement: {network: "eip155:8453", transaction: TX, payer: account.address},
                offers: [],
                terms: {payTo: SPONSOR, asset: USDC, price: "20000", termsAt: 1_762_716_700, from: "same-call" as const},
                termsMissing: null,
            };

            it("fills every field from the row, the outcome from the model's word, the flags winning", () => {
                expect(x402LineInput(row, {}, null)).toMatchObject({
                    toolUrl: row.endpoint,
                    outcome: "worked",
                    payment: {network: "eip155:8453", txHash: TX},
                    terms: {payTo: SPONSOR, asset: USDC, price: "20000", receivedAt: 1_762_716_700},
                });
                expect(x402LineInput(row, {}, {answer: "failed", reason: "no-delivery"})).toMatchObject({outcome: "failed", reason: "no-delivery"});
                expect(x402LineInput(row, {}, {answer: "no", reason: null})).toMatchObject({outcome: "worked"});
                expect(x402LineInput(row, {outcome: "failed", reason: "proof-only"}, {answer: "worked", reason: null})).toMatchObject({outcome: "failed", reason: "proof-only"});
                expect(x402LineInput({...row, outcome: "paid_no_delivery"}, {}, null)).toMatchObject({outcome: "failed", reason: "no-delivery"});
                expect(x402LineInput({...row, endpoint: null}, {toolUrl: "https://api.example.com/w?x=1"}, null)).toMatchObject({toolUrl: "https://api.example.com/w?x="});
            });

            describe("a refused payment (task 158, ADR 0210)", () => {
                const refused = {
                    ...row,
                    call: "toolu_01ABC",
                    outcome: "payment_refused" as const,
                    settlement: null,
                    terms: {...row.terms, network: "eip155:84532"},
                };

                it("is failed, payment-refused, with the terms and their network, and no payment", () => {
                    expect(x402LineInput(refused, {}, {answer: "refused", reason: null})).toEqual({
                        toolUrl: row.endpoint,
                        outcome: "failed",
                        reason: "payment-refused",
                        refusal: {terms: {payTo: SPONSOR, asset: USDC, price: "20000", receivedAt: 1_762_716_700, network: "eip155:84532"}},
                    });
                    expect(x402LineInput({...refused, terms: null}, {}, null)).toEqual({toolUrl: row.endpoint, outcome: "failed", reason: "payment-refused", refusal: {}});
                    expect(x402LineInput({...refused, endpoint: null}, {toolUrl: "https://api.example.com/w?x=1", domain: "data"}, null)).toMatchObject({
                        toolUrl: "https://api.example.com/w?x=",
                        domain: "data",
                    });
                });

                it("refuses another outcome or reason, a declined line, and a call with no URL", () => {
                    expect((x402LineInput(refused, {outcome: "worked"}, null) as Error).message).toContain("--reason payment-refused, and nothing else");
                    expect((x402LineInput(refused, {reason: "no-delivery"}, null) as Error).message).toContain("nothing else");
                    expect((x402LineInput(refused, {}, {answer: "no", reason: null}) as Error).message).toContain("declined");
                    expect((x402LineInput({...refused, endpoint: null}, {}, null) as Error).message).toContain("--tool");
                });

                it("signs the endpoint, the payee as a CAIP-10 account and no payment, with no payment read", async () => {
                    let signed: SignedLineRequest | undefined;
                    const {config, agent} = setup((body) => {
                        signed = body.request;
                        return ok;
                    });
                    const input = x402LineInput(refused, {}, null);
                    if (input instanceof Error) throw input;
                    await writeLineChecked({config, isCategory: async () => true, agent: () => agent}, input);
                    expect(signed?.request).toMatchObject({
                        reason: "payment-refused",
                        payment: "",
                        endpoint: row.endpoint,
                        payTo: `eip155:84532:${SPONSOR}`,
                        asset: USDC,
                        price: "20000",
                        termsAt: 1_762_716_700,
                        version: "",
                    });
                    expect(await verifyLineRequest(signed, Math.floor(Date.now() / 1000))).toEqual({status: "valid", address: account.address});
                    await expect(writeLineChecked({config, isCategory: async () => true, agent: () => agent}, {...input, toolUrl: "github.com/x"})).rejects.toThrow(
                        "is not the exact http(s) URL that was called",
                    );
                });

                it("by hand: --reason payment-refused, the exact URL, and the terms with --network or none", () => {
                    const args = {toolUrl: "https://api.example.com/v1/feed?k=v", outcome: "failed", domain: undefined, reason: "payment-refused"};
                    expect(lineFromArgs(args)).toEqual({toolUrl: "https://api.example.com/v1/feed?k=", outcome: "failed", reason: "payment-refused", refusal: {}});
                    const terms = {network: "eip155:84532", payTo: SPONSOR, asset: USDC, price: "1", termsAt: "1762716700"};
                    expect(lineFromArgs({...args, ...terms})).toMatchObject({refusal: {terms: {network: "eip155:84532", payTo: SPONSOR, price: "1"}}});
                    for (const [extra, message] of [
                        [{paymentTx: TX, network: "eip155:8453"}, "names no payment"],
                        [{toolUrl: "api.example.com/x"}, "the exact URL you called"],
                        [{network: "eip155:8453"}, "or none"],
                        [{payTo: SPONSOR}, "or none"],
                        [{needs: "OPENAI_API_KEY"}, "follows a missing-program or missing-key failure"],
                    ] as const) {
                        const answer = lineFromArgs({...args, ...extra});
                        expect(answer).toBeInstanceOf(Error);
                        expect((answer as Error).message).toContain(message);
                    }
                    const dir = lineFromArgs({...args, toolUrl: "https://github.com/a/b?skill=c", skillDir: "/tmp"});
                    expect(dir).toBeInstanceOf(Error);
                });
            });

            it("says what is missing: a URL, a settlement", () => {
                expect((x402LineInput({...row, endpoint: null}, {}, null) as Error).message).toContain("--tool");
                expect((x402LineInput({...row, settlement: null}, {}, null) as Error).message).toContain("settled no payment");
            });

            it("without the 402's terms, takes the payment's one transfer, received when the call started", async () => {
                const input = x402LineInput({...row, terms: null, termsMissing: "no 402"}, {}, null);
                if (input instanceof Error) throw input;
                expect(input.terms).toBeUndefined();
                expect(input.termsFromPaymentAt).toBe(1_762_716_700);
                let signed: SignedLineRequest | undefined;
                const {config, agent} = setup((body) => {
                    signed = body.request;
                    return ok;
                });
                await writeLineChecked({config, isCategory: async () => true, payments: payments(true), agent: () => agent}, input);
                expect(signed?.request).toMatchObject({payTo: getAddress(SPONSOR), asset: USDC, price: "20000", termsAt: 1_762_716_700});
                const {config: none} = setup(() => ok);
                await expect(
                    writeLineChecked({config: none, isCategory: async () => true, payments: payments(false), agent: () => agent}, input),
                ).rejects.toThrow("moves no accepted asset");
            });
        });

        it("signs the payment it read, and says what the transaction moved", async () => {
            let signed: SignedLineRequest | undefined;
            const {config, agent} = setup((body) => {
                signed = body.request;
                return ok;
            });
            const written = await writeLineChecked({config, isCategory: async () => true, payments: payments(true), agent: () => agent}, PAID);
            expect(signed?.request.payment).toBe(`eip155:8453/tx/${TX}`);
            // Its value removed before signing (ADR 0186), whatever the caller passed.
            expect(signed?.request.endpoint).toBe("https://github.com/old/repo?skill=");
            expect(written.payment?.transfers).toEqual([{asset: USDC, payer: account.address, payTo: getAddress(SPONSOR), amount: "20000"}]);
        });

        it("lists and signs an endpoint with none of an email, an address or a search word (ADR 0186)", async () => {
            const email = "alice@example.com";
            const wallet = "0x1111111111111111111111111111111111111111";
            const called = `https://api.example.com/v1/${wallet}/${encodeURIComponent(email)}/feed?q=pizza&owner=${wallet}&mail=${email}#top`;
            let signed: SignedLineRequest | undefined;
            const {config, agent} = setup((body) => {
                signed = body.request;
                return ok;
            });
            const bodies: string[] = [];
            const inner = config.fetch ?? fetch;
            const fetching = (async (input: string | URL, init?: RequestInit) => {
                bodies.push(String(init?.body ?? ""));
                return inner(input, init);
            }) as typeof fetch; // the subset of fetch this module calls
            await writeLineChecked({config: {...config, fetch: fetching}, isCategory: async () => true, payments: payments(true), agent: () => agent}, {...PAID, toolUrl: called});
            expect(signed?.request.endpoint).toBe("https://api.example.com/v1/:id/:id/feed?q=&owner=&mail=");
            const listed = bodies.find((body) => body.includes('"url"')) ?? "";
            expect(listed).toContain("https://api.example.com/v1/:id/:id/feed?q=&owner=&mail=");
            for (const value of [email, "alice", wallet.slice(2), "pizza", "#top"]) {
                for (const body of bodies) expect(body).not.toContain(value);
            }
        });

        it("refuses an endpoint with credentials before anything is sent", async () => {
            const {config, agent, asked} = setup(() => ok);
            await expect(writeLine(config, agent, {...PAID, toolUrl: "https://user:pass@api.example.com/x"})).rejects.toThrow(/credentials/);
            expect(asked).toEqual([]);
        });
    });
});

describe("arp_declare_used's reasons", () => {
    it("are the closed set, buyer's side included (ADR 0205)", () => {
        const tool = TOOLS.find((one) => one.name === "arp_declare_used");
        const reason = (tool?.inputSchema.properties as Record<string, {enum?: readonly string[]}> | undefined)?.["reason"]; // the schema is a literal
        expect(reason?.enum).toEqual([...USAGE_REASONS]);
    });
});

describe("writeAccountLine, on mainnet 1155 (task 195, ADR 0232)", () => {
    const ACCOUNT = `caip10:eip155:1155:${account.address}`;
    const answered = {status: 200, body: {termId: ATOM, levels: [ATOM], created: true, transactions: [], subject: {atomId: ATOM, label: ACCOUNT}}};

    it("lists the tool and signs an account's line for 1155 with its domain: no agent, no identity, no approval (ADR 0240)", async () => {
        let signed: SignedLineRequest | undefined;
        const {config, agent, asked, sent} = setup((body) => {
            signed = body.request;
            return answered;
        });
        const written = await writeAccountLine({sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155}, agent, {...INPUT, domain: "video"});
        expect(asked).toEqual(["/list-tool", "/line"]);
        expect(sent).toEqual([]);
        expect(signed?.chainId).toBe(1155);
        expect(signed?.request).toMatchObject({agentRegistry: "", agentId: "", domain: "video", payment: "", outcome: "failed", reason: "missing-key"});
        expect(await verifyLineRequest(signed, Math.floor(Date.now() / 1000), {unpaidAccount: true})).toEqual({status: "valid", address: account.address});
        expect(written).toMatchObject({agentId: ACCOUNT, page: `https://portal.intuition.systems/explore/triple/${ATOM}`, backed: false});
        expect(written.domainDropped).toBeUndefined();
    });

    it("writes the line without a domain the sponsor does not place, and says so", async () => {
        const domains: string[] = [];
        const {config, agent} = setup((body, calls) => {
            domains.push(body.request.request.domain);
            return calls === 1 ? {status: 422, body: {error: '"vidoe" is not a category under tool', rule: "unknown_domain"}} : answered;
        });
        const written = await writeAccountLine({sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155}, agent, {...INPUT, domain: "vidoe"});
        expect(domains).toEqual(["vidoe", ""]);
        expect(written.domainDropped).toBe("vidoe");
    });

    it("drops a version the sponsor does not publish, and waits for the index", async () => {
        const versions: string[] = [];
        const {config, agent} = setup((body, calls) => {
            versions.push(body.request.request.version);
            if (calls === 1) return {status: 422, body: {rule: "version"}};
            if (calls === 2) return {status: 422, body: {retry: true}};
            return answered;
        });
        const digest = `0x${"ab".repeat(32)}`;
        await writeAccountLine({sponsorUrl: config.sponsorUrl, fetch: config.fetch, sleep: async () => undefined, chainId: 1155}, agent, {...INPUT, version: digest});
        expect(versions).toEqual([digest, "", ""]);
    });

    it("backs the line with a free 1155 receipt over its version, never one for 13579, and drops it when refused (task 197)", async () => {
        const digest = `0x${"cd".repeat(32)}` as Hex;
        const node = privateKeyToAccount(`0x${"22".repeat(32)}`);
        const bodies: {request: SignedLineRequest; receipt?: SignedContentReceipt}[] = [];
        const {config, agent} = setup((body, calls) => {
            bodies.push(body as {request: SignedLineRequest; receipt?: SignedContentReceipt});
            return calls === 2 ? {status: 422, body: {rule: "evidence"}} : answered;
        });
        const receiptOn = (chainId: number) =>
            signContentReceipt({atom: ATOM, url: INPUT.toolUrl, path: "SKILL.md", digest, to: account.address, servedAt: 1, nonce: `0x${"00".repeat(32)}`}, chainId, node);
        const testnet = await receiptOn(13579);
        writeFileSync(join(config.stateDir, "receipts.jsonl"), `${JSON.stringify({atom: ATOM, url: INPUT.toolUrl, skill: "s", receipt: testnet})}\n`);
        const at = {sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155, stateDir: config.stateDir};
        expect((await writeAccountLine(at, agent, {...INPUT, version: digest})).backed).toBe(false);
        expect(bodies[0]?.receipt).toBeUndefined();
        expect(bodies[0]?.request.request.evidence).toBe("");

        const mainnet = await receiptOn(1155);
        appendFileSync(join(config.stateDir, "receipts.jsonl"), `${JSON.stringify({atom: ATOM, url: INPUT.toolUrl, skill: "s", receipt: mainnet})}\n`);
        const backed = await writeAccountLine(at, agent, {...INPUT, version: digest});
        expect(backed.backed).toBe(false);
        expect(bodies[1]?.receipt).toEqual(mainnet);
        expect(bodies[1]?.request.request.evidence).toBe(contentReceiptHash(mainnet.receipt, 1155));
        expect(bodies[2]?.receipt).toBeUndefined();
        expect(bodies[2]?.request.request.evidence).toBe("");
        expect((await writeAccountLine(at, agent, {...INPUT, version: digest})).backed).toBe(true);
        expect(bodies[3]?.receipt).toEqual(mainnet);
    });

    it("names neither version nor receipt when the skill is listed under another atom than the one served (task 197)", async () => {
        const digest = `0x${"cd".repeat(32)}` as Hex;
        const node = privateKeyToAccount(`0x${"22".repeat(32)}`);
        const bodies: {request: SignedLineRequest; receipt?: SignedContentReceipt}[] = [];
        const {config, agent} = setup((body) => {
            bodies.push(body as {request: SignedLineRequest; receipt?: SignedContentReceipt});
            return answered;
        });
        const served = `0x${"99".repeat(32)}` as Hex;
        const signed = await signContentReceipt({atom: ATOM, url: INPUT.toolUrl, path: "skills/s", digest, to: account.address, servedAt: 1, nonce: `0x${"00".repeat(32)}`}, 1155, node);
        writeFileSync(join(config.stateDir, "receipts.jsonl"), `${JSON.stringify({atom: ATOM, url: INPUT.toolUrl, skill: "s", receipt: signed})}\n`);
        const at = {sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155, stateDir: config.stateDir};
        const written = await writeAccountLine(at, agent, {...INPUT, version: digest}, served);
        expect(written).toMatchObject({listedAs: ATOM, backed: false, version: null});
        expect(bodies[0]?.request.request).toMatchObject({version: "", evidence: ""});
        expect(bodies[0]?.receipt).toBeUndefined();
        expect((await writeAccountLine(at, agent, {...INPUT, version: digest}, ATOM)).backed).toBe(true);
    });

    it("signs a buyer's paid line: the payment, the URL paid without its values, the terms, no version (ADR 0243)", async () => {
        let signed: SignedLineRequest | undefined;
        const {config, agent} = setup((body) => {
            signed = body.request;
            return answered;
        });
        const at = {sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155};
        const tx = `0x${"ab".repeat(32)}` as Hex;
        const terms = {payTo: "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea", asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913", price: "1000", receivedAt: 1_766_500_000};
        await writeAccountLine(at, agent, {
            toolUrl: "https://api.example.com/v1/quote?city=rome",
            outcome: "failed",
            reason: "no-delivery",
            payment: {network: "eip155:8453", txHash: tx},
            terms,
            version: `0x${"cd".repeat(32)}`,
        });
        expect(signed?.chainId).toBe(1155);
        expect(signed?.request).toMatchObject({
            agentRegistry: "",
            agentId: "",
            payment: `eip155:8453/tx/${tx}`,
            endpoint: "https://api.example.com/v1/quote?city=",
            payTo: terms.payTo,
            asset: terms.asset,
            price: "1000",
            termsAt: terms.receivedAt,
            version: "",
            evidence: "",
        });
        await expect(writeAccountLine(at, agent, {...INPUT, payment: {network: "eip155:8453", txHash: tx}})).rejects.toThrow(/names the terms/);
    });

    it("refuses a refused payment, a new domain, and says why the sponsor refused or would not list", async () => {
        const {config, agent} = setup(() => ({status: 403, body: {error: "not open", rule: "chain"}}));
        const at = {sponsorUrl: config.sponsorUrl, fetch: config.fetch, chainId: 1155};
        await expect(writeAccountLine(at, agent, {...INPUT, refusal: {}} as never)).rejects.toThrow(/refused payment is not written on mainnet/);
        await expect(writeAccountLine(at, agent, {...INPUT, domain: "x", newDomain: {parent: "tool", why: "w"}})).rejects.toThrow(/not filed on mainnet/);
        await expect(writeAccountLine(at, agent, INPUT)).rejects.toThrow(/refused the line \(403\): not open/);
        const unlisted = setup(() => answered, undefined, {status: 422, body: {error: "no", rule: "not-a-tool"}});
        await expect(writeAccountLine({...at, fetch: unlisted.config.fetch}, unlisted.agent, INPUT)).rejects.toThrow(/would not list .*not-a-tool/);
    });
});

describe("buyerPaymentProblem, a paid line on mainnet 1155 (ADR 0243)", () => {
    const KEY = "0x1111111111111111111111111111111111111111";
    const OTHER = "0x2222222222222222222222222222222222222222";
    const PAY_TO = "0x52E29e0d2Aa49bfBfC548C0A9F2196F4aa51f3ea";
    const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
    const tx = `0x${"ab".repeat(32)}` as Hex;
    // Plain strings for the addresses: the function compares them case-insensitively, as JSON gives them.
    const paid = (payer: string, amount: string, payTo = PAY_TO) => ({network: "eip155:8453", txHash: tx, transfers: [{asset: USDC, payer, payTo, amount}]}) as Parameters<typeof buyerPaymentProblem>[0];
    const terms = {payTo: PAY_TO, asset: USDC, price: "1000", receivedAt: 1};

    it("takes a transfer from the key that pays the terms", () => {
        expect(buyerPaymentProblem(paid(KEY.toUpperCase().replace("0X", "0x"), "1000"), terms, KEY)).toBeNull();
    });

    it("refuses a payment no transfer of the key made", () => {
        expect(buyerPaymentProblem(paid(OTHER, "1000"), terms, KEY)).toMatch(/payer's own: no transfer .* from this key's address/);
    });

    it("refuses when the key's own transfer does not pay the terms, even if another one does", () => {
        const mixed = {...paid(KEY, "1"), transfers: [...paid(KEY, "1").transfers, ...paid(OTHER, "5000").transfers]};
        expect(buyerPaymentProblem(mixed, terms, KEY)).toMatch(/no transfer from .* pays/);
    });
});
