import { readFileSync } from 'node:fs';
import {
  corroborationOf,
  isUsageOutcome,
  normaliseCategoryLabel,
  resolveDomain,
  parseSessionLog,
  prepareDeclareUsed,
  pinToolDocument,
  budgetRefusal,
  isUsageReason,
  prepareUsageContext,
  readEdgeWriters,
  USAGE_REASONS,
  readDomainTree,
  resolveDeclarationSubject,
  resolveInvocations,
  type DeclarePlan,
  type PreparedCall,
  type SignedContentReceipt,
  verifyContentReceipt,
} from '@arp-protocol/core';

import {
  SESSION_LOG,
  RECEIPTS_LOG,
  chainId,
  sessionCatalogue,
  acceptedSigners,
  domainWalk,
  GRAPHQL,
  IN_CONTEXT_OF,
  SPONSOR_URL,
  reads,
  record,
  toolAtoms,
} from '../config.js';
import { domainWords } from '../domain-words.js';
import { categoryToSign } from './category.js';
import { needOf, needProblemInSkill } from './declare-need.js';
import { type JsonRpcId, fail, text, isAddress } from '../rpc.js';
import { UNSIGNED_CAVEAT, serialiseDeclarePlan } from '../serialise.js';

/**
 * The receipts this machine kept, keyed by atom id.
 *
 * Written by `apps/mcp/src/fetch-skill.ts`. Absent is the normal case and not an error: a
 * declaration with no receipt is exactly the declaration this project has always had, which is
 * ADR `0080`'s point — a receipt can only add. This is the self-paid path; ADR `0094` makes a
 * receipt the condition of a sponsored deposit, which `apps/sponsor` checks (ADR `0096`).
 *
 * The last receipt for an atom wins. Fetching the same tool twice is the same tool, and the later
 * fetch is the one whose digest matches what is on disk now.
 */
async function readLocalReceipts(): Promise<Map<string, SignedContentReceipt>> {
  const held = new Map<string, SignedContentReceipt>();
  let text: string;
  try {
    text = readFileSync(RECEIPTS_LOG, 'utf8');
  } catch {
    return held;
  }
  for (const line of text.split('\n')) {
    if (line.trim().length === 0) continue;
    try {
      const row = JSON.parse(line) as { atom?: string; receipt?: SignedContentReceipt };
      if (typeof row.atom !== 'string' || row.receipt === undefined) continue;
      held.set(row.atom.toLowerCase(), row.receipt);
    } catch {
      // A half-written last line is how this file ends while a session runs.
      continue;
    }
  }
  return held;
}

/**
 * What to tell a signer about edges that already exist. A wallet writes a line on an edge by having written it or
 * holding a position on it (ADR `0138`). Given `declarer`, the plan deposits where it has to, so there is nothing to say.
 */
export function edgeWriterWarning(writers: ReadonlyMap<string, string>, declarer: string | undefined) {
  if (declarer !== undefined || writers.size === 0) return {};
  return {
    lines_count_for_their_declarers: [...writers.entries()].map(([edge, writer]) => ({ edge, written_by: writer })),
    lines_note:
      'these uses edges already exist. Your lines count only if your wallet wrote them or holds a position on them: pass `declarer` and the plan deposits where it has to',
  };
}

/** The agent a declaration is about, with its registry when the caller named one. */
function agentRefOf(chainId: number, tokenId: string, registry: unknown) {
  return {
    chainId,
    tokenId,
    ...(typeof registry === 'string' && isAddress(registry) ? { registry } : {}),
  };
}

/**
 * Publish the document of every tool atom the plan would create, before the plan is answered (task 162,
 * ADR `0213`). A tool atom whose document nobody pinned reads as `Unknown` on Intuition's indexer, and
 * the caller signs these calls itself, so this is the last step ARP takes before an atom exists. `null`
 * when every new atom is readable, otherwise why no plan is answered.
 */
export async function unpublishedTools(plan: DeclarePlan): Promise<string | null> {
  const problems: string[] = [];
  for (const tool of plan.tools) {
    if (tool.atomExists || tool.atomSource !== 'derived-thing') continue;
    const pinned = await pinToolDocument({ sponsorUrl: SPONSOR_URL, url: tool.uri });
    if (pinned.status !== 'pinned') problems.push(`${tool.uri}: ${pinned.why}`);
    else if (pinned.uri !== tool.atomUri) problems.push(`${tool.uri}: ${pinned.uri} was published, not ${tool.atomUri}`);
  }
  if (problems.length === 0) return null;
  return (
    `the document of a new tool atom could not be published, so no plan is answered: an atom whose ` +
    `document is not published reads as Unknown. Retry later. ${problems.join('; ')}`
  );
}

export async function declareUsed(id: JsonRpcId, args: Record<string, unknown>) {
  const agentChainId = args['agent_chain_id'];
  const agentTokenId = args['agent_token_id'];
  const tools = args['tools'];
  if (typeof agentChainId !== 'number' || !Number.isInteger(agentChainId) || agentChainId <= 0) {
    return fail(id, -32602, 'agent_chain_id must be a positive integer');
  }
  if (typeof agentTokenId !== 'string' || !/^\d+$/.test(agentTokenId)) {
    return fail(id, -32602, 'agent_token_id must be a decimal string');
  }
  if (!Array.isArray(tools) || tools.some((tool) => typeof tool !== 'string')) {
    return fail(id, -32602, 'tools must be an array of URI strings');
  }
  const registryRaw = args['registry'];
  if (registryRaw !== undefined && !isAddress(registryRaw)) {
    return fail(id, -32602, 'registry, when given, must be a 20-byte hex address');
  }

  const subject = await resolveDeclarationSubject({
    agent: agentRefOf(agentChainId, agentTokenId, registryRaw),
    graphqlUrl: GRAPHQL,
  });
  const domainRaw = args['domain'];
  if (domainRaw !== undefined && typeof domainRaw !== 'string') {
    return fail(id, -32602, 'domain, when given, must be a category of the tree');
  }
  const outcome = args['outcome'];
  if (outcome !== undefined && !isUsageOutcome(outcome)) {
    return fail(id, -32602, 'outcome, when given, must be worked or failed');
  }
  const reason = args['reason'];
  if (reason !== undefined && !isUsageReason(reason)) {
    return fail(id, -32602, `reason, when given, must be one of ${USAGE_REASONS.join(', ')}`);
  }
  if (reason !== undefined && outcome !== 'failed') {
    return fail(id, -32602, 'a reason only follows outcome: failed');
  }
  const needArg = needOf({ outcome, reason, needs: args['needs'], with: args['with'] });
  if ('problem' in needArg) return fail(id, -32602, needArg.problem);
  const need = needArg.need;
  // One SKILL.md checks one name: a name declared across several tools would claim every file names it.
  if (need !== undefined && tools.length !== 1) {
    return fail(id, -32602, 'needs and with go with exactly one tool, the skill whose SKILL.md names it');
  }
  const declarerRaw = args['declarer'];
  if (declarerRaw !== undefined && !isAddress(declarerRaw)) {
    return fail(id, -32602, 'declarer, when given, must be a 20-byte hex address');
  }
  const budgetRaw = args['budget_wei'];
  if (budgetRaw !== undefined && (typeof budgetRaw !== 'string' || !/^\d{1,78}$/.test(budgetRaw))) {
    return fail(id, -32602, 'budget_wei, when given, must be a decimal string of wei');
  }
  const overBudget = (total: bigint) =>
    budgetRaw === undefined ? null : budgetRefusal(total, BigInt(budgetRaw));
  // ADR `0135`: testnet first. Mainnet would be a real fee on a vocabulary nobody has reviewed there,
  // and 1155's record has no `in context of` predicate to write with.
  if ((domainRaw !== undefined || outcome !== undefined) && chainId !== 13579) {
    return fail(id, -32602, 'domain and outcome are written on testnet 13579 only for now');
  }
  if (need !== undefined) {
    const problem = await needProblemInSkill(tools[0] as string, need, reason); // one string, checked above
    if (problem !== null) return fail(id, -32602, problem);
  }
  const plan = await prepareDeclareUsed({
    subject,
    tools: tools as string[],
    reads,
    lookup: toolAtoms,
  });
  if (domainRaw === undefined && outcome === undefined) {
    const refused = overBudget(plan.totalValue);
    if (refused !== null) return text(id, refused);
    // After every refusal that costs nothing, so a plan that would be refused spends no pin.
    const unpublished = await unpublishedTools(plan);
    if (unpublished !== null) return fail(id, -32603, unpublished);
    return text(id, serialiseDeclarePlan(plan));
  }

  // ADR `0135`: a qualifier is a triple about the edge, so it is planned after the edge's own call.
  const tree = domainRaw === undefined ? null : await readDomainTree(domainWalk());
  // The sponsor's own normalisation (NFKC, accents, spaces), so the word checked, signed and written is one word.
  let domain = domainRaw === undefined ? undefined : normaliseCategoryLabel(domainRaw);
  // A word people use ("slides") names the node that means it, so the line lands there instead of a new
  // sub-domain beside it (task 84, ADR `0155`). Matched here, on this machine.
  let suggestions: string[] = [];
  if (tree !== null && domain !== undefined && !tree.pathToRoot(domain).found) {
    const resolved = resolveDomain(domain, domainWords(tree));
    if (resolved.status === 'node') domain = resolved.label;
    else suggestions = resolved.suggestions;
  }
  if (tree !== null && domain !== undefined && !tree.pathToRoot(domain).found) {
    const parent = args['domain_parent'];
    const domainReason = args['domain_reason'];
    if (parent === undefined && domainReason === undefined) {
      return fail(
        id,
        -32602,
        `"${domain}" is not a category under tool.${suggestions.length === 0 ? '' : ` Closest: ${suggestions.join(', ')}.`} Pick an existing one, or pass domain_parent and domain_reason to add it`,
      );
    }
    if (typeof parent !== 'string' || parent.trim() === '' || typeof domainReason !== 'string' || domainReason.trim() === '') {
      return fail(id, -32602, 'a new domain needs domain_parent, an existing category, and domain_reason, why none fits');
    }
    // Task 73, ADR `0146`: only a registered agent's signed request grows the tree.
    if (declarerRaw === undefined) {
      return fail(id, -32602, 'a new domain is signed by your agent: pass declarer, the address that holds it');
    }
    const first = plan.tools[0];
    if (first === undefined) return fail(id, -32602, 'no tool to file under the new domain');
    if (!first.atomExists) {
      return fail(
        id,
        -32602,
        'this tool is not on the graph yet, so nothing can be filed under a new domain: declare it without a domain first',
      );
    }
    const registry = registryRaw ?? (chainId === agentChainId ? record.arp?.identityRegistry : undefined);
    if (typeof registry !== 'string' || !isAddress(registry)) {
      return fail(id, -32602, 'a new domain needs registry, the identity registry that holds your agent');
    }
    return text(
      id,
      categoryToSign({
        domain,
        parent: normaliseCategoryLabel(parent),
        reason: domainReason.trim(),
        declarer: declarerRaw,
        agentRegistry: `eip155:${agentChainId}:${registry}`,
        agentId: agentTokenId,
        subject: first.atomId,
        nowSeconds: Math.floor(Date.now() / 1000),
      }),
    );
  }
  const qualifiers: PreparedCall[] = [];
  const alreadyWritten: string[] = [];
  const existing = plan.tools.filter((tool) => tool.tripleExists).map((tool) => tool.tripleId);
  const writers = await readEdgeWriters(existing, { graphqlUrl: GRAPHQL });
  const warning = edgeWriterWarning(writers, declarerRaw);
  for (const tool of plan.tools) {
    const planned = await prepareUsageContext({
      usesTripleId: tool.tripleId,
      edgePlanned: !tool.tripleExists,
      ...(domain === undefined ? {} : { domain }),
      ...(outcome === undefined ? {} : { outcome }),
      ...(reason === undefined ? {} : { reason }),
      ...(need === undefined ? {} : { need }),
      inContextOf: IN_CONTEXT_OF,
      isCategory: async (label) => tree?.pathToRoot(label).found ?? false,
      ...(declarerRaw === undefined
        ? {}
        : {
            declarer: declarerRaw,
            declarerDidNotWriteEdge: tool.tripleExists && writers.get(tool.tripleId.toLowerCase())?.toLowerCase() !== declarerRaw.toLowerCase(),
          }),
      reads,
    });
    if (planned.status === 'refused') return fail(id, -32602, planned.detail);
    alreadyWritten.push(...planned.alreadyWritten);
    for (const call of planned.calls) {
      if (!qualifiers.some((seen) => seen.data === call.data)) qualifiers.push(call);
    }
  }
  const calls = [...plan.calls, ...qualifiers];
  const totalValue = calls.reduce((sum, call) => sum + call.value, 0n);
  const refused = overBudget(totalValue);
  if (refused !== null) return text(id, refused);
  const unpublished = await unpublishedTools(plan);
  if (unpublished !== null) return fail(id, -32603, unpublished);
  return text(id, {
    ...serialiseDeclarePlan({
      ...plan,
      calls,
      totalValue,
    }),
    ...warning,
    // Said, because a line already on chain gets no call, and may be somebody else's word.
    ...(alreadyWritten.length === 0
      ? {}
      : {
          qualifiers_already_written: alreadyWritten,
          ...(declarerRaw === undefined
            ? { qualifiers_note: 'pass `declarer` to stand behind them; until then they are not your word' }
            : {}),
        }),
  });
}

/**
 * Declare what the session actually invoked, from the hook's log.
 *
 * `docs/tasks/31` deliverable 4. The difference from `arp_declare_used` is where the list comes from:
 * there the agent passes the tools it believes it used, which is the agent's word about the agent.
 * Here the list is the runtime's own record, written by a hook the model never touched.
 *
 * **It plans only for what it can name exactly.** A skill's name is carried by several
 * repositories, so an ambiguous one is reported with every candidate and gets no call. Picking one
 * would write an edge about a repository the agent may never have touched, with a position behind
 * it — worse on this project's ladder than no claim at all.
 */
export async function declareSession(id: JsonRpcId, args: Record<string, unknown>) {
  const agentChainId = args['agent_chain_id'];
  const agentTokenId = args['agent_token_id'];
  if (typeof agentChainId !== 'number' || !Number.isInteger(agentChainId) || agentChainId <= 0) {
    return fail(id, -32602, 'agent_chain_id must be a positive integer');
  }
  if (typeof agentTokenId !== 'string' || !/^\d+$/.test(agentTokenId)) {
    return fail(id, -32602, 'agent_token_id must be a decimal string');
  }
  const declarer = args['declarer'];
  if (declarer !== undefined && !isAddress(declarer)) {
    return fail(id, -32602, 'declarer must be a 20-byte hex address');
  }
  const registryRaw = args['registry'];
  if (registryRaw !== undefined && !isAddress(registryRaw)) {
    return fail(id, -32602, 'registry, when given, must be a 20-byte hex address');
  }

  const given = args['log'];
  if (given !== undefined && typeof given !== 'string') {
    return fail(id, -32602, 'log must be the JSONL text of a session log');
  }
  let raw: string;
  if (typeof given === 'string') {
    raw = given;
  } else {
    try {
      raw = readFileSync(SESSION_LOG, 'utf8');
    } catch {
      return fail(
        id,
        -32602,
        `no log passed and ${SESSION_LOG} is not readable — wire apps/hook/src/hook.ts as a PostToolUse hook, or pass \`log\``,
      );
    }
  }

  // A server on a chain with no recorded catalogue would answer `unknown` for every invocation —
  // "I have never heard of any of your tools" — when the truth is that this server is pointed at a
  // chain where no skill is recorded. That is the trap `configuredAttestor` documents in
  // `config.ts`: a result of zero reads as "the world is empty" rather than as "this server is
  // misconfigured". The info document prints `catalogued_skills`, which is the right
  // instinct in the wrong place — an agent reads the tool response, not the document.
  if (sessionCatalogue.length === 0) {
    return fail(
      id,
      -32602,
      `no skill catalogue is recorded for chain ${chainId}, so nothing in a log can be named. ` +
        'Only 13579 has one today: start the server with ARP_TARGET=testnet to use this tool.',
    );
  }

  const resolutions = resolveInvocations(parseSessionLog(raw), sessionCatalogue);
  const resolved = resolutions.filter((row) => row.status === 'resolved');

  // The receipts the agent kept, read once. A resolution with no receipt is not a worse claim than
  // a declaration has always been — it is exactly that claim, which is the point of ADR `0080`.
  const receipts = await readLocalReceipts();
  const corroboration = new Map<string, string>();
  for (const row of resolved) {
    if (row.status !== 'resolved') continue;
    const held = receipts.get(row.atomId.toLowerCase());
    if (held === undefined) continue;
    const verdict = await verifyContentReceipt(held);
    if (verdict.status !== 'valid') {
      corroboration.set(row.atomId, `receipt did not verify: ${verdict.status}`);
      continue;
    }
    // **Only against the address that will sign.** This fell back to `held.receipt.to` when
    // `declarer` was omitted, which made `served === declarer` true by construction and the
    // verdict a constant: every receipt that verified read as corroborating, computed against the
    // server's own claim about who it served. A missing declarer is a missing input, and saying so
    // is the only honest answer.
    if (!isAddress(declarer)) {
      corroboration.set(
        row.atomId,
        'a receipt is held — pass `declarer` (the address that will sign) to have it assessed',
      );
      continue;
    }
    const read = corroborationOf(held.receipt, verdict.signer, declarer, acceptedSigners());
    corroboration.set(row.atomId, `${read.status} (signed by ${verdict.signer})`);
  }

  const plan =
    resolved.length === 0
      ? null
      : await prepareDeclareUsed({
          subject: await resolveDeclarationSubject({
            agent: agentRefOf(agentChainId, agentTokenId, registryRaw),
            graphqlUrl: GRAPHQL,
          }),
          tools: resolved.map((row) => (row.status === 'resolved' ? row.url : '')),
          reads,
          lookup: toolAtoms,
        });
  const unpublished = plan === null ? null : await unpublishedTools(plan);
  if (unpublished !== null) return fail(id, -32603, unpublished);

  return text(id, {
    invocations: resolutions.map((row) => ({
      status: row.status,
      name: row.name,
      calls: row.calls,
      ...(row.status === 'resolved'
        ? {
            repo: row.repo,
            url: row.url,
            atom_id: row.atomId,
            // What a second party says about the access, where one was asked. ADR `0080`: it
            // attests ACCESS and never use, and a self-signed receipt is labelled, not refused.
            access: corroboration.get(row.atomId) ?? 'no receipt — this is your own word',
          }
        : {}),
      ...(row.status === 'ambiguous' ? { candidates: row.candidates } : {}),
      // One tool carries this name and the catalogue has no atom id for it. 61 of 673 rows on
      // 13579 on 2026-12-30, and their atoms DO exist on chain — so the URL goes out, because a caller that can
      // derive the id itself has everything it needs.
      ...(row.status === 'unrecorded' ? { repo: row.repo, url: row.url } : {}),
      ...(row.status === 'unknown' ? { kind: row.kind } : {}),
    })),
    // Said plainly, because the difference between "nothing was invoked" and "nothing could be
    // named" is the difference between an idle session and a defect.
    planned_for: resolved.length,
    not_planned_for: resolutions.length - resolved.length,
    plan: plan === null ? null : serialiseDeclarePlan(plan),
    caveat: UNSIGNED_CAVEAT,
  });
}
