/**
 * Per UTC day counts for a hosted service's `GET /stats` (task 149, ADR `0204`).
 *
 * **A count holds a name and a number, and nothing a caller sent.** Every name is checked by the
 * service's own `isName` before it is counted, and a name it refuses throws: a name is a programmer's
 * constant (a tool's name from a closed list, a route, a status, a refusal rule from a closed union),
 * never a caller's argument, address, words or user agent (ADR `0155`, ADR `0161`). So no row here
 * can say who asked, what was asked, or when within the day.
 *
 * **Memory, and a file when one is given.** Without a file the counts start again at every restart,
 * and {@link DailyCounts.since} says from when, so a reader never takes a short window for a quiet
 * month. With a file (a volume the operator mounts) they survive a redeploy; the file is rewritten
 * whole, at most once per `writeDelayMs`, so a process killed in between loses that much counting
 * and nothing else. Only the last {@link STATS_DAYS} days are kept.
 */
import {existsSync, mkdirSync, readFileSync, renameSync, writeFileSync} from "node:fs";
import {dirname} from "node:path";

/** How many UTC days `GET /stats` answers and a counts file keeps. */
export const STATS_DAYS = 30;

const DAY_MS = 86_400_000;
const DEFAULT_WRITE_DELAY_MS = 2_000;

/** One UTC day's counts, every known name present, zero included. */
export type DailyCountRow = {day: string; counts: Record<string, number>};

export type DailyCountsOptions = {
    /** Whether `name` may be counted. A name it refuses throws in {@link DailyCounts.add}. */
    isName(name: string): boolean;
    /** Names every row carries even at zero, so a reader sees a zero rather than a missing key. */
    names?: readonly string[];
    /** Where the counts are kept across restarts, or `null` for memory only. */
    file?: string | null;
    now?: () => number;
    writeDelayMs?: number;
};

type Stored = {since: string; days: Record<string, Record<string, number>>};

/** `YYYY-MM-DD` of the UTC day `ms` falls in. */
export function utcDayName(ms: number): string {
    return new Date(Math.floor(ms / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
}

/** The last `days` UTC day names up to the one `now` falls in, oldest first. */
export function lastDays(now: number, days: number = STATS_DAYS): string[] {
    const today = Math.floor(now / DAY_MS);
    return Array.from({length: days}, (_, at) => utcDayName((today - days + 1 + at) * DAY_MS));
}

function isStored(value: unknown): value is Stored {
    if (typeof value !== "object" || value === null) return false;
    const {since, days} = value as Record<string, unknown>; // an object, checked on the line above
    if (typeof since !== "string" || Number.isNaN(Date.parse(since))) return false;
    if (typeof days !== "object" || days === null) return false;
    return Object.values(days).every(
        (row) => typeof row === "object" && row !== null && Object.values(row).every((n) => typeof n === "number" && Number.isInteger(n) && n >= 0),
    );
}

export class DailyCounts {
    private readonly days = new Map<string, Map<string, number>>();
    private readonly now: () => number;
    private readonly file: string | null;
    private readonly writeDelayMs: number;
    private timer: ReturnType<typeof setTimeout> | null = null;
    private startedAt: string;

    constructor(private readonly options: DailyCountsOptions) {
        this.now = options.now ?? Date.now;
        this.file = options.file ?? null;
        this.writeDelayMs = options.writeDelayMs ?? DEFAULT_WRITE_DELAY_MS;
        this.startedAt = new Date(this.now()).toISOString();
        if (this.file !== null && existsSync(this.file)) this.load(this.file);
    }

    /** When counting began: this process's start, or the counts file's first day. */
    get since(): string {
        return this.startedAt;
    }

    /** Where the counts live, said in `GET /stats` so a reader knows what a restart does to them. */
    get kept(): "memory" | "file" {
        return this.file === null ? "memory" : "file";
    }

    /** Count `by` more of `name` on today's UTC day. */
    add(name: string, by = 1): void {
        if (!this.options.isName(name)) throw new Error(`not a counted name: ${name.slice(0, 40)}`);
        const day = utcDayName(this.now());
        let row = this.days.get(day);
        if (row === undefined) {
            row = new Map();
            this.days.set(day, row);
        }
        row.set(name, (row.get(name) ?? 0) + by);
        this.schedule();
    }

    /** The last `days` UTC days, oldest first, each with every name in `names` and every name counted. */
    rows(days: number = STATS_DAYS): DailyCountRow[] {
        return lastDays(this.now(), days).map((day) => {
            const counts: Record<string, number> = {};
            for (const name of this.options.names ?? []) counts[name] = 0;
            for (const [name, n] of this.days.get(day) ?? []) counts[name] = n;
            return {day, counts};
        });
    }

    /** Write the file now, if there is one. A pending delayed write is cancelled. */
    flush(): void {
        if (this.timer !== null) clearTimeout(this.timer);
        this.timer = null;
        if (this.file === null) return;
        const keep = new Set(lastDays(this.now()));
        for (const day of [...this.days.keys()]) if (!keep.has(day)) this.days.delete(day);
        const stored: Stored = {
            since: this.startedAt,
            days: Object.fromEntries([...this.days].map(([day, row]) => [day, Object.fromEntries(row)])),
        };
        mkdirSync(dirname(this.file), {recursive: true});
        // Whole, then renamed over the old one: a crash mid-write leaves the previous file, never half of one.
        writeFileSync(`${this.file}.tmp`, `${JSON.stringify(stored)}\n`);
        renameSync(`${this.file}.tmp`, this.file);
    }

    private schedule(): void {
        if (this.file === null || this.timer !== null) return;
        this.timer = setTimeout(() => this.flush(), this.writeDelayMs);
        // A pending write never keeps a process alive that is otherwise done.
        this.timer.unref?.();
    }

    private load(file: string): void {
        let parsed: unknown;
        try {
            parsed = JSON.parse(readFileSync(file, "utf8"));
        } catch {
            parsed = null;
        }
        if (!isStored(parsed)) {
            // Kept aside rather than overwritten, and counting starts again from now, which `since` says.
            renameSync(file, `${file}.unreadable`);
            return;
        }
        this.startedAt = parsed.since;
        for (const [day, row] of Object.entries(parsed.days)) {
            this.days.set(day, new Map(Object.entries(row).filter(([name]) => this.options.isName(name))));
        }
    }
}

/**
 * `GET /stats`'s answer: JSON, no personal data, so no authentication, and cacheable by anyone for
 * five minutes (ADR `0204`).
 */
export function statsResponse(body: Record<string, unknown>): Response {
    return new Response(`${JSON.stringify(body, null, 1)}\n`, {
        headers: {"content-type": "application/json", "cache-control": "public, max-age=300"},
    });
}
