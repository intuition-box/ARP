import {fireEvent, screen, within} from "@testing-library/react";
import {Route, Routes, useLocation, useNavigate} from "react-router-dom";
import {beforeEach, describe, expect, it, vi} from "vitest";

import type {LineCheck, LineCheckSubject} from "../services/line-check";
import {renderWithProviders} from "../test/render";
import {LineCheckPage} from "./LineCheckPage";

type Read = {
    isPending: boolean;
    error: Error | null;
    data?: LineCheck;
    dataUpdatedAt: number;
    refetch: () => void;
};
let read: Read;
const asked: (LineCheckSubject | null)[] = [];
vi.mock("../hooks/use-line-check", () => ({
    useLineCheck: (subject: LineCheckSubject | null) => {
        asked.push(subject);
        return read;
    },
}));

const DAY = Date.UTC(2026, 11, 4, 6, 30);
const ok = (data: LineCheck): Read => ({isPending: false, error: null, data, dataUpdatedAt: DAY, refetch: vi.fn()});

const line = {
    tripleId: "0xline",
    skillAtomId: "0xpdf",
    skill: "pdf",
    skillIsId: false,
    text: "documents · task done",
    hasOutcome: true,
    declaredAt: "2026-12-01T10:00:00+00:00",
    href: "/agent/13579/47#line-0xline",
};
const agent = {atomId: "0xA47", name: "Agent 13579:47", ref: {chainId: 13579, tokenId: "47"}, isTest: false, lines: [line]};

function Where() {
    const {pathname} = useLocation();
    const navigate = useNavigate();
    return (
        <>
            <p data-testid="where">{pathname}</p>
            <button type="button" onClick={() => void navigate(-1)}>
                Back
            </button>
        </>
    );
}

const open = (at: string) =>
    renderWithProviders(
        <Routes>
            {["/check", "/check/:chainId/:tokenId", "/check/wallet/:address"].map((path) => (
                <Route
                    key={path}
                    path={path}
                    element={
                        <>
                            <LineCheckPage />
                            <Where />
                        </>
                    }
                />
            ))}
        </Routes>,
        {route: {path: "*", at}},
    );

describe("LineCheckPage", () => {
    beforeEach(() => {
        read = {isPending: true, error: null, dataUpdatedAt: 0, refetch: vi.fn()};
        asked.length = 0;
    });

    it("asks for an agent or a wallet, with a label above the field, and checks nothing yet", () => {
        open("/check");
        expect(screen.getByRole("heading", {level: 1, name: "Check a line"})).toBeInTheDocument();
        expect(screen.getByLabelText("Agent or wallet")).toHaveValue("");
        expect(screen.getByRole("button", {name: "Check"})).toBeDisabled();
        expect(asked).toEqual([]);
        expect(screen.queryByRole("status", {name: "Verdict"})).toBeNull();
    });

    it("puts the agent in the path, so the answer is a link", () => {
        open("/check");
        fireEvent.change(screen.getByLabelText("Agent or wallet"), {target: {value: "13579:47"}});
        fireEvent.click(screen.getByRole("button", {name: "Check"}));
        expect(screen.getByTestId("where")).toHaveTextContent("/check/13579/47");
    });

    it("keeps the field on the subject the page is about after Back", () => {
        read = ok({kind: "read", agents: [agent], truncated: false});
        open("/check/13579/47");
        fireEvent.change(screen.getByLabelText("Agent or wallet"), {target: {value: "13579:48"}});
        fireEvent.click(screen.getByRole("button", {name: "Check"}));
        expect(screen.getByTestId("where")).toHaveTextContent("/check/13579/48");
        expect(screen.getByLabelText("Agent or wallet")).toHaveValue("13579:48");
        fireEvent.click(screen.getByRole("button", {name: "Back"}));
        expect(screen.getByTestId("where")).toHaveTextContent("/check/13579/47");
        expect(screen.getByLabelText("Agent or wallet")).toHaveValue("13579:47");
        expect(asked.at(-1)).toEqual({kind: "agent", chainId: 13579, tokenId: "47"});
    });

    it("says what to write when the input is neither", () => {
        open("/check");
        fireEvent.change(screen.getByLabelText("Agent or wallet"), {target: {value: "pdf"}});
        fireEvent.click(screen.getByRole("button", {name: "Check"}));
        expect(screen.getByRole("alert")).toHaveTextContent("Not an agent or a wallet");
        expect(screen.getByLabelText("Agent or wallet")).toHaveAttribute("aria-invalid", "true");
        expect(screen.getByTestId("where")).toHaveTextContent("/check");
    });

    it("answers yes with the count, the chain and the time, and each line with its links", () => {
        read = ok({kind: "read", agents: [agent], truncated: false});
        open("/check/13579/47");
        expect(asked.at(-1)).toEqual({kind: "agent", chainId: 13579, tokenId: "47"});
        expect(screen.getByLabelText("Agent or wallet")).toHaveValue("13579:47");
        const verdict = screen.getByRole("status", {name: "Verdict"});
        expect(verdict).toHaveTextContent("Yes");
        expect(verdict).toHaveTextContent("Agent 13579:47 has written 1 line.");
        expect(verdict).toHaveTextContent("Testnet 13579 · checked");
        expect(verdict).toHaveTextContent("checked 2026-12-04 06:30 UTC");
        expect(within(verdict).getByRole("button", {name: "What counts as a line"})).toBeInTheDocument();
        const row = within(screen.getByRole("list", {name: "Lines of Agent 13579:47"})).getByRole("listitem");
        expect(row).toHaveTextContent("pdf");
        expect(row).toHaveTextContent("documents · task done");
        expect(row).toHaveTextContent("1 Dec 2026");
        expect(within(row).getByRole("link", {name: "The line on pdf, on the agent page"})).toHaveAttribute(
            "href",
            "/agent/13579/47#line-0xline",
        );
        expect(within(row).getByRole("link", {name: "pdf, its page"})).toHaveAttribute("href", "/atom/0xpdf");
        expect(screen.queryByText("No line yet")).toBeNull();
    });

    it("answers no, lists a use with no outcome as not counted, and says how a line appears", () => {
        read = ok({
            kind: "read",
            agents: [{...agent, lines: [{...line, hasOutcome: false, text: null, declaredAt: null, href: null}]}],
            truncated: true,
        });
        open("/check/13579/47");
        const verdict = screen.getByRole("status", {name: "Verdict"});
        expect(verdict).toHaveTextContent("No");
        expect(verdict).toHaveTextContent("has written no line.");
        expect(verdict).toHaveTextContent("· at least");
        expect(within(verdict).getByRole("button", {name: "Why at least"})).toBeInTheDocument();
        expect(screen.getByText("no outcome, not counted")).toBeInTheDocument();
        expect(screen.getByText("—")).toBeInTheDocument();
        expect(screen.queryByRole("link", {name: /on the agent page/})).toBeNull();
        expect(screen.getByRole("heading", {name: "No line yet"})).toBeInTheDocument();
        expect(screen.getByRole("link", {name: "Install ARP →"})).toHaveAttribute("href", "/docs/install");
    });

    it("reads ARP's test agent as such, never as a pass", () => {
        read = ok({kind: "test"});
        open("/check/13579/46");
        const verdict = screen.getByRole("status", {name: "Verdict"});
        expect(verdict).toHaveTextContent("ARP test agent");
        expect(verdict).not.toHaveTextContent("Yes");
        expect(within(verdict).getByRole("link", {name: "The list, and why"})).toHaveAttribute("href", "/test-identities");
    });

    it("checks a wallet, one section per agent, with a test agent marked", () => {
        read = ok({
            kind: "read",
            agents: [
                agent,
                {atomId: "0xT", name: "Agent 13579:3", ref: {chainId: 13579, tokenId: "3"}, isTest: true, lines: []},
                {atomId: "0xN", name: "0xN", ref: null, isTest: false, lines: [{...line, tripleId: "0xother", href: null}]},
                {atomId: "0xE", name: "0xE", ref: null, isTest: false, lines: []},
            ],
            truncated: false,
        });
        open("/check/wallet/0x1111111111111111111111111111111111111111");
        expect(asked.at(-1)).toEqual({kind: "wallet", address: "0x1111111111111111111111111111111111111111"});
        expect(screen.getByRole("status", {name: "Verdict"})).toHaveTextContent("has written 2 lines.");
        expect(screen.getByRole("link", {name: "Agent 13579:47"})).toHaveAttribute("href", "/agent/13579/47");
        expect(screen.getByRole("link", {name: "0xN"})).toHaveAttribute("href", "/atom/0xN");
        expect(screen.getByText("ARP test agent")).toBeInTheDocument();
        expect(screen.queryByRole("link", {name: "0xE"})).toBeNull();
    });

    it("reads ARP's wallet as a test wallet", () => {
        read = ok({kind: "test"});
        open("/check/wallet/0x906f3a52ec089f8d4e9127f91c6be5ae0d18f91f");
        expect(screen.getByRole("status", {name: "Verdict"})).toHaveTextContent("ARP test wallet");
    });

    it("reads a stranger's wallet behind ARP's test agents only as their tests, not as ARP's wallet", () => {
        read = ok({
            kind: "read",
            agents: [{atomId: "0xT", name: "Agent 13579:10", ref: {chainId: 13579, tokenId: "10"}, isTest: true, lines: []}],
            truncated: false,
        });
        open("/check/wallet/0x1111111111111111111111111111111111111111");
        const verdict = screen.getByRole("status", {name: "Verdict"});
        expect(verdict).toHaveTextContent("ARP test agent");
        expect(verdict).toHaveTextContent("stands behind ARP's test agents only");
        expect(verdict).not.toHaveTextContent("ARP test wallet");
    });

    it("says no for an agent with no identity, and names several without a how-to", () => {
        read = ok({kind: "no-atom"});
        const first = open("/check/13579/47");
        expect(screen.getByRole("status", {name: "Verdict"})).toHaveTextContent("has no identity on this graph");
        expect(screen.getByText("No line yet")).toBeInTheDocument();
        first.unmount();
        read = ok({kind: "ambiguous", reason: "two"});
        open("/check/13579/47");
        expect(screen.getByRole("status", {name: "Verdict"})).toHaveTextContent("claimed by several identities");
        expect(screen.queryByText("No line yet")).toBeNull();
    });

    it("shows the read while it runs, and a failed read as not a no", () => {
        const first = open("/check/13579/47");
        expect(screen.getByRole("img", {name: "Reading its lines"})).toBeInTheDocument();
        first.unmount();
        const refetch = vi.fn();
        read = {isPending: false, error: new Error("down"), dataUpdatedAt: 0, refetch};
        open("/check/13579/47");
        expect(screen.getByText(/did not answer, so this is not a no/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", {name: "Try again"}));
        expect(refetch).toHaveBeenCalled();
    });

    it("says so when the path names nothing it can check", () => {
        open("/check/wallet/0x12");
        expect(screen.getByText("This address names no agent and no wallet.")).toBeInTheDocument();
        expect(asked).toEqual([]);
    });
});
