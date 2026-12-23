/**
 * `PreToolUse` on `Bash`: what a skill contains, shown before `npx skills add` installs it (task 98,
 * ADR `0167`).
 *
 * The command is read for a skills install (`skillInstallOf`); anything else returns `null` and the
 * hook exits 0 with nothing on stdout, which the runtime reads as "no opinion". An install is read
 * from GitHub (`readSkillInstall`, through `readPulse`) and answered with two fields of Claude Code's
 * hook output (code.claude.com/docs/en/hooks, "JSON output", read 2026-11-10):
 *
 * ```
 * systemMessage                          shown to the person, before the command runs
 * hookSpecificOutput.additionalContext   given to the agent, "alongside the tool result"
 * ```
 *
 * **No `permissionDecision`, ever**: facts, not a verdict, and nothing blocks (ADR `0165`). The
 * runtime's own permission flow decides whether the command runs, as it would without this hook.
 *
 * ## What leaves the machine
 *
 * The repository and the skill names the command already carries, in requests to `api.github.com`
 * and `raw.githubusercontent.com`, the same requests the install itself is about to make. Nothing
 * the person typed, no file of theirs and no part of the command beyond the source. A token is read
 * from `GITHUB_TOKEN` or `GH_TOKEN` when set and sent to GitHub only.
 *
 * Since task 147 (ADR `0203`), two more things ride on the same answer:
 *
 * ```
 * what agents wrote     the index's lines on each skill, by distinct wallet, ARP's tests and its payers left out;
 *                       the skill's atom URI is all that is sent, within 3 s; nothing when there are none
 * the sharing question  while sharing is undecided, asked here, at the first install, rather than after a result
 * ```
 *
 * Since task 193 (ADR `0231`), skills.sh's security audits of each skill, every partner's verdict dated and linked:
 * the `owner/repo/skill` the command already names is sent to skills.sh, within 3 s; a read that fails says so.
 *
 * `ARP_FAILURE_LINES=off` sends nothing to the index; `ARP_SHARE_AUTO=off` keeps the question out;
 * `ARP_SKILL_AUDITS=off` sends nothing to skills.sh.
 *
 * Imports are by path, never the core package's index: the index pulls viem, and the hook ships
 * without it (task 84).
 */
import { createHash } from 'node:crypto';

import {
  type ArpTests,
  linesSentence,
  readSkillLines,
  skillAtom,
  skillUrlOf,
  withoutTests,
} from '../../../packages/protocol/src/failure-lines.ts';
import { githubPulseSource } from '../../../packages/protocol/src/pulse.ts';
import { auditsSentence, readSkillAudits } from '../../../packages/protocol/src/skill-audits.ts';
import {
  type InstallRead,
  MAX_SKILLS_READ,
  readSkillInstall,
  type SkillInstall,
  skillInstallOf,
  skillInstallReport,
} from '../../../packages/protocol/src/skill-install.ts';
import {
  isWithdrawnSource,
  isWithdrawnUrl,
  withdrawnNotice,
  withdrawnSet,
} from '../../../packages/protocol/src/withdrawn.ts';
import withdrawnSources from '../../../data/catalogue/withdrawn-sources.json';
// The list the site reads (`/test-identities`), so the hook leaves out what the site leaves out, and shows what it
// shows: `agents.shown` passes through with the range (agent 12, ADR `0207`).
import testIdentities from '../../web/src/data/arp-test-identities.json';

import { lineChainFor } from './line-chain.ts';
import { toolCallOf } from './payload.ts';
import { offerShare, shareQuestionFor } from './share-ask.ts';

/** The index's whole budget, as for a failure's answer (`ANSWER_MS`, ADR `0168`). */
export const INDEX_BUDGET_MS = 3_000;

const ARP_TESTS: ArpTests = {
  wallets: testIdentities.addresses.map((row) => row.address),
  chainId: testIdentities.chainId,
  agents: testIdentities.agents,
};

const sha256 = (text: string) => createHash('sha256').update(text, 'utf8').digest();

type FetchLike = NonNullable<Parameters<typeof readSkillLines>[1]['fetch']>;

/**
 * What agents wrote on these skills, one sentence each, or `null` when nobody did, the read failed or took longer
 * than `budgetMs`. Only each skill's atom URI and the vocabulary's words are sent.
 */
export async function indexLinesFor(
  repo: string,
  skills: readonly string[],
  env: Record<string, string | undefined>,
  fetcher?: FetchLike,
  budgetMs: number = INDEX_BUDGET_MS,
): Promise<string | null> {
  if (env['ARP_FAILURE_LINES'] === 'off' || skills.length === 0) return null;
  // The chain `ARP_TARGET` names, testnet by default (task 199, ADR `0236`); a name it cannot read says nothing.
  let chain;
  try {
    chain = lineChainFor(env);
  } catch {
    return null;
  }
  // ARP's own test identities are testnet's, so they are left out there only.
  const where = chain.target === 'testnet' ? `${chain.where}, ARP's own tests left out` : chain.where;
  const graphqlUrl = env['INTUITION_GRAPHQL_URL'] ?? chain.graphqlUrl;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  const one = async (skill: string): Promise<string | null> => {
    const url = skillUrlOf(repo, skill);
    if (url === null) return null;
    const { uri, label } = skillAtom(url, sha256);
    const usage = await readSkillLines(uri, {
      graphqlUrl,
      inContextOf: chain.inContextOf,
      payers: chain.payers,
      timeoutMs: budgetMs,
      ...(fetcher === undefined ? {} : { fetch: fetcher }),
    });
    return linesSentence(chain.target === 'testnet' ? withoutTests(usage, ARP_TESTS) : usage, label, where, 'What agents wrote on');
  };
  // Silence is the right failure: the install's own facts are already there.
  const read = Promise.all(skills.map((skill) => one(skill).catch(() => null))).then((found) => {
    const said = found.filter((line): line is string => line !== null);
    return said.length === 0 ? null : said.join('\n');
  });
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * skills.sh's audits of these skills, one block each, or `null` when switched off or there is no skill to ask about.
 * A read that fails or runs past `budgetMs` says so in its block.
 */
export async function auditLinesFor(
  repo: string,
  skills: readonly string[],
  env: Record<string, string | undefined>,
  fetcher?: typeof fetch,
  budgetMs: number = INDEX_BUDGET_MS,
): Promise<string | null> {
  if (env['ARP_SKILL_AUDITS'] === 'off' || skills.length === 0) return null;
  const reads = await Promise.all(
    skills.map((skill) =>
      readSkillAudits(repo, skill, { timeoutMs: budgetMs, ...(fetcher === undefined ? {} : { fetch: fetcher }) }).then(
        (read) => auditsSentence(read, `${repo}/${skill}`),
      ),
    ),
  );
  return reads.join('\n');
}

/** The skills an install names, as many as GitHub is read for, or those it read when it takes them all. */
function skillsOf(install: Extract<SkillInstall, { kind: 'github' }>, read: InstallRead): string[] {
  if (install.skills !== 'all') return install.skills.slice(0, MAX_SKILLS_READ);
  return read.kind === 'github' ? read.readings.map((reading) => reading.skill) : [];
}

/** GitHub's whole budget for one install. The entry's own timeout (`edits.ts`) is well above it. */
export const GITHUB_BUDGET_MS = 6_000;

/**
 * Before the budget ends, the skill's other files stop being fetched (task 112), so what was read is
 * reported in time; a file not read by then is named as not fetched.
 */
const DIRECTORY_MARGIN_MS = 1_500;

/** Claude Code caps `additionalContext` and `systemMessage` at 10,000 characters. */
const OUTPUT_CAP = 9_500;

const FOR_THE_AGENT =
  "This is what the skill's own files contain, read by ARP's hook before the install ran. " +
  'They are facts, not a verdict, and nothing was blocked. The person was shown the same lines.';

const WITHDRAWN = withdrawnSet(withdrawnSources.sources);

const WITHDRAWN_FOR_THE_AGENT =
  "ARP's hook read nothing of this source: it is on ARP's withdrawn list, and nothing was blocked. " +
  'Tell the person before the install runs. The person was shown the same line.';

/** The source an install names, when it is on the withdrawn list (task 189, ADR `0227`); `null` otherwise. */
export function withdrawnSourceOf(install: SkillInstall): string | null {
  if (install.kind === 'github') return isWithdrawnSource(install.repo, WITHDRAWN) ? install.repo : null;
  return isWithdrawnUrl(install.source, WITHDRAWN) ? install.source : null;
}

function capped(text: string): string {
  return text.length <= OUTPUT_CAP ? text : `${text.slice(0, OUTPUT_CAP)}\n… (cut)`;
}

/**
 * The hook's stdout for one `PreToolUse` payload, or `null` when the call is not a skills install.
 * `fetch` is there for a test; the hook passes none.
 */
export async function preToolUse(
  raw: unknown,
  options: {
    env?: NodeJS.ProcessEnv;
    fetch?: typeof fetch;
    budgetMs?: number;
    indexFetch?: FetchLike;
    /** skills.sh, for the audits; GitHub's `fetch` when not given, the global one when neither is. */
    auditFetch?: typeof fetch;
  } = {},
): Promise<string | null> {
  const call = toolCallOf(raw);
  if (call === null || call.tool !== 'Bash') return null;
  const command = call.input?.['command'];
  if (typeof command !== 'string') return null;
  const install = skillInstallOf(command);
  if (install === null) return null;
  // A withdrawn source is not read: no request to GitHub, none to the index, no sharing question.
  const withdrawn = withdrawnSourceOf(install);
  if (withdrawn !== null) {
    const notice = withdrawnNotice(withdrawn, withdrawnSources);
    return JSON.stringify({
      systemMessage: notice,
      hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: `${notice}\n\n${WITHDRAWN_FOR_THE_AGENT}` },
    });
  }

  const env = options.env ?? process.env;
  const token = (env['GITHUB_TOKEN'] ?? env['GH_TOKEN'])?.trim() || undefined;
  const budgetMs = options.budgetMs ?? GITHUB_BUDGET_MS;
  // The answer is due at the budget; the requests are cut a little later, so a request cut at the
  // budget reads as "no answer in time" and not as a failed read.
  const deadline = new Promise<void>((resolve) => setTimeout(resolve, budgetMs));
  const directoryBy = new Promise<void>((resolve) =>
    setTimeout(resolve, Math.max(0, budgetMs - DIRECTORY_MARGIN_MS)),
  );
  const source = githubPulseSource({
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
    ...(token === undefined ? {} : { token }),
    timeoutMs: budgetMs + 500,
    signal: AbortSignal.timeout(budgetMs + 500),
  });
  // Named skills are looked up beside GitHub; `--all` needs GitHub's listing first.
  const named =
    install.kind === 'github' && install.skills !== 'all'
      ? indexLinesFor(install.repo, install.skills.slice(0, MAX_SKILLS_READ), env, options.indexFetch)
      : null;
  const auditFetch = options.auditFetch ?? options.fetch;
  // Within the install's own budget, so a silent skills.sh never holds the answer past it.
  const auditMs = Math.min(INDEX_BUDGET_MS, budgetMs);
  const namedAudits =
    install.kind === 'github' && install.skills !== 'all'
      ? auditLinesFor(install.repo, install.skills.slice(0, MAX_SKILLS_READ), env, auditFetch, auditMs)
      : null;
  const read = await readSkillInstall(install, source, deadline, directoryBy);
  const skills = install.kind === 'github' ? skillsOf(install, read) : [];
  // After a listing, the index and skills.sh are asked side by side.
  const [lines, audits] =
    install.kind === 'github'
      ? await Promise.all([
          named ?? indexLinesFor(install.repo, skills, env, options.indexFetch),
          namedAudits ?? auditLinesFor(install.repo, skills, env, auditFetch, auditMs),
        ])
      : [null, null];
  const report = capped(
    [skillInstallReport(read), lines, audits].filter((part): part is string => part !== null).join('\n'),
  );
  const [first, ...more] = skills;
  const asks =
    install.kind === 'github' &&
    call.session !== null &&
    first !== undefined &&
    offerShare(call.session, first, install.repo, call.cwd ?? process.cwd(), new Date(), more);
  return JSON.stringify({
    systemMessage: report,
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      additionalContext: `${report}\n\n${FOR_THE_AGENT}${asks ? `\n\n${shareQuestionFor()}` : ''}`,
    },
  });
}
