import {renderHook, waitFor} from "@testing-library/react";
import {createElement, type ReactNode} from "react";
import {MemoryRouter} from "react-router-dom";
import {describe, expect, it, vi} from "vitest";

import {useHashTarget} from "../use-hash-target";
import {useLineCheck} from "../use-line-check";
import {hookProviders} from "./hook-providers";

/** The reads the hook wires by default, mocked where they would reach the network; the check's shaping is real. */
const core = vi.hoisted(() => ({
    resolveIdentityAtomStrict: vi.fn(),
    resolveAgentRefForAtom: vi.fn(),
    getWalletLineAgents: vi.fn(),
    getAgentLines: vi.fn(),
}));
vi.mock("@arp-protocol/core", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    ...core,
}));
vi.mock("../../services/test-identities", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    hiddenAtomIds: async () => new Set<string>(),
}));
vi.mock("../../services/landing-field", async (importOriginal) => ({
    ...(await importOriginal<Record<string, unknown>>()),
    readVocabularyIds: async () => ({hasOutcome: "0xout", because: "0xbecause"}),
}));

const empty = {
    usedBy: {declarations: [], agents: 0, wallets: 0, byDomain: {}, byOutcome: {}, byReason: {}, byOthers: [], truncated: false},
    used: [],
    truncated: false,
};

describe("useLineCheck", () => {
    it("waits for a subject", () => {
        const {wrapper} = hookProviders();
        const {result} = renderHook(() => useLineCheck(null), {wrapper});
        expect(result.current.fetchStatus).toBe("idle");
    });

    it("resolves an agent on ARP's registry and reads its lines on the chosen chain", async () => {
        core.resolveIdentityAtomStrict.mockResolvedValue({status: "found", atom: "0xA47"});
        core.getAgentLines.mockResolvedValue(empty);
        const {wrapper} = hookProviders();
        const {result} = renderHook(() => useLineCheck({kind: "agent", chainId: 13579, tokenId: "47"}), {wrapper});
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(core.resolveIdentityAtomStrict).toHaveBeenCalledWith({
            agent: {chainId: 13579, tokenId: "47", registry: expect.stringMatching(/^0x/)},
            graphqlUrl: "https://testnet.intuition.sh/v1/graphql",
        });
        expect(result.current.data).toMatchObject({kind: "read", agents: [{atomId: "0xA47", lines: []}]});
    });

    it("finds a wallet's agents and their identities", async () => {
        core.getWalletLineAgents.mockResolvedValue({agents: [{atomId: "0xN", label: null}], truncated: false});
        core.resolveAgentRefForAtom.mockResolvedValue(null);
        core.getAgentLines.mockResolvedValue(empty);
        const {wrapper} = hookProviders();
        const wallet = "0x1111111111111111111111111111111111111111";
        const {result} = renderHook(() => useLineCheck({kind: "wallet", address: wallet}), {wrapper});
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(core.resolveAgentRefForAtom).toHaveBeenCalledWith("0xN", {graphqlUrl: "https://testnet.intuition.sh/v1/graphql"});
        expect(result.current.data).toMatchObject({kind: "read", agents: [{atomId: "0xN", ref: null}]});
    });
});

describe("useHashTarget", () => {
    const at = (entry: string) =>
        function wrapper({children}: {children: ReactNode}) {
            return createElement(MemoryRouter, {initialEntries: [entry]}, children);
        };

    it("scrolls to the row the fragment names once the rows are drawn", () => {
        const row = document.createElement("li");
        row.id = "line-0xabc";
        const scroll = vi.fn();
        row.scrollIntoView = scroll;
        document.body.append(row);
        const {result, rerender} = renderHook(({ready}) => useHashTarget(ready), {
            wrapper: at("/agent/13579/47#line-0xabc"),
            initialProps: {ready: false},
        });
        expect(result.current).toBe("line-0xabc");
        expect(scroll).not.toHaveBeenCalled();
        rerender({ready: true});
        expect(scroll).toHaveBeenCalledWith({block: "center"});
        row.remove();
    });

    it("names nothing without a fragment", () => {
        const {result} = renderHook(() => useHashTarget(true), {wrapper: at("/agent/13579/47")});
        expect(result.current).toBeNull();
    });
});
