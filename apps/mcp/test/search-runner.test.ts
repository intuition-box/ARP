import {mkdirSync, mkdtempSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {describe, expect, it} from "vitest";

import {NO_NODE_RUNNER, nodeOnPath, orDirect, runBundledSearch, searchRunners} from "../src/handlers/pulse.js";
import {runSearch, SearchFailure} from "../src/search-run.js";

/** Task 166: Claude Desktop's built-in runtime refuses to start a script with its own executable. */
const HOST_REFUSAL = new SearchFailure("the search package exited with code ERR_MCP_NODE_HOST_NOT_NODE", "ERR_MCP_NODE_HOST_NOT_NODE");
const INVOCATION = {file: "", args: ["/opt/arp/skills-cli.js", "find", "video"], cwd: "/private/cli", env: {HOME: "/private/cli"}};
const LIMIT = {timeoutMs: 10_000, stop: new AbortController().signal};

describe("which Node starts the bundled search (task 166)", () => {
    it("finds node on PATH by looking, skipping relative directories and node_modules/.bin, node.exe on Windows", () => {
        const root = mkdtempSync(join(tmpdir(), "arp-node-"));
        const planted = join(root, "project", "node_modules", ".bin");
        const real = join(root, "bin");
        for (const dir of [planted, real]) {
            mkdirSync(dir, {recursive: true});
            writeFileSync(join(dir, "node"), "");
        }
        expect(nodeOnPath(`relative:${planted}:${real}`, "linux")).toBe(join(real, "node"));
        expect(nodeOnPath(`${planted}`, "linux")).toBeNull();
        expect(nodeOnPath(undefined, "linux")).toBeNull();
        expect(nodeOnPath(`C:\\nowhere;relative`, "win32")).toBeNull();
    });

    it("tries this server's executable first when it is Node, and only node on PATH under Desktop's runtime", () => {
        expect(searchRunners({execPath: "/usr/bin/node", ownRuns: true, node: "/usr/local/bin/node"})).toEqual(["/usr/bin/node", "/usr/local/bin/node"]);
        expect(searchRunners({execPath: "C:\\Claude\\claude.exe", ownRuns: false, node: "C:\\node\\node.exe"})).toEqual(["C:\\node\\node.exe"]);
        expect(searchRunners({execPath: "/usr/bin/node", ownRuns: true, node: "/usr/bin/node"})).toEqual(["/usr/bin/node"]);
        expect(searchRunners({execPath: "C:\\Claude\\claude.exe", ownRuns: false, node: null})).toEqual([]);
    });

    it("moves to node on PATH when the host refuses to start its own executable, and remembers the refusal", async () => {
        const tried: string[] = [];
        const refused: string[] = [];
        const output = await runBundledSearch(
            INVOCATION,
            {execPath: "C:\\Claude\\claude.exe", ownRuns: true, node: "C:\\node\\node.exe"},
            async ({file, args}) => {
                tried.push(file);
                if (file === "C:\\Claude\\claude.exe") throw HOST_REFUSAL;
                expect(args).toEqual(INVOCATION.args);
                return "owner/repo@skill 12 installs";
            },
            (runner) => refused.push(runner),
        );
        expect(output).toBe("owner/repo@skill 12 installs");
        expect(tried).toEqual(["C:\\Claude\\claude.exe", "C:\\node\\node.exe"]);
        expect(refused).toEqual(["C:\\Claude\\claude.exe"]);
    });

    it("says what to install when the host refuses and no node is on PATH, never the host's raw code", async () => {
        const run = async () => {
            throw HOST_REFUSAL;
        };
        await expect(runBundledSearch(INVOCATION, {execPath: "C:\\Claude\\claude.exe", ownRuns: true, node: null}, run, () => {})).rejects.toThrow(NO_NODE_RUNNER);
        await expect(runBundledSearch(INVOCATION, {execPath: "C:\\Claude\\claude.exe", ownRuns: false, node: null}, run, () => {})).rejects.toThrow(NO_NODE_RUNNER);
        // A node on PATH that could not start either gives its own cause.
        await expect(runBundledSearch(INVOCATION, {execPath: "C:\\Claude\\claude.exe", ownRuns: true, node: "C:\\node\\node.exe"}, run, () => {})).rejects.toBe(HOST_REFUSAL);
    });

    it("does not retry a search that started: a failure, a time-out or a cancel is the answer", async () => {
        const started = new SearchFailure("the search package did not answer within 10 s");
        const tried: string[] = [];
        const run = async ({file}: {file: string}) => {
            tried.push(file);
            throw started;
        };
        await expect(runBundledSearch(INVOCATION, {execPath: "/usr/bin/node", ownRuns: true, node: "/usr/local/bin/node"}, run, () => {})).rejects.toBe(started);
        expect(tried).toEqual(["/usr/bin/node"]);
    });

    it("with real processes: an executable that cannot start is passed over for a Node that can", async () => {
        const dir = mkdtempSync(join(tmpdir(), "arp-search-"));
        const script = join(dir, "skills-cli.js");
        writeFileSync(script, "console.log(process.argv.slice(2).join(' '));\n");
        const invocation = {file: "", args: [script, "find", "video"], cwd: dir, env: {HOME: dir}};
        const output = await runBundledSearch(
            invocation,
            {execPath: join(dir, "claude.exe"), ownRuns: true, node: process.execPath},
            (each) => runSearch(each, LIMIT),
            () => {},
        );
        expect(output.trim()).toBe("find video");
    });

    it("marks a process that could not start, and only that, as a spawn failure", async () => {
        const dir = mkdtempSync(join(tmpdir(), "arp-search-"));
        const missing = await runSearch({file: join(dir, "absent"), args: [], cwd: dir, env: {}}, LIMIT).catch((error: unknown) => error);
        expect(missing).toBeInstanceOf(SearchFailure);
        expect((missing as SearchFailure).spawnCode).toBe("ENOENT"); // narrowed by the line above
        const exited = await runSearch({file: process.execPath, args: ["-e", "process.exit(3)"], cwd: dir, env: {}}, LIMIT).catch((error: unknown) => error);
        expect((exited as SearchFailure).spawnCode).toBeUndefined(); // a SearchFailure, as runSearch rejects with nothing else
    });
});

describe("orDirect (task 186)", () => {
    it("asks skills.sh itself only when no runner could start the copy", async () => {
        await expect(orDirect(new SearchFailure(NO_NODE_RUNNER), async () => "direct")).resolves.toBe("direct");
        let asked = false;
        const direct = async () => {
            asked = true;
            return "direct";
        };
        await expect(orDirect(new SearchFailure("the search timed out after 8 s"), direct)).rejects.toThrow("timed out");
        await expect(orDirect(new SearchFailure("spawn refused", "EACCES"), direct)).rejects.toThrow("spawn refused");
        await expect(orDirect(new Error(NO_NODE_RUNNER), direct)).rejects.toThrow(NO_NODE_RUNNER);
        expect(asked).toBe(false);
    });
});
