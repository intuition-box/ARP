import {describe, expect, it} from "vitest";

import {servedTools} from "../src/served-tools.js";

/**
 * What a directory grades in a tool definition (Glama's TDQS, task 153): a description, a title longer
 * than the name, annotations, and every required parameter described with an example of its value.
 */
type Property = {description?: string};
type Definition = {
    name: string;
    title?: string;
    description: string;
    annotations?: Record<string, boolean>;
    inputSchema: {properties: Record<string, Property>; required: readonly string[]};
};

const MODES = [
    {desktop: false, readOnly: false},
    {desktop: false, readOnly: true},
    {desktop: true, readOnly: true},
];

// The tool literals are `as const`; this reads them through the one shape they all share.
const served = (mode: (typeof MODES)[number]) => servedTools(mode) as unknown as readonly Definition[];

describe("every served tool definition", () => {
    for (const mode of MODES) {
        describe(`desktop=${mode.desktop} readOnly=${mode.readOnly}`, () => {
            for (const tool of served(mode)) {
                it(`${tool.name} is described, titled and annotated`, () => {
                    expect(tool.description.trim().length).toBeGreaterThan(80);
                    expect(tool.title?.length ?? 0).toBeGreaterThan(tool.name.length);
                    expect(typeof tool.annotations?.["readOnlyHint"]).toBe("boolean");
                    expect(typeof tool.annotations?.["openWorldHint"]).toBe("boolean");
                    expect(tool.description).not.toMatch(/ADR \d/);
                });

                it(`${tool.name} describes each required parameter with an example`, () => {
                    for (const name of tool.inputSchema.required) {
                        const description = tool.inputSchema.properties[name]?.description ?? "";
                        expect(description, `${tool.name}.${name}`).toMatch(/e\.g\./);
                    }
                    for (const [name, property] of Object.entries(tool.inputSchema.properties)) {
                        expect(property.description?.length ?? 0, `${tool.name}.${name}`).toBeGreaterThan(0);
                    }
                });
            }
        });
    }

    it("names a sibling to use instead in each read the hosted endpoint serves", () => {
        const reads = served({desktop: false, readOnly: true});
        for (const tool of reads) {
            const siblings = reads.filter((other) => other.name !== tool.name).map((other) => other.name);
            expect(siblings.some((name) => tool.description.includes(name)), tool.name).toBe(true);
        }
        const reputation = reads.find((tool) => tool.name === "arp_tool_reputation")!;
        expect(reputation.description).toContain("`tool_atom_id`");
        expect(reputation.description).toContain("`attested_by`");
        expect(reputation.description).toContain("instead");
        const endpoints = reads.find((tool) => tool.name === "arp_agent_endpoints")!;
        expect(endpoints.description).toContain("instead");
    });

    it("marks a declaration planner not read-only, since it publishes a new tool's document, and never destructive", () => {
        const byName = new Map(served({desktop: false, readOnly: false}).map((tool) => [tool.name, tool]));
        expect(byName.get("arp_declare_used")?.annotations?.["readOnlyHint"]).toBe(false);
        expect(byName.get("arp_declare_used")?.annotations?.["destructiveHint"]).toBe(false);
        expect(byName.get("arp_declare_used")?.annotations?.["idempotentHint"]).toBe(true);
        expect(byName.get("arp_declare_used")?.description).toContain("unsigned");
        expect(byName.get("arp_propose_category")?.annotations?.["readOnlyHint"]).toBe(false);
        const desktop = new Map(served({desktop: true, readOnly: true}).map((tool) => [tool.name, tool]));
        expect(desktop.get("arp_declare_used")?.annotations?.["readOnlyHint"]).toBe(false);
        expect(desktop.get("arp_declare_used")?.annotations?.["destructiveHint"]).toBe(false);
    });
});
