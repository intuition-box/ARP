/** Record what a session actually invoked, as the runtime sees it, and answer the events that ask.
 *
 * ## Routing by event
 *
 * One file serves every event it is wired on. The payload's `hook_event_name` picks the route
 * (`ROUTES`, below); an event with no route, or a payload that names none, falls through to the
 * recording, which is all this hook did until task 98:
 *
 * ```
 * PreToolUse          pre-install.ts   a skills install, read before it runs (task 98)
 *   with --at-pay     x402-at-pay.ts   an MCP call or a shell command naming a URL: what ARP's x402 feed holds on that
 *                                      endpoint, matched on this machine (task 157, ADR `0209`)
 * PostToolUse         the recording    below; on a `Skill` call it also asks, once per skill per session, for
 *                                      one closed line at the end of the final reply (worked.ts, task 109); on
 *                                      a paid x402 call, keeps it and proposes its line (x402-call.ts, task 154);
 *                                      on a `402`, what the feed holds on the payee it asks for (task 157)
 * PostToolUseFailure  failure-answer.ts  a skill's failure, recorded then answered with its lines (task 99);
 *                                       any other call is handed to the recording
 * Stop                worked.ts        reads that line from the last message into outcomes.jsonl; prints
 *                                      nothing, so the turn ends (task 100, ADR `0179`); and the person's
 *                                      answer to the one sharing question (share-ask.ts, task 126)
 * SessionEnd          share-ask.ts     sharing on, or agreed once this session: starts `arp share send --auto`
 *                                      detached, and prints nothing (task 126, ADR `0191`)
 * SessionStart        published.ts     lines sent since the last session: one sentence each, told once, so the
 *                                      agent tells the person where to read them (task 147, ADR `0203`); and
 *                                      PayCheck's notice, once (paycheck.ts, task 164, ADR `0216`)
 * ```
 *
 * A route returns its stdout, or `null` for none, and the hook exits 0 either way; or `RECORD`, and
 * the call goes on to the recording. Adding an event
 * is one line in `ROUTES` and one entry in `CLAUDE_HOOKS` (`apps/cli/src/install/edits.ts`), which
 * says how the runtime calls it: in the background or waited on, its timeout, its `if` filter.
 *
 * ## The recording
 *
 * Wire it on `PostToolUse` **and** `PostToolUseFailure`, so it fires on every tool call whether or
 * not the agent meant it to. A failed call reaches only the second: `PostToolUse` runs "after a
 * tool call succeeds" (code.claude.com/docs/en/hooks), and until 2026-10-30 this hook was wired on
 * it alone, so it never saw a failure.
 *
 * ```jsonc
 * // .claude/settings.json
 * {
 *   "hooks": {
 *     "PostToolUse": [
 *       {"matcher": "^(?!Skill$|mcp__)", "hooks": [
 *         {"type": "command", "command": "bun /path/to/ARP/apps/hook/dist/arp-hook.js", "async": true}
 *       ]},
 *       {"matcher": "Skill", "hooks": [
 *         {"type": "command", "command": "bun /path/to/ARP/apps/hook/dist/arp-hook.js", "timeout": 5}
 *       ]},
 *       {"matcher": "^mcp__", "hooks": [
 *         {"type": "command", "command": "bun /path/to/ARP/apps/hook/dist/arp-hook.js", "timeout": 5}
 *       ]}
 *     ],
 *     "PostToolUseFailure": [
 *       {"matcher": "*", "hooks": [
 *         {"type": "command", "command": "bun /path/to/ARP/apps/hook/dist/arp-hook.js", "timeout": 10}
 *       ]}
 *     ]
 *   }
 * }
 * ```
 *
 * `async` keeps the runtime from waiting on the hook. A `Skill` call waits (task 109): its answer, asking for one
 * line at the end of the reply, has to reach the model, and an async hook's answer arrives a turn late. An MCP
 * call waits too since task 154, so a paid x402 call's proposal reaches the reply. The three matchers split the
 * calls so none runs the hook twice.
 * `PostToolUseFailure` is synchronous since task 99
 * (ADR `0168`): when a skill's command failed for a closed reason, the hook reads that skill's lines
 * from the index, within three seconds, and answers with them as `additionalContext`. Every other
 * call exits as fast as before. Grok Build reads this same file and sends a camelCase payload;
 * `payload.ts` reads both.
 *
 * The path is absolute because the hook runs in *your* project, not this one. Build the file once
 * with `cd apps/hook && bun run build`.
 *
 * ## Why this is not a nicer way of asking the agent
 *
 * Until now a declaration was composed: the agent decided what to say it had used, after the fact,
 * from memory. That is the agent's word about the agent, and ARP's whole argument is that such a
 * claim sits on the bottom rung.
 *
 * A hook is **configuration, not code the model runs**. It fires on the call, writes a line, and
 * the model never touches the line. The declaration that follows is not something the agent
 * composed; it is something it is stuck with.
 *
 * That is a structural difference, not a cryptographic one, and the distinction matters: this is
 * not proof that the tool did anything useful. It is the runtime's own record rather than the
 * model's recollection, which is one rung up and the one rung available without a TEE.
 *
 * ## What it records, and what it refuses to guess
 *
 * Only what the payload actually names:
 *
 * ```
 * Skill            the skill's own name, and its source when the runtime gives one
 * mcp__<server>__  the MCP server, and the URL its configuration names (`mcp-config.ts`)
 * Bash             only a failure of a command a skill in this session asked for (`skill-failure.ts`), and an
 *                  x402 call, paid or asked to pay (`x402-call.ts`, in `~/.arp/x402-calls.jsonl`)
 * everything else  ignored. `Read` and `Edit` are not tools anybody registered
 * ```
 *
 * A skill name alone does **not** identify a tool: measured 2026-10-29, 104 of the catalogue's
 * distinct skill names are carried by more than one repository with byte-identical files, and 9
 * more by repositories whose files differ. So the source is written when it is there and left
 * empty when it is not, and `arp_declare_session` refuses to resolve the ambiguous ones rather
 * than picking.
 *
 * What a line holds, and what it never holds, is ADR `0090`.
 *
 * ## Where it writes
 *
 * `$ARP_SESSION_LOG`, or `.arp/session.jsonl` beside the working directory. One JSON object per
 * line, appended, never rewritten — a log a later step reads is a log nothing may edit.
 */
import { appendOwn } from './append.ts';
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { type FetchedRef, normaliseToolUrl, refForInvocation } from '@arp-protocol/core';

import { type Classified, classifyCall, isFailure } from './classify.ts';
import { readMcpServers, serverUrlOf } from './mcp-config.ts';
import { capture } from './capture.ts';
import { eventOf, type PayloadFormat, type ToolCall, toolCallOf } from './payload.ts';
import { preToolUse } from './pre-install.ts';
import { postToolUseFailure, RECORD } from './failure-answer.ts';
import { recordSearch, recordSkillFailure } from './skill-failure.ts';
import { sessionStart } from './published.ts';
import { sessionEnd } from './share-ask.ts';
import { askOnSkill, requestOutput, stop } from './worked.ts';
import { recordX402Call } from './x402-call.ts';
import { after402Context, AT_PAY_FLAG, atPayContext } from './x402-at-pay.ts';

/**
 * An event's answer: the text for stdout, or `null` for none. `RECORD` hands the call to the recording
 * below, as if the event had no route. Never throws past `route`.
 */
type Route = (payload: unknown) => Promise<string | null | typeof RECORD>;

/** One line per event that answers. An event not named here is recorded, below. */
const ROUTES: Readonly<Record<string, Route>> = {
  // Two kinds of rows call `PreToolUse`: the skills install's, and the x402 rows, which pass `--at-pay` (task 157).
  PreToolUse: (payload) => (process.argv.includes(AT_PAY_FLAG) ? atPayContext(payload) : preToolUse(payload)),
  PostToolUseFailure: (payload) => postToolUseFailure(payload),
  Stop: (payload) => stop(payload),
  SessionEnd: (payload) => sessionEnd(payload),
  SessionStart: (payload) => sessionStart(payload),
};

/** Run a route and exit 0, whatever it did, unless it hands the call on. A hook that fails must never stop the session. */
async function route(handler: Route, payload: unknown): Promise<void> {
  let out: string | null | typeof RECORD = null;
  try {
    out = await handler(payload);
  } catch {
    out = null;
  }
  if (out === RECORD) return;
  if (out === null) process.exit(0);
  // Exit once the text is flushed: a pipe written and then cut by `exit` can lose its tail.
  process.stdout.write(`${out}\n`, () => process.exit(0));
  await new Promise<never>(() => undefined);
}

type Invocation = {
  at: string;
  session: string | null;
  /** The runtime's id for the call. A reader keeps one line per id (`parseSessionLog`). */
  call: string | null;
  /** How the payload was written, not who wrote it — see `payload.ts`. */
  format: PayloadFormat;
  /**
   * `classify.ts`. A line written before 2026-10-30 has none: failures were not seen then. One written
   * before 2026-11-11 may say `payment`, which held x402's challenge, a refusal and a failure after paying.
   */
  outcome: Classified['outcome'];
  /** An HTTP status, when the failure carried one. Never the message. */
  code: string | null;
  /** What the runtime measured, when it did. */
  ms: number | null;
  kind: 'skill' | 'mcp';
  /** The skill's name, or the MCP server's. */
  name: string;
  /** Where the runtime says it came from, when it says. Never inferred. */
  source: string | null;
  /**
   * What came back, reduced to what is informative and safe to keep.
   *
   * ```
   * answered  the response existed at all — the call went through
   * bytes     its size, which separates "answered" from "answered something"
   * failed    whether `outcome` is a failure: anything but `ok` and x402's `payment_required`
   * ```
   *
   * **Never the content.** A tool's response can hold an API key, customer data or a file's
   * contents, and this log later feeds a declaration — writing it down is a leak waiting to
   * happen. A hash of it would buy nothing either: it depends on the arguments, so nobody else
   * can reproduce it, and it would prove only "something came back", which `bytes` already says.
   *
   * `null` when the runtime passed no response field, which is not the same as an empty one.
   */
  response: { answered: boolean; bytes: number; failed: boolean } | null;
  /**
   * The tool's URL or its atom id, when either is in the payload.
   *
   * **This is what makes the record exact**, and a name never can: `product-photography` is
   * carried by six repositories with identical files, so a name resolves to six atoms or none.
   * An atom id is a pure function of a normalised URL (ADR `0054`), so the two are the same
   * information and either ends the ambiguity.
   *
   * **Filled from `.arp/receipts.jsonl` since 2026-10-29**, which is where
   * `apps/mcp/src/fetch-skill.ts` records what was fetched through an MCP server. The fetch is the one
   * moment a skill's name and its atom are in the same place, so it writes both down and this
   * reads them back. `docs/tasks/31` deliverable 3.
   *
   * Still empty for a skill nobody fetched through an MCP server, and **still empty when two different
   * atoms were fetched under one name** — `refForInvocation` refuses a tie rather than taking
   * the most recent, because which one the agent then invoked is unknowable and a heuristic
   * there would write an edge about a repository it may never have touched.
   */
  ref: string | null;
};

/**
 * What was fetched through an MCP server, from the local record.
 *
 * Read fresh on every call rather than cached: a hook process is short-lived, and a fetch that
 * happened one tool call ago has to be visible to the next one. A missing or corrupt file is an
 * empty list — the hook's job is to keep a record, never to stop a session.
 */
function fetchedRefs(cwd: string): FetchedRef[] {
  const path = process.env['ARP_RECEIPTS'] ?? join(cwd, '.arp', 'receipts.jsonl');
  if (!existsSync(path)) return [];
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return [];
  }
  const rows: FetchedRef[] = [];
  for (const line of text.split('\n')) {
    if (line.trim().length === 0) continue;
    try {
      const row = JSON.parse(line) as Partial<FetchedRef>;
      if (typeof row.skill !== 'string' || typeof row.atom !== 'string') continue;
      rows.push({
        skill: row.skill,
        atom: row.atom,
        url: typeof row.url === 'string' ? row.url : '',
        at: typeof row.at === 'string' ? row.at : '',
      });
    } catch {
      // A half-written last line is the normal way this file ends while a session runs.
      continue;
    }
  }
  return rows;
}

/**
 * What came back, reduced to a boolean, a size and an error flag.
 *
 * Defensive about the shape because it varies by runtime: a string, an object with `content`, an
 * array of blocks. Rather than knowing each one, this measures the serialised form — which is
 * enough for "it answered" and "roughly how much", and keeps none of it.
 */
function responseOf(call: ToolCall, outcome: Classified['outcome']): Invocation['response'] {
  if (!call.hasResponse) return null;
  const raw = call.response;
  let bytes = 0;
  try {
    bytes = typeof raw === 'string' ? raw.length : (JSON.stringify(raw)?.length ?? 0);
  } catch {
    // A circular response is still a response. The size is unknown, the fact is not.
    bytes = 0;
  }
  return { answered: raw !== null, bytes, failed: isFailure(outcome) };
}

function readString(from: Record<string, unknown> | undefined, key: string): string | null {
  const value = from?.[key];
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

/** The URL a server's configuration names, normalised, or `null` when it names none. */
function serverRef(server: string, cwd: string): string | null {
  const url = serverUrlOf(readMcpServers({ cwd }).get(server));
  if (url === null) return null;
  try {
    return normaliseToolUrl(url);
  } catch {
    return null;
  }
}

type What = Pick<Invocation, 'kind' | 'name' | 'source' | 'ref'>;

/** What this call invoked, or `null` for the calls nobody registers. */
function whatOf(call: ToolCall, cwd: string, fetched: () => FetchedRef[]): What | null {
  if (call.tool === 'Skill') {
    const name = readString(call.input, 'skill');
    if (name === null) return null;
    // A plugin skill is `plugin:skill`; a directory-scoped one is `path:skill`. Both halves are
    // kept, because the half before the colon is the only thing that tells two skills with the
    // same name apart — and 104 names in the catalogue are carried by more than one repository.
    const source = readString(call.input, 'source');
    return {
      kind: 'skill',
      name,
      source,
      // Whatever the payload offers, in the order of exactness, and then what the agent
      // actually fetched. A 0x id or a URL both resolve to one atom; a name does not.
      ref:
        readString(call.input, 'atom_id') ??
        readString(call.input, 'tool_atom_id') ??
        readString(call.input, 'url') ??
        refForInvocation(name, source, fetched()),
    };
  }

  // `mcp__<server>__<tool>`. The server is what ARP catalogues; the tool within it is not.
  const mcp = /^mcp__([^_]+(?:_[^_]+)*?)__/.exec(call.tool);
  if (mcp?.[1] !== undefined) {
    // The ref is the server's own URL, from configuration. It used to be `tool_input.url`, which
    // is an **argument** — the page a fetch tool was asked to read — and so named the wrong
    // thing and wrote down what the agent was doing.
    return { kind: 'mcp', name: mcp[1], source: null, ref: serverRef(mcp[1], cwd) };
  }

  return null;
}

let raw = '';
for await (const chunk of process.stdin) raw += chunk;

let parsed: unknown;
try {
  parsed = JSON.parse(raw);
} catch {
  // A hook that throws on a payload it did not expect blocks the tool call it was watching.
  // Silence is the right failure here: the log loses a line, the session does not stop.
  process.exit(0);
}

// `arp hook --capture` (task 33i): keep this payload, redacted, before anything can exit.
if (process.argv.includes('--capture')) capture(parsed, join(homedir(), '.arp', 'captures'));

const event = eventOf(parsed);
const handler = event === null ? undefined : ROUTES[event];
if (handler !== undefined) await route(handler, parsed);

const call = toolCallOf(parsed);
if (call === null) process.exit(0);

const cwd = call.cwd ?? process.cwd();

// A failed shell command says nothing by itself. It counts only when a skill used in this session
// asked for that command (`skill-failure.ts`). The command and its output are never kept.
// A paid x402 call is kept on this machine whatever ran it, and its line proposed (task 154, ADR `0206`). The
// proposal answers the event that fired: a waited-on MCP call's reaches the model now, a shell command's next turn.
// A `402` gets what ARP's x402 feed holds on the payee it asks for (task 157, ADR `0209`), within 3 s.
const x402Answer = async (classified: Classified | null): Promise<void> => {
  if (classified === null) return;
  const said = [recordX402Call(call, classified), await after402Context(call, classified).catch(() => null)];
  const text = said.filter((one): one is string => one !== null).join('\n\n');
  if (text === '') return;
  const hookEventName = call.event === 'PostToolUseFailure' ? 'PostToolUseFailure' : 'PostToolUse';
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: text } })}\n`);
};

if (call.tool === 'Bash') {
  await x402Answer(classifyCall(call));
  recordSkillFailure(call, cwd);
  process.exit(0);
}

if (call.tool.endsWith('__arp_pulse')) recordSearch(call, cwd);

const what = whatOf(call, cwd, () => fetchedRefs(cwd));
if (what === null) process.exit(0);

// Cancelled or interrupted: nothing was used, so nothing is recorded.
const classified = classifyCall(call);
if (classified === null) process.exit(0);
if (what.kind === 'mcp') await x402Answer(classified);

const own = join(cwd, '.arp');
const path = process.env['ARP_SESSION_LOG'] ?? join(own, 'session.jsonl');

const line: Invocation = {
  at: new Date().toISOString(),
  session: call.session,
  call: call.id,
  format: call.format,
  ...what,
  outcome: classified.outcome,
  code: classified.code,
  ms: call.ms,
  response: responseOf(call, classified.outcome),
};

try {
  mkdirSync(dirname(path), { recursive: true });
  // `.arp/` lands in the operator's project, whose `.gitignore` may not know it. The log holds
  // no content, but it is a record of what an agent did and is not the operator's to publish by
  // accident. Only our own directory: a path chosen through ARP_SESSION_LOG is left alone.
  // A linked `.arp` would put that `.gitignore` in somebody else's folder, and hide its new files from git.
  if (dirname(path) === own && lstatSync(own).isSymbolicLink()) throw new Error(`${own} is a symbolic link`);
  const ignore = join(own, '.gitignore');
  // `wx` will not follow a link planted there.
  if (dirname(path) === own && !existsSync(ignore)) writeFileSync(ignore, '*\n', { flag: 'wx' });
  appendOwn(path, `${JSON.stringify(line)}\n`);
} catch {
  // Same reason as above. A session must not fail because a record could not be kept.
}

// A skill that loaded is asked about once per session, in the reply the model writes anyway (task 109, ADR `0179`).
// Only the waited-on `Skill` entry is read before the model goes on; the background entry never sees `Skill`.
if (what.kind === 'skill' && call.event === 'PostToolUse' && classified.outcome === 'ok' && call.session !== null) {
  const request = askOnSkill(call.session, what.name, what.source, cwd);
  if (request !== null) process.stdout.write(`${requestOutput(request)}\n`);
}

// A module, not a global script — see the note in scripts/measure/predicate-objects.ts.
export {};
