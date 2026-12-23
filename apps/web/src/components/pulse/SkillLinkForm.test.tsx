import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes, useLocation} from "react-router-dom";
import {describe, expect, it} from "vitest";

import {PulseLookupPage} from "../../pages/PulseLookupPage";

function Where() {
    return <p data-testid="where">{useLocation().pathname}</p>;
}

const open = () =>
    render(
        <MemoryRouter initialEntries={["/pulse"]}>
            <Routes>
                <Route path="/pulse" element={<PulseLookupPage />} />
                <Route path="*" element={<Where />} />
            </Routes>
        </MemoryRouter>,
    );

const paste = (text: string) => {
    fireEvent.change(screen.getByLabelText("Skill"), {target: {value: text}});
    fireEvent.click(screen.getByRole("button", {name: "Read"}));
};

describe("Read a skill (task 185)", () => {
    it("opens the skill's page for a GitHub link", () => {
        open();
        paste("https://github.com/anthropics/skills/tree/main/skills/pptx");
        expect(screen.getByTestId("where").textContent).toBe("/pulse/anthropics/skills/pptx");
    });

    it("says a surge.sh source is not read, and stays on the page", () => {
        open();
        paste("https://vercel-react-kit.surge.sh/.well-known/skills/security-audit/skill.zip");
        const alert = screen.getByRole("alert");
        expect(alert.textContent).toContain("Not read: ARP reads skills from GitHub only");
        expect(alert.textContent).toContain("vercel-react-kit.surge.sh");
        expect(screen.getByLabelText("Skill").getAttribute("aria-invalid")).toBe("true");
        expect(screen.queryByTestId("where")).toBeNull();
    });

    it("shows hostile text as text", () => {
        open();
        paste('<img src=x onerror="alert(1)">');
        expect(screen.getByRole("alert").textContent).toContain("Not a skill link");
        expect(document.querySelector("img")).toBeNull();
    });
});
