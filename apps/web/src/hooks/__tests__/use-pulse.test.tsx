import {renderHook} from "@testing-library/react";
import {describe, expect, it, vi} from "vitest";

import {usePulse} from "../use-pulse";
import {hookProviders} from "./hook-providers";

const loadPulse = vi.hoisted(() => vi.fn(() => new Promise(() => {})));
vi.mock("../../services/pulse", async (original) => ({
    ...(await original<typeof import("../../services/pulse")>()),
    loadPulse,
}));

describe("usePulse (task 188)", () => {
    it("reads nothing of a withdrawn source", () => {
        const {result} = renderHook(() => usePulse("buruviqis88/agent-skills-kit", "react"), {wrapper: hookProviders().wrapper});
        expect(result.current).toEqual({status: "withdrawn"});
        expect(loadPulse).not.toHaveBeenCalled();
    });

    it("reads any other source", () => {
        const {result} = renderHook(() => usePulse("openai/skills", "transcribe"), {wrapper: hookProviders().wrapper});
        expect(result.current).toEqual({status: "pending"});
        expect(loadPulse).toHaveBeenCalledTimes(1);
    });
});
