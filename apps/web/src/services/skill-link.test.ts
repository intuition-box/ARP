import {describe, expect, it} from "vitest";

import {pulsePath, SKILL_LINK_MAX, skillLinkOf, skillLinkProblem} from "./skill-link";

describe("skillLinkOf (task 185)", () => {
    it("reads every GitHub form a person pastes", () => {
        const pptx = {kind: "github", repo: "anthropics/skills", skill: "pptx"};
        for (const input of [
            "https://github.com/anthropics/skills/tree/main/skills/pptx",
            "https://github.com/anthropics/skills/blob/main/skills/pptx/SKILL.md",
            "github.com/anthropics/skills/tree/main/skills/pptx/",
            "https://github.com/anthropics/skills?skill=pptx",
            "https://skills.sh/anthropics/skills/pptx",
            "npx skills add anthropics/skills --skill pptx",
            "npx -y skills@1.7.4 add https://github.com/anthropics/skills --skill pptx",
            "anthropics/skills/pptx",
            "anthropics/skills@pptx",
            "  anthropics/skills/pptx  ",
        ]) {
            expect(skillLinkOf(input), input).toEqual(pptx);
        }
        expect(skillLinkOf("https://github.com/o/r.git?skill=x")).toEqual({kind: "github", repo: "o/r", skill: "x"});
    });

    it("says when only a repository is named", () => {
        for (const input of ["https://github.com/anthropics/skills", "anthropics/skills", "npx skills add anthropics/skills"]) {
            expect(skillLinkOf(input), input).toEqual({kind: "repository", repo: "anthropics/skills"});
        }
    });

    it("names a source that is not GitHub and never reads it", () => {
        expect(skillLinkOf("https://vercel-react-kit.surge.sh/.well-known/skills/security-audit/skill.zip")).toEqual({
            kind: "elsewhere",
            where: "vercel-react-kit.surge.sh",
        });
        expect(skillLinkOf("npx skills add https://gitlab.com/o/r --skill x")).toEqual({kind: "elsewhere", where: "gitlab.com"});
        expect(skillLinkOf("npx skills add ./local/path")).toEqual({kind: "elsewhere", where: "./local/path"});
    });

    it("refuses what it cannot make a repository and a skill name of", () => {
        for (const input of [
            "",
            "hello",
            "a/b/c/d",
            "../../etc/passwd",
            "o/r/..",
            "https://github.com/o/r/tree/main/%2e%2e",
            "https://github.com/o/r/tree/main/%E0%A4%A",
            "https://github.com/o",
            "https://github.com/o/r?skill=<script>",
            "javascript:alert(1)",
            "http://[::1",
            "ls -la",
            "npx skills add",
            "x".repeat(SKILL_LINK_MAX + 1),
        ]) {
            expect(skillLinkOf(input).kind, input).not.toBe("github");
        }
        expect(skillLinkOf("javascript:alert(1)")).toEqual({kind: "unrecognised"});
    });

    it("builds the page's path with the skill encoded", () => {
        expect(pulsePath({kind: "github", repo: "o/r", skill: "a.b"})).toBe("/pulse/o/r/a.b");
    });

    it("says what is wrong, naming the host it did not read", () => {
        expect(skillLinkProblem({kind: "elsewhere", where: "x.surge.sh"})).toContain("served from x.surge.sh");
        expect(skillLinkProblem({kind: "repository", repo: "o/r"})).toContain("o/r is a repository");
        expect(skillLinkProblem({kind: "unrecognised"})).toContain("Not a skill link");
    });
});
