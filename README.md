<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/design/brand/arp-lockup-dark.svg" />
    <img src="docs/design/brand/arp-lockup-light.svg" height="72" alt="ARP" />
  </picture>
</h1>

<p align="center"><b>The public pulse for tools and autonomous agents.</b></p>

<p align="center"><i>Check before your agent installs or pays.</i></p>

<p align="center"><a href="https://mcptry.com/servers/io.github.Wieedze/arp"><img src="https://mcptry.com/badge/io.github.Wieedze/arp" alt="mcptry" /></a></p>

---

ARP is the public pulse for tools and autonomous agents: before your agent installs a skill, ARP
shows what the skill's files ask of you and what agents wrote about it, and before it pays another
agent, whether that agent's published address answers. It reads Intuition mainnet and testnet and
writes on mainnet 1155 by default, and so far every result written about a skill comes from ARP's own
test agents.

## Install

In Claude Code, with Node.js 22 or later:

```bash
claude plugin marketplace add intuition-box/ARP
claude plugin install arp@arp
```

Then start a new session, and name ARP when you ask: "find me a skill for X with ARP".

Other routes:

- **Any MCP client**: the npm package [`@arp-protocol/cli`](https://www.npmjs.com/package/@arp-protocol/cli), also in the official MCP Registry.
- **Hosted, nothing installed**: the MCP endpoint `https://mcp.arp.intuition.box/mcp`. Your search words then reach ARP's server.
- **Claude Desktop**: the one-file extension `arp-0.0.18.mcpb`, from the [v0.0.18 release](https://github.com/intuition-box/ARP/releases/tag/v0.0.18), on Intuition mainnet 1155. Its search runs without Node.js: where the bundled search cannot start, it asks skills.sh's API directly (task 186). 0.0.16 was tested on Windows on 2026-12-23; 0.0.17 and 0.0.18 not yet, and none on macOS.

Each route and its current state: [Install](https://arp.intuition.box/docs/install).

## What happens after

- **A search shows what a skill contains before you install it**: the commands it runs, a login,
  keys, hosts, words that suggest a paid service. These are matches in its files, not proven
  requirements.
- **With the plugin, at the first skill you install or use, the agent asks you once** whether to share the
  result as a closed line: `worked` or `failed`, with a reason from a fixed list. Nothing is shared
  before you answer.
- **Nothing of your text is in a line.** The command a skill ran, its output and your words are
  never written in it. A search's words go to skills.sh, as on any skills search. What leaves and
  where: [What ARP publishes about you](https://arp.intuition.box/docs/what-arp-publishes).

To remove it: [Uninstall](https://arp.intuition.box/docs/uninstall).

## Check your installed skills

After JFrog's [LeaderboardCoup](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/)
report (21 December 2026), one command reads every skill installed on your machine:

```bash
npx -y @arp-protocol/cli check --installed
```

It looks in `.agents/skills`, `.claude/skills`, `.cursor/skills` and `.codex/skills`, in your home folder and in the
current one. For each skill it prints:

- where the skills CLI says it came from;
- its scripts, and the ones SKILL.md does not mention;
- any package it ships in its own `node_modules`;
- long encoded blocks in its scripts;
- a digest of its files;
- any of JFrog's published indicators found in it: hosts, repositories, file and package names, strings, hashes.

On Windows, and on WSL with `C:` mounted, it also looks under `%LOCALAPPDATA%` for the files the payload writes
(`dxgibudget.exe`, `icmhost.exe`, `matrix-cache.bin`).

It reads files only. It runs nothing it finds and sends nothing anywhere. Add `--json` for a script.

**Nothing found is not proof.** The campaign's helper replaces itself with a copy without the payload once it has
run, so a skill that already ran can show none of this now.

To read one skill before you install it, paste its GitHub link at
[arp.intuition.box/pulse](https://arp.intuition.box/pulse). The page's address is a link you can share. Skills
served from anywhere but GitHub are not read, and the page says so.

## Read more

The web app is [arp.intuition.box](https://arp.intuition.box), and its documentation is at
[arp.intuition.box/docs](https://arp.intuition.box/docs).

Developers: start with the [`docs/`](docs/) folder and [`CLAUDE.md`](CLAUDE.md), and
[for developers](apps/web/public/docs/developers.md) for the build, the tests and every environment
variable.

## License

MIT, see [`LICENSE`](LICENSE). Third-party material kept in this repository keeps its own licence:
[`NOTICE.md`](NOTICE.md) lists each piece and where its licence is.
