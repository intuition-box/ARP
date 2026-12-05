import {render, screen} from "@testing-library/react";
import {MemoryRouter} from "react-router-dom";
import {describe, expect, it} from "vitest";

import {TestIdentitiesPage} from "../TestIdentitiesPage";

describe("/test-identities", () => {
    it("names the hidden range and the agent shown inside it, with its reason (ADR 0207)", () => {
        render(
            <MemoryRouter>
                <TestIdentitiesPage />
            </MemoryRouter>,
        );
        expect(screen.getByText("13579:1 to 13579:46")).toBeTruthy();
        expect(screen.getByRole("heading", {name: "Shown, inside that range"})).toBeTruthy();
        expect(screen.getByText("13579:12")).toBeTruthy();
        expect(screen.getByText(/the agent of ARP's author, in real use since 2026-12-05/)).toBeTruthy();
    });
});
