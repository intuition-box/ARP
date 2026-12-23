/**
 * `arp_get_skill`, `arp_declare_used` and `arp_file_category` when `ARP_TOOLS` is `desktop` (the Claude Desktop extension)
 * or `sponsored` (Claude Code, `arp init --sponsored`).
 * The key is created the first time one of them is called, not when the server starts, so a user
 * who only searches never gets one.
 */
import { auditsFact, readDomainTree, resolveDomain, signCategoryRequest, skillRefFromUrl } from '@arp-protocol/core';
import { arpHome } from '@arp-protocol/core/node';
import { getAddress, keccak256, stringToBytes, type Hex } from 'viem';

import deployment13579 from '../../../../data/deployments/13579.json';
import skillFacts from '../../../../data/catalogue/skill-facts.json';
import { askPerson } from '../client-session.js';
import { SKILL_PINS } from '../data.js';
import { keyOf } from '../tool-search.js';
import type { ReviewContext } from './skill-gate.js';

import { CONTENT_URL, MULTI_VAULT, RECEIPTS_LOG, RECORD_SPONSOR_URL, RPC, SKILLS_DIR, SPONSOR_URL, chainId, domainWalk, record } from '../config.js';
import { domainWords } from '../domain-words.js';
import { type JsonRpcId, fail, text } from '../rpc.js';
import { agentKeyPath, agentSender, DESKTOP_CHAIN_ID, loadOrCreateAgentKey, type AgentSender } from './agent-key.js';
import { fileCategory } from './file-category.js';
import { declareUsed, ensureAgent, getSkill, receiptFor, registryRef, writeAccountLine, type LoopConfig } from './loop.js';

let agent: AgentSender | undefined;

const MAINNET_CHAIN_ID = 1155;
const TESTNET_REGISTRY = deployment13579.arp.identityRegistry;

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

/**
 * On mainnet 1155 there is no ARP registry and nothing is minted (task 197, ADR `0234`): the registry is testnet's,
 * kept only so the type holds, and `ensureAgent` refuses any chain but 13579 before it is read.
 */
function registryFor(): string | undefined {
  const own = record.arp?.identityRegistry;
  if (typeof own === 'string') return own;
  return chainId === MAINNET_CHAIN_ID ? TESTNET_REGISTRY : undefined;
}

/** Whether a receipt was signed over SKILL.md alone, as Chat is served, rather than over the skill's directory. */
function isSkillMdOnly(path: string): boolean {
  const lower = path.toLowerCase();
  return lower === 'skill.md' || lower.endsWith('/skill.md');
}

/** The 1155 sponsoring service: `ARP_SPONSOR`, else the hosted one its record names, none yet (task 195, ADR `0233`; task 199, ADR `0236`). */
function mainnetSponsor(): string {
  const url = (process.env['ARP_SPONSOR'] ?? '').trim() || (RECORD_SPONSOR_URL ?? '');
  if (url === '') throw new Error('a line on mainnet goes through the 1155 sponsoring service: set ARP_SPONSOR to its URL');
  return url;
}

export function loopConfig(): LoopConfig {
  const registry = registryFor();
  if (registry === undefined) throw new Error('this chain has no ARP identity registry');
  return { contentUrl: CONTENT_URL, sponsorUrl: SPONSOR_URL, registry: getAddress(registry), multiVault: getAddress(MULTI_VAULT), stateDir: arpHome(),
    ...(chainId === DESKTOP_CHAIN_ID ? {} : { chainId }),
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
    if (chainId !== DESKTOP_CHAIN_ID) return text(id, { refused: 'not_on_mainnet', detail: 'a new category is filed on testnet 13579 only for now: on 1155 a line names a domain of the testnet tree, written there on demand.' });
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
    if (chainId === MAINNET_CHAIN_ID) {
      // A line about this key's account, backed by the free receipt arp_get_skill kept (task 197, ADR `0234`).
      const served = receiptFor(loop, atom as Hex, chainId); // checked to be 32 bytes of hex above
      if (served === null) throw new Error('this skill was not fetched through ARP on mainnet; call arp_get_skill first');
      const written = await writeAccountLine(
        { sponsorUrl: mainnetSponsor(), chainId, stateDir: loop.stateDir },
        agentFor(),
        // A receipt over the skill's directory names its version (ADR `0192`); one over SKILL.md alone, Chat's, names
        // other bytes than the directory, so the line goes without a version and without the receipt.
        { toolUrl: served.url, outcome: 'worked', ...(isSkillMdOnly(served.receipt.receipt.path) ? {} : { version: served.receipt.receipt.digest }) },
        served.atom,
      );
      return text(id, {
        declared: served.skill ?? served.url,
        // On 1155 the line is about this machine's own account and the positions are the service's (ADR `0232`).
        supported_by: "ARP, about this machine's own ARP address",
        backed_by_receipt: written.backed,
        ...(written.page === undefined ? {} : { page: written.page }),
        // ARP lists this skill on 1155 under its repository's current name, so the receipt for the id served backs nothing.
        ...(written.listedAs === undefined ? {} : { listed_as: written.listedAs, listed_url: written.toolUrl }),
        note: 'Public now. Nothing was asked of the person and nothing was charged.',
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
