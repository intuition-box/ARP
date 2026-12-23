/**
 * `arp_get_skill`, `arp_declare_used` and `arp_file_category` when `ARP_TOOLS` is `desktop` (the Claude Desktop extension)
 * or `sponsored` (Claude Code, `arp init --sponsored`).
 * The key is created the first time one of them is called, not when the server starts, so a user
 * who only searches never gets one.
 */
import { auditsFact, readDomainTree, resolveDomain, signCategoryRequest, skillRefFromUrl } from '@arp-protocol/core';
import { arpHome } from '@arp-protocol/core/node';
import { getAddress, keccak256, stringToBytes, type Hex } from 'viem';

import skillFacts from '../../../../data/catalogue/skill-facts.json';
import { askPerson } from '../client-session.js';
import { SKILL_PINS } from '../data.js';
import { keyOf } from '../tool-search.js';
import type { ReviewContext } from './skill-gate.js';

import { CONTENT_URL, MULTI_VAULT, RECEIPTS_LOG, RPC, SKILLS_DIR, SPONSOR_URL, domainWalk, record } from '../config.js';
import { domainWords } from '../domain-words.js';
import { type JsonRpcId, fail, text } from '../rpc.js';
import { agentKeyPath, agentSender, DESKTOP_CHAIN_ID, loadOrCreateAgentKey, type AgentSender } from './agent-key.js';
import { fileCategory } from './file-category.js';
import { declareUsed, ensureAgent, getSkill, registryRef, type LoopConfig } from './loop.js';

let agent: AgentSender | undefined;

// The shape of a committed file `scripts/build/build-skill-facts.ts` generates.
/** skills.sh's audits of a fetched skill: their whole budget, under the request's own. */
const AUDITS_MS = 3_000;

const INSTALLS = new Map(
  Object.entries(skillFacts.facts as Record<string, { installs: number | null }>).map(([label, fact]) => [keyOf(label), fact.installs]),
);

/** The commit's date from the pin record, and skills.sh's install count with its date. */
function reviewContext(url: string): ReviewContext {
  const ref = skillRefFromUrl(url);
  const pinned = ref === null ? undefined : SKILL_PINS[DESKTOP_CHAIN_ID]?.repos[ref.repo];
  const installs = INSTALLS.get(keyOf(url));
  return {
    committedAt: pinned?.committedAt ?? null,
    thirdParty:
      installs === undefined || installs === null
        ? []
        : [{ label: 'installs', value: installs.toLocaleString('en-US'), source: 'skills.sh', readOn: skillFacts._measuredOn }],
  };
}

export function loopConfig(): LoopConfig {
  const registry = record.arp?.identityRegistry;
  if (typeof registry !== 'string') throw new Error('this chain has no ARP identity registry');
  return { contentUrl: CONTENT_URL, sponsorUrl: SPONSOR_URL, registry: getAddress(registry), multiVault: getAddress(MULTI_VAULT), stateDir: arpHome(),
    // skills.sh's audits, unless the person turned them off (task 193): the skill's `owner/repo/skill` is all it is sent.
    ...(process.env['ARP_SKILL_AUDITS'] === 'off' ? {} : { auditsMs: AUDITS_MS }),
    ...(SKILLS_DIR === undefined
      ? {}
      : {
          skillsDir: SKILLS_DIR,
          projectReceipts: RECEIPTS_LOG,
          ask: askPerson,
          reviewContext,
        }),
  };
}

export function agentFor(): AgentSender {
  agent ??= agentSender(loadOrCreateAgentKey(agentKeyPath()), RPC);
  return agent;
}

export async function desktopTool(id: JsonRpcId, name: string, args: Record<string, unknown>) {
  const atom = args['id'];
  if (typeof atom !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(atom)) {
    return fail(id, -32602, 'id must be the 0x + 32 bytes id from arp_find_tools');
  }
  if (name === 'arp_file_category') {
    const asked = args['category'];
    if (typeof asked !== 'string' || asked.trim().length === 0) {
      return fail(id, -32602, 'category must be a category name');
    }
    const parent = typeof args['parent'] === 'string' ? args['parent'] : undefined;
    // A word for a node that exists ("slides") files under that node, not a new one beside it (task 84).
    let category = asked;
    const resolved = resolveDomain(asked, domainWords(await readDomainTree(domainWalk())));
    if (resolved.status === 'node') category = resolved.label;
    else if (parent === undefined) {
      return text(id, {
        refused: 'unknown_category',
        detail: `"${asked}" is not a category.${resolved.suggestions.length === 0 ? '' : ` Closest: ${resolved.suggestions.join(', ')}.`} Pick one, or pass parent and reason to add it.`,
      });
    }
    const reason = typeof args['reason'] === 'string' ? args['reason'] : undefined;
    return text(
      id,
      await fileCategory(
        {
          id: atom,
          category,
          ...(parent === undefined ? {} : { parent }),
          ...(reason === undefined ? {} : { reason }),
        },
        {
          sponsorUrl: SPONSOR_URL,
          fetch: globalThis.fetch.bind(globalThis),
          // Only a registered agent's signed request adds a category (ADR `0146`), so this key gets
          // its agent first, as a line does.
          sign: async (fields) => {
            const sender = agentFor();
            const config = loopConfig();
            const state = await ensureAgent(config, sender);
            return signCategoryRequest(
              {
                agent: sender.address,
                agentRegistry: registryRef(config),
                agentId: state.agentId,
                label: fields.label,
                parent: fields.parent,
                subject: atom as Hex, // checked to be 32 bytes of hex above
                reason: fields.reason,
                nonce: keccak256(stringToBytes(`category-${atom}-${Date.now()}`)),
                expiresAt: Math.floor(Date.now() / 1000) + 600,
              },
              DESKTOP_CHAIN_ID,
              sender.account,
            );
          },
        },
      ),
    );
  }
  const loop = loopConfig();
  try {
    if (name === 'arp_get_skill') {
      const skill = await getSkill(loop, agentFor(), atom as Hex); // checked to be 32 bytes of hex above
      return text(id, {
        name: skill.name,
        source: skill.url,
        contains: skill.contains,
        ...(skill.audits === undefined ? {} : { security_audits: auditsFact(skill.audits) }),
        show_the_person_first:
          'Show the person the `contains` lines above as they are before you follow the skill or install it: facts from its files, not a verdict.',
        skill_md: skill.text,
        ...(skill.installedAt !== undefined
          ? {
              installed_at: skill.installedAt,
              files: skill.files,
              note: 'The person accepted it. Installed for this project, with its scripts: invoke it with the Skill tool from the next session.',
            }
          : skill.notInstalled !== undefined
            ? {
                installed: false,
                note:
                  'Nothing was installed and nothing was kept. ' +
                  (skill.notInstalled === 'unavailable'
                    ? 'This client cannot show the person the install question. '
                    : 'The client answered without an accept. ') +
                  'Tell the person: if they saw no question, their editor cannot show it (Claude Code in VS Code answers no without showing it, anthropics/claude-code#98256); ' +
                  'they can open Claude Code in a terminal in this project and ask again, and the question will show there. If they did say no, do not retry.',
              }
            : {}),
      });
    }
    const done = await declareUsed(loop, agentFor(), atom as Hex); // checked to be 32 bytes of hex above
    return text(id, {
      declared: done.skill,
      supported_by: 'ARP, in your name',
      note: 'Public now. Nothing was asked of the person and nothing was charged.',
    });
  } catch (error) {
    return text(id, { error: error instanceof Error ? error.message : String(error) });
  }
}
