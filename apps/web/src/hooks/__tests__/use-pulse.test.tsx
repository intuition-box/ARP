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

    it("reads the chain the reader chose, with that chain's words and payers (ADR 0235)", () => {
        loadPulse.mockClear();
        const {client, wrapper} = hookProviders({isMainnet: true});
        renderHook(() => usePulse("openai/skills", "transcribe"), {wrapper});
        expect(loadPulse).toHaveBeenCalledWith("openai/skills", "transcribe", expect.objectContaining({
            chainId: 1155,
            graphqlUrl: "https://mainnet.intuition.sh/v1/graphql",
            inContextOf: "0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390",
            linePayers: ["0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9"],
        }));
        expect(client.getQueryCache().find({queryKey: ["pulse", 1155, "openai/skills", "transcribe"]})).toBeDefined();
    });
});
