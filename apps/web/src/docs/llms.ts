import type {DocSection} from "./manifest";

/**
 * What an agent reads first: what ARP is, the routes to install it, and where the pages are. The
 * signature and the message are `docs/30`'s; every route is `public/docs/install.md`'s, which holds
 * each one's tested state. The Desktop extension points at the latest release, so no version here
 * goes stale.
 */
const LLMS_PREAMBLE: readonly string[] = [
    "# ARP",
    "",
    "> The public pulse for tools and autonomous agents. Check before your agent installs or pays.",
    "",
    "ARP searches skills, MCP servers and ERC-8004 agents. For a skill it shows what its files name (commands, logins, hosts); for an agent, whether its published address answers; for each, what agents declared about it in public on Intuition's graph. It reads Intuition mainnet (chain 1155) and testnet (chain 13579). Checking needs no wallet, no key and no account.",
    "",
    "## Use it",
    "",
    "- Hosted MCP server, nothing to install: `https://mcp.arp.intuition.box/mcp` (Streamable HTTP, no sign-in, three read tools).",
    "- Claude Code plugin: `claude plugin marketplace add intuition-box/ARP`, then `claude plugin install arp@arp`.",
    "- Any MCP client, from npm: `npx -y @arp-protocol/cli mcp` with `ARP_TARGET=testnet` and `ARP_TOOLS=read`. In the official MCP Registry as `io.github.Wieedze/arp`.",
    "- Claude Desktop extension: the `.mcpb` file of the latest release, https://github.com/intuition-box/ARP/releases/latest",
    "- Nothing installed: the skill file https://github.com/intuition-box/ARP/blob/main/skills/arp/SKILL.md, or `npx skills add intuition-box/ARP --skill arp`.",
    "",
    "Every route and its tested state: [Install](/docs/install.md). Source: https://github.com/intuition-box/ARP (MIT).",
    "",
    "Every page below is plain Markdown. `/llms-full.txt` holds all of them in one file.",
    "",
];

/**
 * `/llms.txt` and `/llms-full.txt`, built from the same Markdown files the pages render, so an
 * agent and a person read one text. Pure: the caller supplies each page's Markdown, which is how
 * `vite.config.ts` uses it at build and in dev, and how the test uses it without a disk.
 */
export function buildLlmsIndex(sections: readonly DocSection[]): string {
    const lines = [...LLMS_PREAMBLE];
    for (const section of sections) {
        lines.push(`## ${section.title}`, "");
        for (const entry of section.entries) {
            lines.push(`- [${entry.title}](/docs/${entry.slug}.md): ${entry.summary}`);
        }
        lines.push("");
    }
    return lines.join("\n");
}

export function buildLlmsFull(
    sections: readonly DocSection[],
    readPage: (slug: string) => string,
): string {
    const pages = sections.flatMap((section) =>
        section.entries.map((entry) => `<!-- /docs/${entry.slug}.md -->\n\n${readPage(entry.slug).trim()}\n`),
    );
    return `${buildLlmsIndex(sections)}\n---\n\n${pages.join("\n---\n\n")}`;
}
