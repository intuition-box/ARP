import {describe, expect, it} from "vitest";

import withdrawnSources from "../../../data/catalogue/withdrawn-sources.json";
import {isWithdrawnSource, splitWithdrawn, withdrawnSet} from "../src/withdrawn.js";

describe("withdrawn sources (task 188)", () => {
    const set = withdrawnSet(["Buruviqis88/agent-skills-kit", "ai-video-gen-kit.surge.sh"]);

    it("matches a source written any of the ways skills.sh or a link writes it", () => {
        expect(isWithdrawnSource("buruviqis88/agent-skills-kit", set)).toBe(true);
        expect(isWithdrawnSource("https://github.com/BURUVIQIS88/agent-skills-kit.git/", set)).toBe(true);
        expect(isWithdrawnSource("github.com/buruviqis88/agent-skills-kit", set)).toBe(true);
        expect(isWithdrawnSource("AI-video-gen-kit.surge.sh", set)).toBe(true);
        expect(isWithdrawnSource("buruviqis88/other-kit", set)).toBe(false);
        expect(isWithdrawnSource("affaan-m/ecc", set)).toBe(false);
    });

    it("splits rows in their given order", () => {
        const rows = [{source: "affaan-m/ecc"}, {source: "buruviqis88/agent-skills-kit"}, {source: "a/b"}, {source: "ai-video-gen-kit.surge.sh"}];
        expect(splitWithdrawn(rows, set)).toEqual({kept: [rows[0], rows[2]], withdrawn: [rows[1], rows[3]]});
    });

    it("holds every host and repository of JFrog's two CSVs, and buruviqis88/agent-skills-kit", () => {
        const all = withdrawnSet(withdrawnSources.sources);
        expect(withdrawnSources.counts).toEqual({hosts: 34, repos: 488, byHand: 1, sources: 523});
        expect(isWithdrawnSource("buruviqis88/agent-skills-kit", all)).toBe(true);
        expect(isWithdrawnSource("adrian8697/ollama-local-llm-kit", all)).toBe(true);
        expect(isWithdrawnSource("ai-video-gen-kit.surge.sh", all)).toBe(true);
        expect(withdrawnSources.csv.map((file) => file.sha256)).toEqual([
            "92a1388bf989743b7a282b5a1ef117684aa9a741a694a2450e6f02702390e35e",
            "811786ac25aa4a38f6969e5b161f80e3cf244d2351f1e95c2e507563e03ae289",
        ]);
    });
});
