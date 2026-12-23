import {render, screen} from "@testing-library/react";
import {beforeEach, describe, expect, it, vi} from "vitest";

import type {SkillAuditsAnswer} from "../../../services/skill-audits";
import {SkillAudits, SkillAuditsPanel} from "../SkillAudits";

/** The read is the hook's; the panel's states come from what the hook answers. */
const state = vi.hoisted(() => ({
    hasSource: true,
    query: {isError: false, data: undefined} as {isError: boolean; data: SkillAuditsAnswer | undefined},
}));
const useSkillAudits = vi.hoisted(() => vi.fn<(id: string | null) => typeof state.query>(() => state.query));

vi.mock("../../../hooks/use-skill-audits", () => ({
    get hasAuditsSource() {
        return state.hasSource;
    },
    useSkillAudits,
}));

const ID = "vercel-labs/skills/find-skills";
const SNYK = "https://skills.sh/vercel-labs/skills/find-skills/security/snyk";

const read = (): SkillAuditsAnswer => ({
    kind: "read",
    readAt: "2026-12-23T10:00:00.000Z",
    audits: [
        {provider: "Socket", slug: "socket", status: "pass", riskLevel: null, summary: null, auditedAt: "2026-12-16T20:25:53.476Z", url: "https://skills.sh/vercel-labs/skills/find-skills/security/socket"},
        {provider: "Snyk", slug: "snyk", status: "fail", riskLevel: "CRITICAL", summary: null, auditedAt: "2026-12-22T20:25:47.448Z", url: SNYK},
    ],
});

beforeEach(() => {
    state.hasSource = true;
    state.query = {isError: false, data: undefined};
    useSkillAudits.mockClear();
});

describe("SkillAudits (task 193)", () => {
    it("shows what did not pass first, its risk and day, linked to the analysis", () => {
        state.query = {isError: false, data: read()};
        render(<SkillAudits repo="vercel-labs/skills" skill="find-skills" />);
        expect(useSkillAudits).toHaveBeenCalledWith(ID);
        const terms = screen.getAllByRole("term").map((term) => term.textContent);
        expect(terms).toEqual(["Snyk", "Socket"]);
        const snyk = screen.getByRole("link", {name: "fail · CRITICAL ↗"});
        expect(snyk.getAttribute("href")).toBe(SNYK);
        expect(screen.getByText("22 Dec 2026", {exact: false})).toBeTruthy();
        expect(screen.getByRole("link", {name: "skills.sh ↗"}).getAttribute("href")).toBe(`https://skills.sh/${ID}`);
    });

    it("says so while it loads, when the read failed and when nobody audited it", () => {
        const {rerender} = render(<SkillAuditsPanel id={ID} state="pending" />);
        expect(screen.getByText("…")).toBeTruthy();
        rerender(<SkillAuditsPanel id={ID} state="error" />);
        expect(screen.getByText("not read")).toBeTruthy();
        rerender(<SkillAuditsPanel id={ID} state={{kind: "none", readAt: "2026-12-23T10:00:00.000Z"}} />);
        expect(screen.getByText("none published yet")).toBeTruthy();
        state.query = {isError: true, data: undefined};
        rerender(<SkillAudits repo="vercel-labs/skills" skill="find-skills" />);
        expect(screen.getByText("not read")).toBeTruthy();
    });

    it("is absent without an API or without a GitHub source", () => {
        const {container, rerender} = render(<SkillAudits repo={null} skill="x" />);
        expect(container.textContent).toBe("");
        state.hasSource = false;
        rerender(<SkillAudits repo="vercel-labs/skills" skill="find-skills" />);
        expect(container.textContent).toBe("");
    });
});
