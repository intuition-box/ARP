import {describe, expect, test} from "bun:test";

import {countedFrom, isOurs, splitLines, sumCounts, sumSponsor, windowOf, type CountsDay, type SponsorDay} from "../helpers/funnel.ts";

const NOW = Date.UTC(2026, 11, 4, 9);
const WINDOW = windowOf(NOW, 3);
const TEST = {chainId: 13579, from: 1, to: 46};
const OURS = new Set(["0x7793"]);

describe("the funnel's arithmetic", () => {
    test("the window is the last days up to today, UTC", () => {
        expect(WINDOW).toEqual({from: "2026-12-02", to: "2026-12-04"});
        expect(windowOf(NOW, 1)).toEqual({from: "2026-12-04", to: "2026-12-04"});
    });

    test("counts are summed over the window's days only", () => {
        const days: CountsDay[] = [
            {day: "2026-12-01", counts: {sessions: 9}},
            {day: "2026-12-02", counts: {sessions: 1, "calls.arp_pulse": 2}},
            {day: "2026-12-04", counts: {sessions: 3}},
        ];
        expect(sumCounts(days, WINDOW)).toEqual({sessions: 4, "calls.arp_pulse": 2});
    });

    test("the sponsor's writes and answers are summed the same way", () => {
        const days: SponsorDay[] = [
            {day: "2026-11-30", paid: {line: {transactions: 5, writes: 5}}, answered: {"line 200": 5}},
            {day: "2026-12-03", paid: {line: {transactions: 1, writes: 1}, "list-tool": {transactions: 3, writes: 1}}, answered: {"line 422 version": 1}},
            {day: "2026-12-04", paid: {line: {transactions: 2, writes: 2}}, answered: {"line 422 version": 2, "gas 400": 1}},
        ];
        expect(sumSponsor(days, WINDOW)).toEqual({paid: {line: 3, "list-tool": 1}, answered: {"line 422 version": 3, "gas 400": 1}});
    });

    test("a line is ARP's when about a test agent, or, with no agent label, written by its wallet", () => {
        expect(isOurs({agent: "Agent 13579:42", creator: "0x7793"}, TEST, OURS)).toBe(true);
        // Sponsored for an agent outside the test range: a third party's, though ARP's key created it.
        expect(isOurs({agent: "Agent 13579:47", creator: "0x7793"}, TEST, OURS)).toBe(false);
        expect(isOurs({agent: "Agent 1155:3", creator: "0xabc"}, TEST, OURS)).toBe(false);
        expect(isOurs({agent: null, creator: "0x7793"}, TEST, OURS)).toBe(true);
        expect(isOurs({agent: "some label", creator: "0xABC"}, TEST, OURS)).toBe(false);
    });

    test("lines are split in the window and over all time", () => {
        const lines = [
            {agent: "Agent 13579:3", creator: "0x7793", at: "2026-12-03T10:00:00Z"},
            {agent: "Agent 13579:50", creator: "0x7793", at: "2026-12-04T10:00:00Z"},
            {agent: "Agent 13579:51", creator: "0x7793", at: "2026-11-01T10:00:00Z"},
        ];
        expect(splitLines(lines, WINDOW, TEST, OURS)).toEqual({window: {ours: 1, third_party: 1}, all_time: {ours: 1, third_party: 2}});
    });

    test("a source's counts speak from the later of the window's start and when counting began", () => {
        expect(countedFrom({status: "read", since: "2026-12-03T08:00:00Z", kept: "memory", days: []}, WINDOW)).toBe("2026-12-03");
        expect(countedFrom({status: "read", since: "2026-11-01T00:00:00Z", kept: "file", days: []}, WINDOW)).toBe("2026-12-02");
        expect(countedFrom({status: "read", since: null, kept: null, days: []}, WINDOW)).toBe("2026-12-02");
        expect(countedFrom({status: "not answered", detail: "HTTP 404"}, WINDOW)).toBeNull();
    });
});
