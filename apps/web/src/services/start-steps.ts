/**
 * The steps of each `/start/<profile>` path, and which of them ARP can see done (task 53b).
 *
 * A step ticks itself only from something a program recorded: the local feed is reachable, a skill
 * was served with a receipt, the hook recorded a call, a declaration was sent. Nothing ticks
 * because the visitor clicked. A step nothing can observe carries `done: null` and shows no tick.
 *
 * No React: the page owns the feed's lifecycle and passes what it reads.
 */
import type {ActivityEvent} from "@arp-protocol/core";

import type {StartProfile} from "../lib/start-paths";
import type {FeedStatus} from "./agent-feed";

export type StartStep = {
    id: string;
    title: string;
    /** `null` when nothing ARP reads can show the step done. */
    done: boolean | null;
    /** Shell commands, run in order. */
    commands?: readonly string[];
    /** Words to say to Claude, not a shell command. */
    prompt?: string;
    link?: {to: string; label: string};
    hint?: string;
};

export type StartSignals = {
    feed: FeedStatus;
    events: readonly ActivityEvent[];
};

/**
 * An everyday need the catalogue covers, from the demo plan (`docs/26` §3), with ARP named: the
 * agent reaches for ARP when it is named, and asked only for the task it may do the task alone
 * (the user's decision, 2026-11-09, task 74).
 */
export const EXAMPLE_PROMPT = "Find me a skill for a YouTube thumbnail with ARP.";

/** The published CLI (task 74). Nothing on this page needs ARP's sponsor. */
const CLI = "npx -y @arp-protocol/cli";

// No "Free for now" step: it read as a selling point the user does not want to push yet
// (2026-11-03, task 62). The Claude path still carries no chain word (task 45).

/** The endpoint the x402 path suggests trying: OneSource, 0.001 USDC (the user's decision 5, 2026-12-05). */
export const X402_TRY_ENDPOINT = "https://api.onesource.io/api/chain/block-number";

export const X402_PROMPT = `Pay ${X402_TRY_ENDPOINT} once with my x402 client and tell me what came back.`;

export function stepsFor(profile: StartProfile, signals: StartSignals): StartStep[] {
    // With no local feed configured nothing can see a step done, so none shows "to do" forever:
    // the hosted site has no feed (task 74).
    const observed = (done: boolean) => (signals.feed === "off" ? null : done);
    const live = signals.feed === "live";
    const has = (source: ActivityEvent["source"]) =>
        signals.events.some((event) => event.source === source);
    // A call the hook saw settle an x402 payment (task 154).
    const paid = signals.events.some(
        (event) => event.source === "session" && (event.outcome === "paid_worked" || event.outcome === "paid_proof_only" || event.outcome === "paid_no_delivery"),
    );

    switch (profile) {
        case "claude":
            return [
                {
                    id: "connect",
                    title: "Add ARP to Claude Code",
                    done: observed(live),
                    commands: [
                        "claude plugin marketplace add intuition-box/ARP",
                        "claude plugin install arp@arp",
                    ],
                    hint: "Needs Node 22. No Claude Desktop extension is published yet.",
                },
                {
                    id: "ask",
                    title: "Name ARP when you ask",
                    done: observed(has("receipt")),
                    prompt: EXAMPLE_PROMPT,
                    hint: "Claude reaches for ARP when you name it. Asked only for the task, it may do the task without ARP.",
                },
            ];
        case "agent":
            return [
                {
                    id: "init",
                    title: "Add ARP to your runtime",
                    done: observed(live),
                    commands: [`${CLI} init`],
                    hint: "Needs Node 22. Finds Claude Code, Cursor, Gemini, Codex, Copilot and Grok, and wires each one it finds.",
                },
                {
                    id: "run",
                    title: "Run your agent. The hook records each skill and MCP call on your machine.",
                    done: observed(has("session")),
                },
                {
                    id: "doctor",
                    title: "Check what is installed, and that the server answers",
                    done: null,
                    commands: [`${CLI} doctor`],
                },
            ];
        case "x402":
            // Task 154: one real payment, the line the agent proposes, and the record it becomes. The live parts are
            // read by the page: the address's USDC on Base, and the feed (`X402Steps`).
            return [
                {
                    id: "x402-install",
                    title: "Add ARP to Claude Code",
                    done: observed(live),
                    commands: [
                        "claude plugin marketplace add intuition-box/ARP",
                        "claude plugin install arp@arp",
                    ],
                    hint: "Needs Node 22. The hook keeps each paid x402 call on your machine and proposes its line.",
                },
                {
                    id: "x402-fund",
                    title: "Put about 1 USDC on Base on your agent's address",
                    done: null,
                    commands: [`${CLI} address`],
                    hint: "The line is accepted when the payment comes from the address that writes it. That key holds real funds once you send them: keep the amount small.",
                },
                {
                    id: "x402-pay",
                    title: "Pay one endpoint once, from that address, with your x402 client",
                    done: observed(paid),
                    prompt: X402_PROMPT,
                    hint: `${X402_TRY_ENDPOINT} costs 0.001 USDC. ARP pays nothing for you: your x402 client signs the payment with the agent key, ~/.arp/agent-key.`,
                },
                {
                    id: "x402-yes",
                    title: "Say yes to the line it proposes",
                    // The answer is in the local files the CLI reads, not in the feed this page reads.
                    done: null,
                    hint: "It shows what would be public first, the paying wallet included. Sharing \"always\" sends it at the end of the session; \"once\" sends that line alone.",
                },
                {
                    id: "x402-watch",
                    title: "Watch it reach the feed",
                    done: null,
                },
            ];
        case "tool":
            return [
                {
                    id: "find",
                    title: "Find your tool by its URL",
                    // Submitting leaves this page for `/search`, so nothing here can see it done.
                    done: null,
                },
                {
                    id: "add",
                    title: "Not listed yet? Add it",
                    // The form answers in place (task 53c); the step itself observes nothing.
                    done: null,
                },
            ];
    }
}
