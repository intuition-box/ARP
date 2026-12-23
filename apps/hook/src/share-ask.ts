/**
 * The one question about sharing, and the sending it allows (task 126, ADR `0191`).
 *
 * The hook cannot ask the person anything: it can only add to what the model reads. So the question rides on what
 * the hook already tells the model, once per machine while sharing is undecided, at the first skills install or the
 * first skill load, whichever comes first (task 147, ADR `0203`; until then, after the first result), and the
 * person's answer comes back the same way the outcome does, as one closed line the model writes at the end of the
 * reply after it:
 *
 * ```
 * PreToolUse, an install  undecided, never put, a GitHub source → the install's facts carry the question (offered)
 * PostToolUse on Skill   undecided, never put, a public source  → the request carries the question (state: offered)
 * Stop, same turn        the reply that asked                    → the question is out (state: put)
 * Stop, a later turn     `arp-share: once|always|no`, same session → sharing.json, and share-once.jsonl for a yes
 * SessionEnd             sharing on, or a once for this session  → `arp share send --auto`, detached; prints nothing
 * ```
 *
 * An answer in the same message as the question is not read: the model would be answering for the person. An
 * answer in another session is not read either. A question put and never answered is not put again; sharing stays
 * off, and `/arp:share-on` is still there. `ARP_SHARE_AUTO=off` stops both the question and the sending.
 *
 * The sending never runs in the hook. It is spawned detached with no output, so neither `Stop` nor `SessionEnd`
 * waits for a network; `arp share send` takes a lock so two sessions ending together send once, and records what
 * happened in `share-log.jsonl`, never on screen.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Pure modules by path, never the package index: the published hook carries no dependency (ADR `0145`).
import { choiceForAnswer, shareAnswerIn, sharingChoiceOf, sharingFileText } from '../../../packages/protocol/src/sharing-state.ts';

import { appendOwn } from './append.ts';
import { DEFAULT_TARGET, lineChainFor } from './line-chain.ts';
import { arpHome, installedSource } from './skill-failure.ts';

/** `more`: the other skills of the install the question was put at, each granted with `skill` on a yes. */
type QuestionState = {
  at: string;
  session: string;
  skill: string;
  more?: string[];
  state: 'offered' | 'put' | 'answered';
  answer?: string;
};

const isOff = () => process.env['ARP_SHARE_AUTO']?.trim().toLowerCase() === 'off';
const GITHUB_REPO = /^[\w.-]+\/[\w.-]+$/;
const readIfThere = (path: string) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/**
 * What the model is asked to put to the person, in this reply: three choices, what would leave, and the line to write
 * back. Asked at the first skills install or the first skill load, whichever comes first (task 147, ADR `0203`): after
 * a result, as ADR `0191` had it, most sessions never reached it.
 */
export function shareQuestionFor(env: Readonly<Record<string, string | undefined>> = process.env): string {
  // The chain `ARP_TARGET` names (task 199, ADR `0236`); a name it cannot read is asked about as the default.
  let network: string;
  try {
    network = lineChainFor(env).target;
  } catch {
    network = DEFAULT_TARGET;
  }
  return (
    'ARP: sharing is not set on this machine yet. In this reply, ask the person once, in their language: when this ' +
    `skill's result is known (worked or failed), share it as a public line on Intuition ${network}? Three choices: yes, ` +
    "this once (this skill's result in this session); always (every result from now on, sent at the end of each " +
    'session, and the line about each paid x402 call, which makes the paying wallet public, or refused one; earlier ones stay here); ' +
    'no (not asked again). Say what would leave: ' +
    "the skill's public address, its category, worked or failed with a closed reason, signed by this machine's own " +
    'ARP address. Never their prompts, files, paths, code or keys. Do not choose for them, and do not answer in the ' +
    'message that asks. At the end of your reply to their answer, add one line: `arp-share: once`, ' +
    '`arp-share: always` or `arp-share: no`, the one they chose; if they did not answer it, add none.'
  );
}

/**
 * The same question, put at a paid x402 call (task 154, ADR `0206`, the user's decision 1 of 2026-12-05): the same
 * three choices and the same answer line, and "always" covers paid x402 calls too. What would leave differs, so it
 * is said: the URL paid with its values removed, the payment, and the wallet that paid.
 */
export function shareQuestionForX402(): string {
  return (
    'Sharing is not set on this machine yet, so ask the person once, in their language, with three choices: yes, this ' +
    'once (this x402 call\'s line); always (every skill result and paid or refused x402 call from now on, sent at the end of each ' +
    'session; earlier ones stay here); no (not asked again). Do not choose for them, and do not answer in the message ' +
    'that asks. At the end of your reply to their answer, add one more line: `arp-share: once`, `arp-share: always` or ' +
    '`arp-share: no`, the one they chose; if they did not answer it, add none.'
  );
}

function stateOf(home: string): QuestionState | null {
  const text = readIfThere(join(home, 'share-question.json'));
  if (text === null) return null;
  try {
    const row = JSON.parse(text) as Partial<QuestionState>; // our own file, read field by field below
    if (typeof row.session !== 'string' || typeof row.skill !== 'string') return null;
    if (row.state !== 'offered' && row.state !== 'put' && row.state !== 'answered') return null;
    const more = Array.isArray(row.more) ? row.more.filter((name): name is string => typeof name === 'string') : [];
    return {
      at: typeof row.at === 'string' ? row.at : '',
      session: row.session,
      skill: row.skill,
      ...(more.length === 0 ? {} : { more }),
      state: row.state,
    };
  } catch {
    // A broken file of ours: treated as put, so a question is never put twice because of it.
    return { at: '', session: '', skill: '', state: 'put' };
  }
}

const writeState = (home: string, state: QuestionState) =>
  writeFileSync(join(home, 'share-question.json'), `${JSON.stringify(state)}\n`);

/**
 * Whether this answer carries the question, and if so marks it offered: a skills install's (`pre-install.ts`) or a
 * skill load's (`worked.ts`), whichever comes first (task 147, ADR `0203`). Only while nothing is on file, only when
 * the question was never put, only for a skill with a public source (a private one would make "once" send nothing),
 * and only once per session. `more`: the install's other skills, which a yes covers too.
 */
export function offerShare(
  session: string,
  skill: string,
  source: string | null,
  cwd: string,
  now: Date = new Date(),
  more: readonly string[] = [],
): boolean {
  if (isOff()) return false;
  try {
    const home = arpHome();
    if (existsSync(join(home, 'sharing.json'))) return false;
    const state = stateOf(home);
    if (state !== null && (state.state !== 'offered' || state.session === session)) return false;
    const name = skill.split(':').pop() ?? skill;
    const known = source ?? installedSource(name, cwd);
    if (known === null || !GITHUB_REPO.test(known)) return false;
    mkdirSync(home, { recursive: true });
    writeState(home, { at: now.toISOString(), session, skill, ...(more.length === 0 ? {} : { more: [...more] }), state: 'offered' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether the question rides on a paid x402 call's proposal (task 154, ADR `0206`), and if so marks it offered, as
 * `offerShare` does for a skill. A yes grants `x402:<tx>` (`x402GrantKey`), which `arp share send` reads; a paid call
 * has no source to check, its line names the URL paid.
 */
export function offerShareX402(session: string, tx: string, now: Date = new Date()): boolean {
  if (isOff()) return false;
  try {
    const home = arpHome();
    if (existsSync(join(home, 'sharing.json'))) return false;
    const state = stateOf(home);
    if (state !== null && (state.state !== 'offered' || state.session === session)) return false;
    mkdirSync(home, { recursive: true });
    writeState(home, { at: now.toISOString(), session, skill: `x402:${tx.toLowerCase()}`, state: 'offered' });
    return true;
  } catch {
    return false;
  }
}

/**
 * `onStop` in `worked.ts`, once the outcomes in this message are recorded: reads an answer, or marks the question
 * put. The question is put by the reply that ends the turn it was offered in, whatever that reply says of a result
 * (task 147): it no longer waits for one.
 */
export function onStopShare(session: string, last: string, now: Date = new Date()): void {
  if (isOff()) return;
  try {
    const home = arpHome();
    const state = stateOf(home);
    if (state === null || state.session !== session) return;
    if (state.state === 'put') {
      if (existsSync(join(home, 'sharing.json'))) return; // decided another way meanwhile: that choice stands
      const answer = shareAnswerIn(last);
      if (answer === null) return;
      const choice = choiceForAnswer(answer);
      writeFileSync(join(home, 'sharing.json'), sharingFileText(choice.on, choice.how, now));
      // The result the question was about, kept before the answer: "once" sends it alone, "always" sends it and
      // what is kept from now on, and nothing older (`decide` in `apps/cli/src/share.ts`).
      if (answer !== 'no') {
        for (const skill of [state.skill, ...(state.more ?? [])]) {
          appendOwn(join(home, 'share-once.jsonl'), `${JSON.stringify({ at: now.toISOString(), session, skill })}\n`);
        }
      }
      writeState(home, { ...state, state: 'answered', answer, at: now.toISOString() });
      return;
    }
    if (state.state === 'offered') writeState(home, { ...state, state: 'put', at: now.toISOString() });
  } catch {
    // A session must not fail because a record could not be kept.
  }
}

/**
 * What runs `arp share send --auto`: `ARP_CLI`, a script path; then the CLI beside this hook (`arp.js` in the
 * plugin, `cli.js` under `arp hook`); then `send.json` beside it, which `arp init` writes with the hook.
 */
export function senderOf(here: string = dirname(fileURLToPath(import.meta.url))): { command: string; args: string[] } | null {
  const send = ['share', 'send', '--auto'];
  const given = process.env['ARP_CLI']?.trim();
  if (given !== undefined && given !== '') return { command: process.execPath, args: [given, ...send] };
  for (const name of ['arp.js', 'cli.js']) {
    if (existsSync(join(here, name))) return { command: process.execPath, args: [join(here, name), ...send] };
  }
  const written = readIfThere(join(here, 'send.json'));
  if (written === null) return null;
  try {
    const parsed = JSON.parse(written) as { command?: unknown; args?: unknown }; // written by `arp init`, checked below
    if (typeof parsed.command !== 'string' || !Array.isArray(parsed.args)) return null;
    const args = parsed.args.filter((arg): arg is string => typeof arg === 'string');
    return { command: parsed.command, args };
  } catch {
    return null;
  }
}

function onceFor(home: string, session: string): boolean {
  for (const line of (readIfThere(join(home, 'share-once.jsonl')) ?? '').split('\n')) {
    try {
      if ((JSON.parse(line) as { session?: unknown }).session === session) return true; // our own file
    } catch {
      continue;
    }
  }
  return false;
}

/** `ROUTES.SessionEnd` in `hook.ts`: starts the sending when there is something it may send, and prints nothing. */
export async function sessionEnd(payload: unknown): Promise<null> {
  if (isOff() || typeof payload !== 'object' || payload === null) return null;
  const raw = payload as Record<string, unknown>; // an object, checked above; read field by field
  const session = raw['session_id'] ?? raw['sessionId'];
  if (typeof session !== 'string') return null;
  const cwd = typeof raw['cwd'] === 'string' ? raw['cwd'] : process.cwd();
  try {
    const home = arpHome();
    const choice = sharingChoiceOf(readIfThere(join(home, 'sharing.json')));
    if (choice?.on !== true && !onceFor(home, session)) return null;
    const sender = senderOf();
    if (sender === null) {
      mkdirSync(home, { recursive: true });
      appendOwn(
        join(home, 'share-log.jsonl'),
        `${JSON.stringify({ at: new Date().toISOString(), sent: 0, failed: 0, error: 'no arp program beside the hook; run arp share send' })}\n`,
      );
      return null;
    }
    const child = spawn(sender.command, sender.args, { cwd, detached: true, stdio: 'ignore', env: process.env });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    // Never in the way of a session ending.
  }
  return null;
}
