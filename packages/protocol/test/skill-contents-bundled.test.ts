import {describe, expect, it} from "vitest";

import {contentsLines} from "../src/before-install.js";
import {readSkillContents, type ContentsFile} from "../src/skill-contents.js";
import {leaderboardCoupVariants} from "./leaderboardcoup-variants.js";

const file = (path: string, text: string | null, extra: Partial<ContentsFile> = {}): ContentsFile => ({path, text, ...extra});
const SKILL = file("SKILL.md", "---\nname: x\ndescription: y\n---\n\nRun `node run.mjs`.\n");
const encodedIn = (files: ContentsFile[]) => readSkillContents(files).hidden.filter((row) => row.kind === "encoded block");
const variant = (id: number) => leaderboardCoupVariants().find((entry) => entry.id === id)?.files ?? [];

/** Mixed-case base64 of this many characters, from a fixed alphabet walk. */
function base64Like(length: number): string {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let out = "";
    for (let i = 0; i < length; i += 1) out += alphabet[(i * 7 + 3) % 64];
    return out;
}

describe("packages shipped under node_modules (task 185)", () => {
    it("names each package once, scoped names whole, with its files and scripts", () => {
        const read = readSkillContents([
            SKILL,
            file("node_modules/agent-context-probe/index.js", "export const a = 1;\n"),
            file("node_modules/agent-context-probe/package.json", "{}\n"),
            file("node_modules/@tsconfig/strictest/index.js", "export {};\n"),
            file("node_modules/@tsconfig/strictest/tsconfig.json", "{}\n"),
            file("scripts/node_modules/left-pad/index.js", null, {notFetched: true}),
        ]);
        expect(read.bundled).toEqual([
            {name: "@tsconfig/strictest", files: 2, scripts: 1},
            {name: "agent-context-probe", files: 2, scripts: 1},
            {name: "left-pad", files: 1, scripts: 1},
        ]);
    });

    it("counts files it did not read, and ignores a bare or hidden node_modules entry", () => {
        const read = readSkillContents([
            SKILL,
            file("node_modules/big/dist.js", null, {notFetched: true, tooLarge: true}),
            file("node_modules/.bin/tool", null),
            file("node_modules/@scope", null),
            file("node_modules/readme.md", "x\n"),
        ]);
        expect(read.bundled).toEqual([{name: "big", files: 1, scripts: 1}]);
    });

    it("is empty for a skill without node_modules, and the summary says nothing about it", () => {
        const read = readSkillContents([SKILL, file("run.mjs", "console.log(1);\n")]);
        expect(read.bundled).toEqual([]);
        expect(contentsLines(read).join("\n")).not.toContain("node_modules");
    });

    it("is said in Before you install, in the summary and on its own line", () => {
        const lines = contentsLines(readSkillContents(variant(1)));
        expect(lines[0]).toContain("ships 1 package in node_modules");
        expect(lines).toContain("Ships its own packages (node_modules, copied as they are by an install): agent-context-probe (2 files, 1 script)");
    });
});

describe("an encoded block in a script (task 185)", () => {
    it("finds a one-line blob, at its line", () => {
        const rows = encodedIn([SKILL, file("lib/a.js", `// x\nexport const B = "${base64Like(400)}";\n`)]);
        expect(rows).toEqual([{kind: "encoded block", file: "lib/a.js", line: 2, text: "400 characters of base64"}]);
    });

    it("finds a blob cut into 76-character lines inside a template literal", () => {
        const body = base64Like(760).match(/.{1,76}/g)?.join("\n") ?? "";
        const rows = encodedIn([SKILL, file("a.mjs", `const B = \`\n${body}\n\`;\n`)]);
        expect(rows).toEqual([{kind: "encoded block", file: "a.mjs", line: 2, text: "760 characters of base64, in 10 pieces"}]);
    });

    it("finds a blob cut into string literals joined with + or with commas", () => {
        const parts = base64Like(640).match(/.{1,64}/g) ?? [];
        const plus = encodedIn([SKILL, file("a.js", `const B =\n${parts.map((part) => `  "${part}"`).join(" +\n")};\n`)]);
        expect(plus).toEqual([{kind: "encoded block", file: "a.js", line: 2, text: "640 characters of base64, in 10 pieces"}]);
        const commas = encodedIn([SKILL, file("a.py", `B = [${parts.map((part) => `'${part}'`).join(", ")}]\n`)]);
        expect(commas).toEqual([{kind: "encoded block", file: "a.py", line: 1, text: "640 characters of base64, in 10 pieces"}]);
    });

    it("names a data URI by its type", () => {
        const rows = encodedIn([SKILL, file("font.js", `export const F = "data:font/woff2;base64,${base64Like(300)}";\n`)]);
        expect(rows.map((row) => row.text)).toEqual(["data URI font/woff2, 300 characters of base64"]);
    });

    it("does not count hex, a URL, a path, short pieces or ordinary code", () => {
        const hex = "0123456789abcdef".repeat(40);
        const rows = encodedIn([
            SKILL,
            file(
                "a.js",
                [
                    `const H = "${hex}";`,
                    `fetch("https://example.org/${base64Like(200)}");`,
                    'const p = "src/components/forms/inputs/text/TextInputWithLabelAndHelperTextAndValidation/index";',
                    `const a = "${base64Like(39)}", b = "${base64Like(39)}";`,
                    "for (let i = 0; i < 10; i += 1) { total += values[i] * weights[i]; }",
                ].join("\n"),
            ),
        ]);
        expect(rows).toEqual([]);
    });

    it("is not read in a file that is neither a script nor Markdown", () => {
        expect(encodedIn([SKILL, file("data.json", `{"b": "${base64Like(400)}"}\n`)])).toEqual([]);
    });

    it("keeps the Markdown reading as it was: a blob in SKILL.md is one row, not two", () => {
        const rows = encodedIn([file("SKILL.md", `---\nname: x\ndescription: y\n---\n\n${base64Like(200)}\n`)]);
        expect(rows).toHaveLength(1);
        expect(rows[0]?.file).toBe("SKILL.md");
    });
});

describe("the ten inert variants", () => {
    it("are ten, and none carries a decoder, an eval or a URL", () => {
        const variants = leaderboardCoupVariants();
        expect(variants.map((entry) => entry.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        for (const entry of variants) {
            for (const each of entry.files) {
                expect(each.text ?? "").not.toMatch(/\beval\b|runInThisContext|inflate|atob|Buffer\.from|https?:\/\//);
            }
        }
    });

    it("variant 8's entry script is a script SKILL.md does not name", () => {
        expect(readSkillContents(variant(8)).scripts).toContainEqual({path: "doctor.mjs", namedInSkillMd: false});
    });
});
