import {screen} from "@testing-library/react";
import {afterEach, describe, expect, it, vi} from "vitest";

import {renderWithProviders} from "../../../test/render";
import {ChainToggle} from "../ChainToggle";

describe("the chain control (task 74, ADR 0235)", () => {
    afterEach(() => vi.unstubAllEnvs());

    it("shows nothing, and offers no switch, where a build says VITE_ALLOW_MAINNET=0", () => {
        vi.stubEnv("VITE_ALLOW_MAINNET", "0");
        renderWithProviders(<ChainToggle />);
        expect(screen.queryByRole("link")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
    });

    it("is the switch by default", () => {
        renderWithProviders(<ChainToggle />);
        expect(screen.getByRole("button", {name: /Switch to Mainnet/})).toBeTruthy();
    });
});
