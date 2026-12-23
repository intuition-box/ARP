/**
 * `arp` — one binary for ARP's agent-side programs (ADR `0089`).
 *
 * | command | program | trust surface |
 * | --- | --- | --- |
 * | `arp mcp` | the MCP server, over stdio; `--http` to serve on 127.0.0.1 | `apps/mcp` |
 * | `arp hook` | reads one payload on stdin, appends one line | `apps/hook` |
 *
 * **A shared binary, not a shared process.** Each program is imported only when its command runs,
 * so `arp hook` never loads the MCP server's configuration (ADR `0082`). `arp node`, the hire
 * endpoint, left with task 139: it is on the `future/hire-loop` branch.
 *
 * **The hook is a separate file, `dist/hook.js`, built on its own.** It runs on every tool call, and
 * as a chunk of this bundle it shared one with the MCP server and loaded viem: 0.37 s per call under
 * Node 22, measured 2026-10-30. Built alone and tree-shaken, it loads in about 0.03 s. Its path is
 * resolved at run time so the bundler leaves it out of this file.
 *
 * `init`, `uninstall` and `doctor` install, remove and check the MCP server and the hook in each
 * runtime found on the machine (`src/install/`, task 33c).
 */
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { bufferedCopy } from '@arp-protocol/core/node';

import { DEFAULT_TARGET } from '../../hook/src/line-chain.ts';
import { version } from '../package.json';

const USAGE = `arp ${version} — ARP's agent-side programs

usage
  arp mcp [--http]   the MCP server. stdio by default, which is how an MCP client launches it
  arp hook           the runtime hook: one payload on stdin. Records what a session used in
                     .arp/session.jsonl, and a skill's failures in ~/.arp/failures.jsonl. On
                     Stop, asks once per skill whether it did its job: ~/.arp/outcomes.jsonl.
                     While sharing is undecided, the first skills install or skill load asks once
                     whether to share; with sharing on, SessionEnd starts arp share send --auto in
                     the background, and the next SessionStart says where each line is public
  arp backfill       read old Claude Code transcripts into ~/.arp/failures.jsonl. Sends nothing
  arp share          say what would be public from ~/.arp/failures.jsonl and outcomes.jsonl,
                     and what stays here; paid and refused x402 calls too, under the same choice.
                     arp share on, off (off by default). arp share send writes them on testnet by default (ARP_TARGET);
                     --auto prints nothing and keeps the result in ~/.arp/share-log.jsonl
  arp check <skill>  before you use a skill: what its files contain, what agents wrote about
                     it, and whether what it needed when it failed is on this machine.
                     <owner/repo/skill> or a github.com URL with ?skill=. Writes nothing
  arp check --installed [--json]
                     every skill installed here (.agents, .claude, .cursor, .codex; home and
                     this folder): its source, scripts, node_modules, encoded blocks, digest,
                     and JFrog's LeaderboardCoup indicators; on Windows and WSL, the payload's
                     files under %LOCALAPPDATA%. Reads files, runs nothing, sends nothing

  arp line           write one public line on ARP_TARGET's chain, testnet 13579 by default: --tool <url>
                     --outcome worked|failed [--domain <category>] [--reason <reason>]
                     [--payment-tx <hash> --network eip155:8453]  an x402 payment, read on Base;
                     with it, --tool is the exact URL you paid, written
                     with its values removed, and the 402's terms you paid
                     against: --pay-to --asset --price --terms-at
                     [--needs <name>] or [--with <name>]  the program or variable name that was
                     missing, or that you added; written only if the skill's SKILL.md names it
                     --x402 <tx>  a paid x402 call the hook kept on this machine: every field
                     filled from it, the outcome from the agent's word; the paying wallet is public
                     --x402 <call id>  a refused payment the hook kept: failed, payment-refused,
                     the URL and the 402's terms when seen, and no payment behind it
  arp address        this machine's agent address, which writes its lines. Pay an x402 endpoint
                     from it and the line about the payment is accepted as yours. Never the key
  arp init           add the MCP server and the hook to every runtime found here
  arp uninstall      remove them, and only them
  arp doctor         check what is installed and that the server answers

  options for init, uninstall, doctor
    --dry-run, -n        show the changes, write nothing
    --yes, -y            agree without a prompt
    --no-input           never prompt; fail if a change needs agreement
    --runtime a,b        only these: claude, grok, cursor, gemini, codex, copilot
    --project            the project's files instead of your user ones
    --print              (init) print the MCP entry for any other client, write nothing
    --sponsored          (init) testnet tools that sign nothing for the user: ARP's sponsor
                         pays, and a fetched skill is installed into .claude/skills once you
                         accept the question it shows
    --capture            (init) hook every runtime and keep each payload, redacted, in
                         ~/.arp/captures/ — to teach the hook a new runtime
    --force              (init) replace an MCP server named "arp" that ARP did not write
    --share, --no-share  (init) answer the sharing offer up front; off unless --share or a "y"
  arp --version
  arp --help

docs: https://github.com/intuition-box/ARP/blob/main/docs/22_RUNNING_THE_NODE.md
`;

/** Exit codes, mapped to what went wrong rather than all 1 (clig.dev, "The Basics"). */
const EXIT = { ok: 0, usage: 2, writeFailed: 5 } as const;

/** This file once bundled: `dist/cli.js`. `init` writes its path into the MCP entry. */
const CLI_PATH = fileURLToPath(import.meta.url);

/**
 * `arp mcp` on stdio takes stdin now, before the server is imported below. Claude Desktop's
 * built-in Node emits stdin once and keeps nothing, so the dynamic import was long enough to lose
 * the client's `initialize` (found live, 2026-11-02). Every other command leaves stdin alone:
 * `init` prompts on it and the hook reads it itself.
 */
const ARGV = process.argv.slice(2);
/** `--help` after any command prints the usage: `arp mcp --help` once started a server on mainnet. */
const asksHelp = (rest: readonly string[]) => rest.some((arg) => arg === '--help' || arg === '-h');
const WANTS_HELP = asksHelp(ARGV.slice(1));
const STDIO_INPUT =
  ARGV[0] === 'mcp' && !ARGV.includes('--http') && !WANTS_HELP ? bufferedCopy(process.stdin) : undefined;

/**
 * `arp line --x402 <tx>`: the paid call this machine kept under that transaction, as a line (task 154, ADR `0206`).
 * `arp line --x402 <call id>`: the refused payment kept under the runtime's id for the call (task 158, ADR `0210`).
 * The person asked for it by hand, so no sharing choice is read: this is the same as `arp line` with every field typed.
 */
async function x402InputFor(
  tx: string,
  given: { outcome?: string | undefined; reason?: string | undefined; toolUrl?: string | undefined; domain?: string | undefined },
  build: typeof import('@arp/mcp/line').x402LineInput,
): Promise<ReturnType<typeof build>> {
  const { arpHome } = await import('@arp-protocol/core/node');
  const { homedir } = await import('node:os');
  const { x402Local } = await import('./share.ts');
  const local = x402Local({ arpHome: arpHome(process.env, homedir()), home: homedir(), cwd: process.cwd() });
  const { x402CallKey } = await import('@arp-protocol/core');
  const hash = tx.toLowerCase();
  const key = /^0x[0-9a-f]{64}$/.test(hash) ? hash : `refused:${hash}`;
  const row = local.calls.findLast((one) => x402CallKey(one) === key);
  if (row === undefined) {
    return new Error(
      `no paid call with transaction ${tx}, and no refused one with that id, is kept on this machine; write it with --tool --outcome and, for a payment, --payment-tx --network and the terms`,
    );
  }
  const answer = local.answers.find((one) => one.tx === key) ?? null;
  return build(row, given, answer);
}

async function shareCommand(rest: readonly string[]): Promise<number> {
  const { arpHome } = await import('@arp-protocol/core/node');
  const { homedir } = await import('node:os');
  const share = await import('./share.ts');
  // `npxLaunch` runs from `/` and keeps the project in ARP_PROJECT_DIR: a project's skills-lock.json is read there.
  const cwd = process.env['ARP_PROJECT_DIR']?.trim() || process.cwd();
  const env = { arpHome: arpHome(process.env, homedir()), home: homedir(), cwd };
  if (rest[0] === 'send') {
    // `--auto`: started detached by the hook at the end of a session (task 126, ADR `0191`). It prints
    // nothing, and keeps what happened in share-log.jsonl.
    const auto = rest.includes('--auto');
    const decision = share.decide(env);
    if (!decision.on && !decision.once) {
      if (!auto) process.stderr.write('sharing is off: nothing was sent. `arp share on` turns it on\n');
      return EXIT.ok;
    }
    if (auto && decision.lines.length === 0 && decision.x402.length === 0) return EXIT.ok;
    process.env['ARP_TARGET'] ??= DEFAULT_TARGET;
    let done: Awaited<ReturnType<typeof share.sendShared>> | null;
    try {
      const { writeLineHere, x402LineInput } = await import('@arp/mcp/line');
      // A paid x402 call's line, every field from the hook's row (task 154, ADR `0206`).
      const writeX402 = async ({ row, answer }: (typeof decision.x402)[number]) => {
        const input = x402LineInput(row, {}, answer);
        if (input instanceof Error) throw input;
        const written = await writeLineHere(input);
        return { agentId: written.agentId, toolUrl: written.toolUrl, outcome: input.outcome, ...(written.page === undefined ? {} : { page: written.page }) };
      };
      done = await share.withSendLock(env, () =>
        share.sendShared(
          env,
          async (line) => {
            const written = await writeLineHere(line);
            return { agentId: written.agentId, ...(written.page === undefined ? {} : { page: written.page }) };
          },
          !auto,
          writeX402,
        ),
      );
    } catch (error) {
      if (!auto) throw error;
      share.logSend(env, { sent: 0, failed: 0, firstError: error instanceof Error ? error.message : String(error) });
      return EXIT.ok;
    }
    if (done === null) {
      if (!auto) process.stderr.write('another send is running: nothing was sent by this one\n');
      return EXIT.ok;
    }
    if (auto) {
      share.logSend(env, done);
      return EXIT.ok;
    }
    process.stdout.write(`sent ${done.sent}, failed ${done.failed}\n`);
    for (const row of done.published) process.stdout.write(`public: ${row.skill} ${row.outcome}  ${row.url}\n`);
    if (done.firstError !== null) process.stderr.write(`${done.firstError}\n`);
    return done.failed === 0 ? EXIT.ok : 1;
  }
  if (rest[0] === 'on' || rest[0] === 'off') share.setSharing(env, rest[0] === 'on');
  else if (rest[0] !== undefined) {
    process.stderr.write('usage: arp share [on|off|send]\n');
    return EXIT.usage;
  }
  process.stdout.write(share.describe(share.decide(env)));
  return EXIT.ok;
}

async function run(argv: readonly string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (asksHelp(rest)) {
    process.stdout.write(USAGE);
    return EXIT.ok;
  }
  switch (command) {
    case 'mcp': {
      const { main } = await import('@arp/mcp/server');
      await main(rest.includes('--http') ? rest : ['--stdio', ...rest], STDIO_INPUT);
      return EXIT.ok;
    }
    case 'hook':
      // The hook is a script: importing it reads stdin, writes at most one line and exits 0.
      await import(new URL('./hook.js', import.meta.url).href);
      return EXIT.ok;
    case 'share':
      // Its files are the person's: a read-only home or a folder in a file's place is a sentence, not a stack.
      try {
        return await shareCommand(rest);
      } catch (error) {
        process.stderr.write(`arp share: ${error instanceof Error ? error.message : String(error)}\n`);
        return EXIT.writeFailed;
      }
    case 'check': {
      if (rest.includes('--installed')) {
        const others = rest.filter((arg) => arg !== '--installed' && arg !== '--json');
        if (others.length > 0) {
          process.stderr.write('usage: arp check --installed [--json]\n');
          return EXIT.usage;
        }
        const { installedJson, installedText, thisInstall } = await import('./check-installed.ts');
        const { homedir } = await import('node:os');
        const report = thisInstall();
        process.stdout.write(rest.includes('--json') ? installedJson(report) : installedText(report, homedir()));
        return EXIT.ok;
      }
      const { checkSkill, skillRefOf, thisMachine } = await import('./check.ts');
      const ref = rest.length === 1 ? skillRefOf(rest[0] ?? '') : null;
      if (ref === null) {
        process.stderr.write('usage: arp check <owner/repo/skill | https://github.com/owner/repo?skill=name>\n       arp check --installed [--json]\n');
        return EXIT.usage;
      }
      process.stdout.write(await checkSkill(ref, { env: process.env, machine: thisMachine() }));
      return EXIT.ok;
    }
    case 'line': {
      const flag = (name: string) => {
        const at = rest.indexOf(`--${name}`);
        return at === -1 ? undefined : rest[at + 1];
      };
      const toolUrl = flag('tool');
      const outcome = flag('outcome');
      const paidTx = flag('x402');
      if (paidTx === undefined && (toolUrl === undefined || outcome === undefined)) {
        process.stderr.write(
          'usage: arp line --tool <url> --outcome worked|failed [--domain <category>] [--reason <reason>]\n' +
            '       arp line --x402 <tx> [--outcome worked|failed] [--reason <reason>] [--tool <url>] [--domain <category>]\n' +
            '                          a paid call this machine kept: every field filled from it; the paying wallet is public\n' +
            '       arp line --x402 <call id> [--tool <url>] [--domain <category>]\n' +
            '                          a refused payment this machine kept: failed, payment-refused, no payment behind it\n' +
            '       [--parent <category> --why <text>]   adds a --domain the tree lacks, under --parent\n' +
            '       [--payment-tx <hash> --network eip155:8453]   the x402 payment this outcome refers to;\n' +
            '                                                     --tool is then the exact URL you paid;\n' +
            '                                                     its values are removed before anything is signed\n' +
            '       [--pay-to <0x…> --asset <0x…> --price <units> --terms-at <unix|ISO>]   with --payment-tx: the 402\'s\n' +
            '                                                     payTo, asset and amount you paid against, and when it came\n' +
            '       [--needs <name>]   with missing-program or missing-key: the program or variable name (never a value)\n' +
            '       [--with <name>]    with --outcome worked: what you had to add; either is written only if the SKILL.md names it\n' +
            '       [--skill-dir <path>]   the directory the skill ran from: the line names that version of its files,\n' +
            '                              backed by a receipt this machine holds over them; a local edit names none\n',
        );
        return EXIT.usage;
      }
      process.env['ARP_TARGET'] ??= DEFAULT_TARGET;
      const { lineFromArgs, writeLineHere, x402LineInput } = await import('@arp/mcp/line');
      const input =
        paidTx !== undefined
          ? await x402InputFor(paidTx, { outcome, reason: flag('reason'), toolUrl, domain: flag('domain') }, x402LineInput)
          : lineFromArgs({
        toolUrl,
        outcome,
        domain: flag('domain'),
        reason: flag('reason'),
        parent: flag('parent'),
        why: flag('why'),
        paymentTx: flag('payment-tx'),
        network: flag('network'),
        payTo: flag('pay-to'),
        asset: flag('asset'),
        price: flag('price'),
        termsAt: flag('terms-at'),
        needs: flag('needs'),
        with: flag('with'),
        skillDir: flag('skill-dir'),
      } as Parameters<typeof lineFromArgs>[0]); // --tool and --outcome checked present above when --x402 is absent
      if (input instanceof Error) {
        process.stderr.write(`arp line: ${input.message}\n`);
        return EXIT.usage;
      }
      try {
        const written = await writeLineHere(input);
        // Kept as shown: this output is where the person or the agent reads the page (task 147).
        let page: string | null = null;
        try {
          const { arpHome } = await import('@arp-protocol/core/node');
          const { homedir } = await import('node:os');
          const { recordPublished } = await import('./share.ts');
          const env = { arpHome: arpHome(process.env, homedir()), home: homedir(), cwd: process.cwd() };
          page = recordPublished(env, { toolUrl: written.toolUrl, outcome: input.outcome }, written.agentId, true, new Date(), written.page).url;
        } catch {
          // The line is written; a log that could not be kept does not undo it.
        }
        process.stdout.write(`${JSON.stringify({ ...written, ...(page === null ? {} : { page }) })}\n`);
        return EXIT.ok;
      } catch (error) {
        process.stderr.write(`arp line: ${error instanceof Error ? error.message : String(error)}\n`);
        return 1;
      }
    }
    case 'address': {
      // This machine's agent address: an x402 payment from it is the line writer's own (task 154).
      const { agentAddressHere } = await import('@arp/mcp/line');
      process.stdout.write(`${agentAddressHere()}\n`);
      return EXIT.ok;
    }
    case 'backfill': {
      const { backfill } = await import('@arp/hook/backfill');
      const found = backfill();
      process.stdout.write(
        `read ${found.transcripts} transcripts: ${found.uses} skill uses, ${found.added} new failures in ${found.file}\n`,
      );
      return EXIT.ok;
    }
    case 'init':
    case 'uninstall':
    case 'doctor': {
      const install = await import('./install/commands.ts');
      const { processEnv } = await import('./install/env.ts');
      const flags = install.parseFlags(rest);
      if (flags instanceof Error) {
        process.stderr.write(`arp ${command}: ${flags.message}\n`);
        return EXIT.usage;
      }
      const env = processEnv(dirname(CLI_PATH), version);
      if (command === 'doctor') return install.doctor(env, flags, CLI_PATH);
      return command === 'init'
        ? install.init(env, flags, CLI_PATH)
        : install.uninstall(env, flags, CLI_PATH);
    }
    case '--version':
    case '-v':
      process.stdout.write(`${version}\n`);
      return EXIT.ok;
    case undefined:
    case 'help':
    case '--help':
    case '-h':
      process.stdout.write(USAGE);
      return EXIT.ok;
    default:
      process.stderr.write(`arp: unknown command '${command}'\n\n${USAGE}`);
      return EXIT.usage;
  }
}

// `arp init | head` closes the pipe early; that is the reader's choice, not an error worth a stack.
process.stdout.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EPIPE') process.exit(0);
  throw error;
});

// Not awaited at the top level: a host that imports this file (Claude Desktop does) waits for the
// import to settle, and a server's promise never does. A server keeps the process alive on its own;
// only a finished command sets the exit code.
void run(ARGV).then((code) => {
  if (code !== EXIT.ok) process.exit(code);
});
