import {describe, expect, it} from "vitest";

import {beforeInstall, beforeInstallSummary, contentsLines} from "../src/before-install.js";
import {readSkillContents, type ContentsFile} from "../src/skill-contents.js";
import {fallsBackFrom, keysIn} from "../src/skill-needs.js";

/** A file read whole: what `readSkillContents` takes and what `keysIn` and `fallsBackFrom` take. */
const file = (path: string, text: string): ContentsFile & {text: string} => ({path, text});
const skill = (body: string) => file("SKILL.md", `---\nname: x\ndescription: y\n---\n\n${body}\n`);
const lines = (...rows: string[]) => rows.join("\n");

/**
 * Excerpts of `skills/brainstorming/scripts/server.cjs` in obra/superpowers at
 * 522986dabe61efd8bee711a6ffe30df679cf6195 (read 2026-12-15, MIT), at their own line numbers' order:
 * every line of the file that names `BRAINSTORM_TOKEN`, with the function around the read.
 */
const BRAINSTORM_SERVER = lines(
    "#!/usr/bin/env node",
    "const HOST = process.env.BRAINSTORM_HOST || '127.0.0.1';",
    "// Persisted alongside the port (BRAINSTORM_TOKEN_FILE) so a restart keeps the",
    "const TOKEN_FILE = process.env.BRAINSTORM_TOKEN_FILE || null;",
    "function initialToken() {",
    "  if (process.env.BRAINSTORM_TOKEN) {",
    "    return { value: process.env.BRAINSTORM_TOKEN, source: 'env' };",
    "  }",
    "  if (TOKEN_FILE) {",
    "    try {",
    "      const t = fs.readFileSync(TOKEN_FILE, 'utf-8').trim();",
    "    } catch (e) { /* no prior token recorded */ }",
    "  }",
    "  return { value: generateToken(), source: 'generated' };",
    "}",
    "const tokenInfo = initialToken();",
    "server.on('error', (err) => {",
    "    if (err.code === 'EADDRINUSE' && !triedFallback) {",
    "      if (tokenSource === 'env') {",
    "        console.error('Server failed to bind: preferred port is in use and BRAINSTORM_TOKEN is set; refusing fallback with explicit token');",
    "        process.exit(1);",
    "      }",
    "    }",
    "});",
);
const BRAINSTORM = [
    skill("Start the visual companion with `scripts/start-server.sh`."),
    file("scripts/server.cjs", BRAINSTORM_SERVER),
];

const viewOf = (files: ContentsFile[]) => {
    const contents = readSkillContents(files);
    return {contents, view: beforeInstall({...contents, skipped: contents.read.skipped})};
};

describe("an optional key (task 168)", () => {
    it("reads brainstorming's BRAINSTORM_TOKEN as optional, at the line that names it, and says no keys", () => {
        const {contents, view} = viewOf(BRAINSTORM);
        expect(contents.keys).toEqual([{name: "BRAINSTORM_TOKEN", why: "optional", file: "scripts/server.cjs", line: 6}]);
        expect(beforeInstallSummary(view)).toMatch(/^no keys · /);
        expect(contentsLines(contents).find((line) => line.startsWith("Asks for:"))).toMatch(
            /^Asks for: no keys; optional key: BRAINSTORM_TOKEN \(scripts\/server\.cjs:6\)/,
        );
    });

    it.each([
        ["`||` with a value", "const k = process.env.X_API_KEY || 'local';"],
        ["`??` with a value", "const k = process.env.X_API_KEY ?? defaults.key;"],
        ["a ternary", "const k = process.env.X_API_KEY ? use(process.env.X_API_KEY) : null;"],
        ["a Python default", "k = os.environ.get('X_API_KEY', 'local')"],
        ["Python's or", "k = os.getenv('X_API_KEY') or 'local'"],
        ["a shell default", 'k="${X_API_KEY:-local}"'],
        ["a shell use-if-set", 'set -- ${X_API_KEY:+--key "$X_API_KEY"}'],
        ["a Ruby fetch default", "k = ENV.fetch('X_API_KEY', 'local')"],
        ["a Ruby fetch block", "k = ENV.fetch('X_API_KEY') { 'local' }"],
    ])("reads %s as a fallback", (_shape, code) => {
        const ext = code.startsWith("k =") ? (code.includes("ENV") ? "rb" : "py") : code.includes("$") && !code.includes("process") ? "sh" : "js";
        expect(fallsBackFrom([file(`scripts/run.${ext}`, code)], "X_API_KEY")).toBe(true);
    });

    it("reads a Python condition with its block as a fallback", () => {
        const code = lines("if os.getenv('X_API_KEY'):", "    k = os.getenv('X_API_KEY')", "k = None");
        expect(fallsBackFrom([file("scripts/run.py", code)], "X_API_KEY")).toBe(true);
    });

    it("keeps a key with no fallback asked for", () => {
        expect(fallsBackFrom([file("scripts/run.js", "const k = process.env.X_API_KEY;")], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("scripts/run.py", "k = os.environ['X_API_KEY']")], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("scripts/run.sh", 'curl -H "key: $X_API_KEY" x')], "X_API_KEY")).toBe(false);
    });

    it("keeps a key asked for when one read of several has no fallback", () => {
        const code = lines("const a = process.env.X_API_KEY || 'local';", "send(process.env.X_API_KEY);");
        expect(fallsBackFrom([file("scripts/run.js", code)], "X_API_KEY")).toBe(false);
    });

    it("does not take an empty default for a fallback", () => {
        for (const code of [
            "const k = process.env.X_API_KEY || '';",
            "const k = process.env.X_API_KEY ?? undefined;",
            "k = os.environ.get('X_API_KEY', '')",
            "k = os.getenv('X_API_KEY') or None",
        ]) {
            expect(fallsBackFrom([file(code.startsWith("k =") ? "scripts/run.py" : "scripts/run.js", code)], "X_API_KEY")).toBe(false);
        }
        expect(fallsBackFrom([file("scripts/run.sh", 'k="${X_API_KEY:-}"')], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("scripts/run.sh", 'k="${X_API_KEY:?set it}"')], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("scripts/run.sh", 'k="${X_API_KEY}"')], "X_API_KEY")).toBe(false);
    });

    it("keeps a key asked for when a line names it beside a stop, or the guard's other branch stops", () => {
        const throws = lines("const k = process.env.X_API_KEY || 'x';", "if (!k) throw new Error('X_API_KEY is required');");
        expect(fallsBackFrom([file("scripts/run.js", throws)], "X_API_KEY")).toBe(false);
        const elseStops = lines("if (process.env.X_API_KEY) {", "  go(process.env.X_API_KEY);", "} else {", "  process.exit(1);", "}");
        expect(fallsBackFrom([file("scripts/run.js", elseStops)], "X_API_KEY")).toBe(false);
    });

    it("reads a one-line guard, and a guard whose body is the next line", () => {
        expect(fallsBackFrom([file("scripts/run.js", "if (process.env.X_API_KEY) use(process.env.X_API_KEY);")], "X_API_KEY")).toBe(true);
        const nextLine = lines("if (process.env.X_API_KEY)", "  use(process.env.X_API_KEY);", "go();");
        expect(fallsBackFrom([file("scripts/run.js", nextLine)], "X_API_KEY")).toBe(true);
    });

    it("keeps a negated condition or an unknown shape asked for", () => {
        expect(fallsBackFrom([file("scripts/run.js", "if (!process.env.X_API_KEY) { warn(); }")], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("scripts/run.ps1", "$k = $env:X_API_KEY")], "X_API_KEY")).toBe(false);
    });

    it("needs a read in a script: a name in a test, a README or a data file proves nothing", () => {
        expect(fallsBackFrom([file("tests/run.test.js", "process.env.X_API_KEY || 'x'")], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("README.md", "process.env.X_API_KEY || 'x'")], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("config.json", '{"X_API_KEY": "x"}')], "X_API_KEY")).toBe(false);
        expect(fallsBackFrom([file("bin/run", "#!/usr/bin/env node\nconst k = process.env.X_API_KEY || 'x';")], "X_API_KEY")).toBe(true);
    });

    it("keeps a key SKILL.md names, even in prose, and one it tells you to set", () => {
        const code = file("scripts/run.js", "const k = process.env.X_API_KEY || 'local';");
        expect(keysIn([skill("Uses X_API_KEY when present."), code], ["X_API_KEY"])).toEqual([
            {name: "X_API_KEY", why: "secret", file: "SKILL.md", line: 6},
        ]);
        expect(keysIn([skill("`export X_API_KEY=...`"), code], ["X_API_KEY"])[0]?.why).toBe("secret");
        expect(keysIn([skill("Nothing to set."), code], ["X_API_KEY"])[0]?.why).toBe("optional");
    });

    it("lists required keys first, then the optional ones, and still names the service an optional key reaches", () => {
        const {contents, view} = viewOf([
            skill("Set `GEMINI_API_KEY`."),
            file("scripts/run.js", lines("const g = process.env.GEMINI_API_KEY;", "const o = process.env.OPENAI_API_KEY || localModel();")),
        ]);
        expect(beforeInstallSummary(view)).toMatch(/^1 key · 2 paid services/);
        expect(contentsLines(contents).find((line) => line.startsWith("Asks for:"))).toBe(
            "Asks for: GEMINI_API_KEY (SKILL.md:6); optional key: OPENAI_API_KEY (scripts/run.js:2)",
        );
    });

    it("says optional keys in the plural", () => {
        const {contents} = viewOf([
            skill("Nothing to set."),
            file("scripts/run.js", lines("const a = process.env.A_TOKEN || 'x';", "const b = process.env.B_TOKEN ?? 'y';")),
        ]);
        expect(contentsLines(contents).find((line) => line.startsWith("Asks for:"))).toBe(
            "Asks for: no keys; optional keys: A_TOKEN (scripts/run.js:1), B_TOKEN (scripts/run.js:2)",
        );
    });
});
