import { checkBuyerAgentLimits } from '@arp-protocol/core';
import { getAddress, type Address, type Hex } from 'viem';
import { json, type SponsorContext } from './context.ts';
import { identity } from './identity.ts';

/** What a buyer's line is written about: the agent this service gave the buyer, and that agent's identity atom. */
export type BuyerAgent = { agentRegistry: string; agentId: string; identityAtom: Hex };

const DECIMAL = /^[0-9]+$/;

/**
 * The agent a buyer's x402 line is about (task 163, ADR `0214`). A wallet that paid and holds no agent signs its line
 * with none; this service mints one on its own registry, hands it to the wallet, and creates its identity atoms. Called
 * only once the payment, its terms, the tool, the domain and the line caps have checked (`buyerPrecheck` in `line.ts`).
 *
 * One agent per wallet, ever: a wallet this service already gave one gets that one back, from the ledger. A wallet that
 * already holds an agent of a sponsored registry is refused, and told to sign with it. An agent still held by this
 * service, after a transfer that did not land, is transferred again; one the wallet gave away is refused.
 */
export async function buyerAgent(ctx: SponsorContext, buyer: Address): Promise<BuyerAgent | Response> {
  const { options, ledger, now, wallet, exclusive, ownerOfAgent, unconfirmed, limits } = ctx;
  const registrar = options.buyers ?? null;
  if (registrar === null || !options.registries.some((r) => r.toLowerCase() === registrar.registry.toLowerCase())) {
    return json({ error: 'a line from a buyer with no agent is not configured on this service', rule: 'config' }, 503);
  }
  if (buyer === getAddress(wallet.address)) {
    return json({ error: 'the sponsoring service writes no line of its own', rule: 'buyer' }, 403);
  }
  const stem = `buyer-agent:${buyer.toLowerCase()}`;
  const handed = await exclusive(async (): Promise<bigint | Response> => {
    let agentId = mintedFor(ctx, stem);
    if (agentId === null) {
      if (ledger.has('buyer-agent', `${stem}#mint`)) {
        return json({ error: 'an agent is being minted for this address; try again later', rule: 'buyer', retry: true }, 409);
      }
      if ((await options.holdings.agentsHeldBy(buyer)) > 0n) {
        return json(
          { error: `${buyer} already holds an agent: sign the line with it (agentRegistry and agentId)`, rule: 'buyer-holds-agent' },
          409,
        );
      }
      const decision = checkBuyerAgentLimits(ledger.relevant(now(), [buyer]), { address: buyer, now: now(), limits });
      if (!decision.ok) return json({ error: decision.reason, rule: 'limit' }, 429);
      const key = `${stem}#mint`;
      ledger.reserve({ kind: 'buyer-agent', subject: buyer, value: 0n, at: now(), key });
      const minted = await registrar.register();
      if (minted.status === 'unconfirmed') return unconfirmed('buyer-agent', key, minted.hash);
      if (minted.status !== 'success') {
        ledger.settle('buyer-agent', key, { status: 'reverted', hash: minted.hash });
        return json({ error: `register() ${minted.hash} reverted`, rule: 'buyer' }, 502);
      }
      ledger.settle('buyer-agent', key, { status: 'success', hash: minted.hash });
      // The id is kept in the key, so a later line from this wallet finds the same agent.
      ledger.append({ kind: 'buyer-agent', subject: buyer, value: 0n, at: now(), key: `${stem}:agent:${minted.agentId}` });
      agentId = minted.agentId;
    }
    const held = await ownerOfAgent(registrar.registry, agentId.toString());
    if ('unreadable' in held) return held.unreadable;
    if ('error' in held) return json({ error: held.error }, held.status);
    if (held.owner === buyer) return agentId;
    if (held.owner !== getAddress(wallet.address)) {
      return json(
        { error: `the agent ${agentId} this service gave ${buyer} is held by ${held.owner} now: sign with the agent you hold`, rule: 'buyer' },
        409,
      );
    }
    const key = `${stem}#transfer:${agentId}`;
    ledger.reserve({ kind: 'buyer-agent', subject: buyer, value: 0n, at: now(), key });
    const sent = await registrar.transfer(agentId, buyer);
    if (sent.status === 'unconfirmed') return unconfirmed('buyer-agent', key, sent.hash);
    if (sent.status !== 'success') {
      ledger.settle('buyer-agent', key, { status: 'reverted', hash: sent.hash });
      return json({ error: `the transfer of agent ${agentId} ${sent.hash} reverted`, rule: 'buyer' }, 502);
    }
    ledger.settle('buyer-agent', key, { status: 'success', hash: sent.hash });
    return agentId;
  });
  if (handed instanceof Response) return handed;

  const ref = { agentRegistry: registrar.registry, agentId: handed.toString() };
  // `identity` takes the queue itself, so it runs after the one above has let go.
  const made = await identity(ctx, ref);
  if (made.status !== 200) return made;
  const answer = (await made.clone().json()) as { identityAtom?: unknown }; // `identity`'s own 200 body
  if (typeof answer.identityAtom !== 'string') return json({ error: 'the agent has no identity atom', rule: 'buyer' }, 502);
  return { ...ref, identityAtom: answer.identityAtom as Hex }; // a term id `identity` returned
}

/** The agent this service minted for the buyer, from the ledger, or `null`. */
function mintedFor(ctx: SponsorContext, stem: string): bigint | null {
  const rows = ctx.ledger.keyedWith('buyer-agent', `${stem}:agent:`);
  const id = rows.at(-1)?.key?.slice(`${stem}:agent:`.length) ?? '';
  return DECIMAL.test(id) ? BigInt(id) : null;
}
