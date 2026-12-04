import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";

import {DailyCounts, lastDays, STATS_DAYS, statsResponse, utcDayName} from "../src/node/daily-counts.js";

const DAY = 86_400_000;
// 2026-12-04T10:00:00Z
const NOW = Date.UTC(2026, 11, 4, 10);
const NAMES = ["sessions", "calls.arp_pulse"] as const;
const isName = (name: string) => (NAMES as readonly string[]).includes(name);

let dir: string;
beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "arp-daily-counts-"));
});
afterEach(() => {
    rmSync(dir, {recursive: true, force: true});
    vi.useRealTimers();
});

describe("utcDayName and lastDays", () => {
    it("names the UTC day and lists the last days oldest first", () => {
        expect(utcDayName(NOW)).toBe("2026-12-04");
        expect(utcDayName(Date.UTC(2026, 11, 4, 23, 59, 59))).toBe("2026-12-04");
        const days = lastDays(NOW);
        expect(days).toHaveLength(STATS_DAYS);
        expect(days.at(-1)).toBe("2026-12-04");
        expect(days[0]).toBe("2026-11-05");
        expect(lastDays(NOW, 2)).toEqual(["2026-12-03", "2026-12-04"]);
    });
});

describe("DailyCounts in memory", () => {
    it("counts per UTC day and zero-fills the named counts", () => {
        let now = NOW;
        const counts = new DailyCounts({isName, names: NAMES, now: () => now});
        counts.add("sessions");
        counts.add("sessions", 2);
        now += DAY;
        counts.add("calls.arp_pulse");
        const rows = counts.rows(3);
        expect(rows).toEqual([
            {day: "2026-12-03", counts: {sessions: 0, "calls.arp_pulse": 0}},
            {day: "2026-12-04", counts: {sessions: 3, "calls.arp_pulse": 0}},
            {day: "2026-12-05", counts: {sessions: 0, "calls.arp_pulse": 1}},
        ]);
        expect(counts.kept).toBe("memory");
        expect(counts.since).toBe(new Date(NOW).toISOString());
        expect(counts.rows()).toHaveLength(STATS_DAYS);
        counts.flush(); // no file: nothing to write, and no throw
    });

    it("refuses a name it was not given, so a caller's string can never become a count", () => {
        const counts = new DailyCounts({isName, now: () => NOW});
        expect(() => counts.add("zebraquokka marmalade")).toThrow("not a counted name");
        expect(counts.rows(1)).toEqual([{day: "2026-12-04", counts: {}}]);
    });
});

describe("DailyCounts with a file", () => {
    it("writes after the delay, survives a restart, and keeps its first start as since", () => {
        vi.useFakeTimers();
        const file = join(dir, "stats", "counts.json");
        const first = new DailyCounts({isName, names: NAMES, file, now: () => NOW, writeDelayMs: 1000});
        expect(first.kept).toBe("file");
        first.add("sessions");
        first.add("sessions");
        expect(existsSync(file)).toBe(false);
        vi.advanceTimersByTime(1000);
        expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({since: new Date(NOW).toISOString(), days: {"2026-12-04": {sessions: 2}}});

        const later = NOW + 3_600_000;
        const second = new DailyCounts({isName, names: NAMES, file, now: () => later});
        expect(second.since).toBe(new Date(NOW).toISOString());
        second.add("calls.arp_pulse");
        second.flush();
        expect(second.rows(1)[0]?.counts).toEqual({sessions: 2, "calls.arp_pulse": 1});
    });

    it("drops days older than the window when it writes", () => {
        let now = NOW;
        const file = join(dir, "counts.json");
        const counts = new DailyCounts({isName, file, now: () => now});
        counts.add("sessions");
        now += STATS_DAYS * DAY;
        counts.add("sessions");
        counts.flush();
        const stored = JSON.parse(readFileSync(file, "utf8")) as {days: Record<string, unknown>};
        expect(Object.keys(stored.days)).toEqual([utcDayName(now)]);
    });

    it("drops a stored name it no longer counts", () => {
        const file = join(dir, "counts.json");
        writeFileSync(file, JSON.stringify({since: new Date(NOW).toISOString(), days: {"2026-12-04": {sessions: 1, "an old name": 4}}}));
        const counts = new DailyCounts({isName, file, now: () => NOW});
        expect(counts.rows(1)[0]?.counts).toEqual({sessions: 1});
    });

    it("sets an unreadable file aside and starts again from now", () => {
        for (const content of ["not json", JSON.stringify({since: "never", days: {}}), JSON.stringify({since: "2026-12-01T00:00:00Z", days: {"2026-12-01": {sessions: -1}}}), JSON.stringify({since: "2026-12-01T00:00:00Z", days: null}), "null"]) {
            const file = join(dir, "counts.json");
            writeFileSync(file, content);
            const counts = new DailyCounts({isName, file, now: () => NOW});
            expect(counts.since).toBe(new Date(NOW).toISOString());
            expect(existsSync(`${file}.unreadable`)).toBe(true);
            expect(existsSync(file)).toBe(false);
            rmSync(`${file}.unreadable`);
        }
    });
});

describe("statsResponse", () => {
    it("answers JSON a proxy may cache for five minutes", async () => {
        const response = statsResponse({service: "x", days: []});
        expect(response.headers.get("content-type")).toBe("application/json");
        expect(response.headers.get("cache-control")).toBe("public, max-age=300");
        expect(await response.json()).toEqual({service: "x", days: []});
    });
});
