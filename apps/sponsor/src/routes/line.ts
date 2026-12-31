import {
  checkLineLimits,
  checkReceiptEvidence,
  planVersionedUse,
  receiptEvidenceLabel,
  checkPayee,
  checkX402Payment,
  exactEndpointNamesTool,
  lineTermsOf,
  isRedactedEndpointUrl,
  isToolUrl,
  normaliseToolUrl,
  needKindOfReason,
  publishableNeed,
  skillRefFromUrl,
  parsePaymentAtomLabel,
  paymentLevelLabel,
  encodeCreateTriple,
  planDepositApproval,
  planSponsoredDeposit,
  planDomainPath,
  prepareUsageContext,
  verifyLineRequest,
  type PayeeCheck,
  assembleX402Feed,
  x402EndpointCanonical,
  x402EndpointRead,
  type X402Feed,
  isBuyerLineRequest,
  buyerSubjectLabel,
  encodeCreateAtom,
  isRefusedLineRequest,
  refusedPlacement,
  refusedTermsOf,
  x402RecordOfRefusedLine,
  x402RecordOfSponsoredLine,
  type X402Transfer,
  type SignedContentReceipt,
  type SignedLineRequest,
  type X402Terms,
  type DomainPathPlan,
} from '@arp-protocol/core';
import { getAddress, isAddress, stringToHex, type Address, type Hex } from 'viem';
import { SPONSOR_CHAIN_ID } from '../key-file.ts';
import { chainUnreadable, json, REGISTRY, type Body, type SponsorContext } from './context.ts';

/** Where the feed is served, the same path as on the public site, which forwards it here (ADR `0206`). */
export const X402_FEED_PATH = '/feeds/x402-outcomes.json';

/** Where one endpoint's part of it is served (task 173). */
export const X402_ENDPOINT_PATH = '/x402/endpoint';
export const X402_PAYEE_PATH = '/x402/payee';
export const X402_LISTED_PATH = '/x402/listed';

/**
 * One line, form B, paid by the service (ADR `0144`): the `uses` edge if missing, the domain, the
 * outcome and the reason, and then a deposit in the agent's name on each level, so the agent's wallet
 * stands behind them (`pulse-usage.ts`). The service creates terms and is never counted as saying them.
 *
 * **No proof of use** is asked, unlike `/deposit`: a line is the agent's word. Under a per-agent and a total
 * daily cap and the shared budget.
 *
 * **On mainnet 1155** (task 194, ADR `0232`) a line names no agent: it is about the signer's own account,
 * `caip10:eip155:1155:<address>`, created if missing, and its positions are this service's, as a buyer's (ADR `0215`).
 * Unpaid, its signed request is kept under the line's outcome level and served at `GET /line-request?line=`, since the
 * signature is what stands behind it. Since task 200 (ADR `0237`) a buyer's paid x402 line is taken there too, checked
 * as on testnet, about the payer's account on the network it paid on and kept by its payment. An agent's line answers
 * 403 `chain`; a refused payment is refused there too: without an agent its request does not verify, with one it
 * answers 403 `chain`.
 *
 * **An x402 line** (task 89, ADR `0159`) names its payment, and adds `(outcome, paid with, payment)`.
 * The service reads that transaction on its own network, read-only, before it spends anything: one
 * transfer of an accepted asset from the agent's holder or its `agentWallet`. That is also what lets a
 * line be about an endpoint, which ADR `0144` refused: lifting an endpoint now costs a real payment.
 *
 * **The exact URL paid** (task 93, ADR `0162`) rides in the payment level's atom, after the payment and
 * one space, so naming it costs nothing more. It must normalise to the tool atom's URL, read from the
 * index, or a writer could name any URL beside somebody else's endpoint.
 *
 * **With its values removed** (task 119, ADR `0186`): the payer reduces the URL before it signs
 * (`redactEndpointUrl`), and this refuses with 422 `rule: 'endpoint-private'` a URL that still carries a
 * query value, a fragment, credentials or a path segment that looks personal, and a tool atom whose URL
 * does. It refuses rather than reduces: the agent signed the URL, and a value it signed is not written.
 *
 * **To the endpoint, for its price** (task 122, ADR `0189`): the request signs the terms the payer paid
 * against. The transfer must match them (`checkX402Payment`), and they must match ARP's probe's reading of
 * the endpoint's `402` from before the payment, or a live read of it now (`checkPayee`); a reading that
 * disagrees refuses with 422 `rule: 'payee'`. Neither readable writes the line all the same, and keeps
 * `unchecked` beside its request, which the feed counts apart. The live read connects to the URL the agent
 * signed, through the same pinned client as `/list-tool`, and only after its payment has checked on chain.
 *
 * **What was missing, or added** (task 97, ADR `0166`): `(reason, needs, ffmpeg)` on a missing-program or
 * missing-key failure, `(outcome, with, ffmpeg)` on a worked line. Written only when the skill's own SKILL.md,
 * read from GitHub at `HEAD`, names it whole (`publishableNeed`): a word its author published, never one from
 * the agent's machine. A name the file does not hold refuses the whole request, since the agent signed it, and
 * nothing is spent.
 *
 * **A refused payment** (task 158, ADR `0210`): a request with the reason `payment-refused` names the endpoint it was
 * refused at and no payment, which is the one line about an endpoint written without one: nothing settled, so it is the
 * agent's word only, and the x402 feed lists it apart. The endpoint must name the tool, as for a paid line; the terms, when
 * signed, are checked against the probe's reading from before they were received, or a live read through the same
 * pinned client, after the signature, the agent, the tool and the nonce have checked; a reading that disagrees refuses
 * with 422 `rule: 'payee'`. The line is form B with no payment level: its reason level, `(outcome, because,
 * payment-refused)`, is how the feed finds it, so the request is kept, and the record appended, only when this service
 * creates that level. One per agent, endpoint and domain: a second refusal by the same agent adds nothing on chain.
 *
 * **Which version, and what backs it** (task 127, ADR `0192`). A request that signs a skill's directory digest is
 * written about `V = (skill, version, sha256:<digest>)`: `T1 = (agent, uses, V)`, with `V` created if missing. The
 * digest is written only when it is a published one: the skill's directory at its repository's `HEAD`, read from
 * GitHub, or the digest of a content receipt from a node this service accepts. Otherwise 422 `rule: 'version'`,
 * and a writer drops the version and signs again (a local edit writes no version, ADR `0185`). A request that names
 * a receipt's hash brings the receipt beside it (`body.receipt`); it must be ARP's node's, for this agent, this tool
 * and this digest (`checkReceiptEvidence`), or 422 `rule: 'evidence'`. It adds `(outcome, has evidence,
 * content-receipt:<hash>)`, and the receipt is kept and served at `GET /receipt?hash=`.
 */
export async function line(ctx: SponsorContext, body: Body): Promise<Response> {
  const { options, chainId, wallet, reads, limits, ledger, now, multiVault } = ctx;
  const { exclusive, sendToMultiVault, ownerOfAgent, refuseOwnAgent, unconfirmed, assertMultiVault, owners } = ctx;
  const lines = options.lines ?? null;
  if (lines === null || options.categories === undefined || options.categories === null) {
    return json({ error: 'writing a line is not configured on this service', rule: 'config' }, 503);
  }
  // ADR `0232`: on mainnet a line is the signer's own account's, with no payment; ARP holds no registry there.
  const onMainnet = chainId !== SPONSOR_CHAIN_ID;
  const verdict = await verifyLineRequest(body.request, Math.floor(now() / 1000), { unpaidAccount: onMainnet });
  if (verdict.status !== 'valid') {
    return json({ error: `request is ${verdict.status}`, rule: 'signature', verdict }, 401);
  }
  const signed = body.request as SignedLineRequest; // Checked by `verifyLineRequest`.
  if (signed.chainId !== chainId) {
    return json({ error: `request is for chain ${signed.chainId}`, rule: 'signature' }, 400);
  }
  const { request } = signed;
  const agent = verdict.address;
  // Task 163, ADR `0214`, `0215`: a buyer names no agent. Its line is about its own account, once its payment checked.
  const isBuyer = isBuyerLineRequest(request);
  // ADR `0237`: and since task 200 a buyer's x402 line, about the payer's account on the network it paid on, checked
  // like testnet's (ADR `0214`, `0215`). An agent's line, and so a refused payment, which names one, wait for a registry.
  if (onMainnet && !isBuyer) {
    return json(
      {
        error: `on mainnet ${chainId} a line names no agent: it is about the signer's own account, or an x402 buyer's. Agent lines come later`,
        rule: 'chain',
      },
      403,
    );
  }

  let subject: Hex | null = null;
  if (!isBuyer) {
    const registered = await ownerOfAgent(request.agentRegistry, request.agentId);
    if ('unreadable' in registered) return registered.unreadable;
    if ('error' in registered) return json({ error: registered.error }, registered.status);
    if (registered.owner !== agent) {
      return json({ error: `agent ${request.agentId} is held by ${registered.owner}, not ${agent}` }, 403);
    }
    const own = refuseOwnAgent(registered.owner, request.agentId);
    if (own !== null) return own;

    const subjectRead = await options.identities.identityAtom({
      agentRegistry: request.agentRegistry,
      agentId: request.agentId,
    });
    if (subjectRead.status === 'none') {
      return json({ error: `agent ${request.agentId} has no identity atom on the graph` }, 403);
    }
    if (subjectRead.status === 'ambiguous') {
      return json({ error: `agent ${request.agentId}: ${subjectRead.reason}` }, 409);
    }
    subject = subjectRead.atom;
  } else if (options.buyers === false) {
    return json({ error: 'a line from a buyer with no agent is not configured on this service', rule: 'config' }, 503);
  }
  const categories = options.categories;

  const payment = request.payment === '' ? null : parsePaymentAtomLabel(request.payment);
  const refusal = isRefusedLineRequest(request);
  if ((payment !== null || refusal) && !isRedactedEndpointUrl(request.endpoint)) {
    return json(
      { error: `${request.endpoint} still carries a value; sign it with its values removed (redactEndpointUrl)`, rule: 'endpoint-private' },
      422,
    );
  }
  let payee: PayeeCheck = { status: 'unchecked', checkedAt: null };
  // What the x402 feed's record is made of, once the payment has checked (task 154, ADR `0206`).
  let paid: { transfer: X402Transfer; paidAt: number; toolUrl: string } | null = null;
  if (payment !== null) {
    const payments = lines.payments ?? null;
    if (payments === null) {
      return json({ error: 'a line with a payment is not configured on this service', rule: 'config' }, 503);
    }
    // Checked again under the lock below. Here so that a replay costs no read of somebody else's endpoint.
    if (ledger.has('line', `line-payment:${request.payment}`)) {
      return json({ error: 'this payment already backs a line', rule: 'payment' }, 409);
    }
    const terms = lineTermsOf(request) as X402Terms; // a payment's terms, checked by `verifyLineRequest`
    let paidAt = 0;
    if (!payments.policy.has(payment.network)) {
      return json(
        { error: `network ${payment.network} is not one this service reads: ${[...payments.policy.keys()].join(', ')}`, rule: 'network' },
        422,
      );
    }
    const payers: Address[] = [agent];
    // A buyer is its own payer: it names no agent, so no agentWallet (ADR `0214`, `0215`).
    if (!isBuyer) {
      try {
        const wallet = await owners.agentWalletOf(getAddress(REGISTRY.exec(request.agentRegistry)?.[2] ?? ''), BigInt(request.agentId));
        if (wallet !== null) payers.push(getAddress(wallet));
      } catch (error) {
        return chainUnreadable(String(error instanceof Error ? error.message : error));
      }
    }
    const checked = await checkX402Payment({
      ref: payment,
      payers,
      policy: payments.policy,
      reads: payments.readsFor(payment.network),
      terms,
    });
    if (checked.status === 'unreadable') return chainUnreadable(checked.reason);
    if (checked.status === 'refused') return json({ error: `the payment does not check: ${checked.reason}`, rule: 'payment' }, 422);
    paidAt = checked.paidAt;

    if (lines.toolUrl === undefined) {
      return json({ error: 'a line with a payment is not configured on this service', rule: 'config' }, 503);
    }
    let toolUrl: string | null;
    try {
      toolUrl = await lines.toolUrl(request.tool);
    } catch (error) {
      return chainUnreadable(String(error instanceof Error ? error.message : error));
    }
    if (toolUrl === null) return json({ error: 'the index has no document for this tool yet', rule: 'tool', retry: true }, 422);
    if (isToolUrl(toolUrl) && !isRedactedEndpointUrl(normaliseToolUrl(toolUrl))) {
      return json(
        { error: `the tool's atom ${toolUrl} carries a value; list the endpoint with its values removed`, rule: 'endpoint-private' },
        422,
      );
    }
    if (!exactEndpointNamesTool(request.endpoint, toolUrl)) {
      return json({ error: `${request.endpoint} is not a spelling of the tool's URL ${toolUrl}`, rule: 'endpoint' }, 422);
    }

    // ADR `0189`: the terms must be the endpoint's, by a reading the payer does not control.
    const readings = lines.x402Terms ?? null;
    const endpoint = request.endpoint;
    const canonical = normaliseToolUrl(toolUrl);
    payee = await checkPayee({
      terms,
      paidAt,
      probe: readings === null ? null : await readings.probe(canonical, paidAt),
      live: async () => (readings === null ? null : readings.live(endpoint)),
    });
    if (payee.status === 'refused') {
      return json({ error: `the terms are not the endpoint's: ${payee.reason}`, rule: 'payee' }, 422);
    }
    paid = { transfer: checked.transfer, paidAt, toolUrl };
  }

  // ADR `0215`: the payment checked, so the line is about the payer's account on the network it paid on. Nothing is
  // minted: the payer's signature is what stands behind the line, and its atom is created with the line, if missing.
  // ADR `0232`: on mainnet, with no payment, the account is the signer's on the chain the request was signed for.
  let account: { label: string; atomId: Hex } | null = null;
  if (isBuyer) {
    if (agent === getAddress(wallet.address)) {
      return json({ error: 'the sponsoring service writes no line of its own', rule: 'buyer' }, 403);
    }
    const label = buyerSubjectLabel(payment?.network ?? `eip155:${chainId}`, agent);
    try {
      account = { label, atomId: await reads.atomId(stringToHex(label)) };
    } catch (error) {
      return chainUnreadable(String(error instanceof Error ? error.message : error));
    }
    subject = account.atomId;
  }
  if (subject === null) throw new Error("a line has a subject: the agent it names, or a buyer's account");
  const lineSubject: Hex = subject;
  // Who holds the line's positions: the agent's holder, or, for a buyer, this service, as its signature stands behind it.
  const holder: Address = isBuyer ? getAddress(wallet.address) : agent;

  // ADR `0210`: a refused payment's endpoint names the tool, and its terms, when signed, are the endpoint's.
  let refusedToolUrl: string | null = null;
  if (refusal) {
    // A replay must not cost a read of somebody else's endpoint: the nonce is checked again below, under the lock.
    if (ledger.has('line', `line:${request.nonce.toLowerCase()}`)) {
      return json({ error: 'this request was already used', rule: 'nonce' }, 409);
    }
    const checked = await checkRefusal(lines, request);
    if (checked instanceof Response) return checked;
    refusedToolUrl = checked.toolUrl;
    payee = checked.payee;
  }

  // ADR `0192`: the version a line names is a published digest, and its evidence a receipt over that digest.
  let evidence: { hash: string; receipt: SignedContentReceipt } | null = null;
  if (request.version !== '') {
    if (ledger.has('line', `line:${request.nonce.toLowerCase()}`)) {
      return json({ error: 'this request was already used', rule: 'nonce' }, 409);
    }
    const checked = await checkVersion(ctx, lines, request.tool, request.version, request.evidence, body.receipt, agent);
    if (checked instanceof Response) return checked;
    evidence = checked;
  }

  if (request.need !== '') {
    // A replayed request must not spend GitHub's hourly allowance: the nonce is checked again below, under the lock.
    if (ledger.has('line', `line:${request.nonce.toLowerCase()}`)) {
      return json({ error: 'this request was already used', rule: 'nonce' }, 409);
    }
    const refused = await checkNeed(lines, request.tool, request.need, request.outcome === 'worked' ? null : needKindOfReason(request.reason));
    if (refused !== null) return refused;
  }

  return exclusive(async () => {
    // One payment backs one sponsored line, whoever asks again and under any nonce (ADR `0159`): its
    // label is the key. A replay of the same request names the same payment, so the nonce is covered.
    const key = payment === null ? `line:${request.nonce.toLowerCase()}` : `line-payment:${request.payment}`;
    if (ledger.has('line', key)) {
      return json(
        { error: payment === null ? 'this request was already used' : 'this payment already backs a line', rule: payment === null ? 'nonce' : 'payment' },
        409,
      );
    }

    let usesId: Hex;
    let subjectCalls: { kind: 'create-atom'; chainId: number; to: Address; value: bigint; data: Hex; why: string }[] = [];
    let versioned: Awaited<ReturnType<typeof planVersionedUse>> | null = null;
    let object: Hex = request.tool;
    let plan;
    let domainPath: DomainPathPlan | null = null;
    let edgeExists: boolean;
    let cost: bigint;
    try {
      if (!(await reads.termExists(request.tool))) {
        return json({ error: 'the tool has no atom: list it first (POST /list-tool)', rule: 'tool' }, 422);
      }
      const about = await lines.subject(request.tool);
      if (about === 'other' && payment === null && !refusal) {
        return json(
          { error: 'a sponsored line is about a skill or repository on GitHub, or an x402 endpoint with its payment', rule: 'tool' },
          422,
        );
      }
      if (about === 'unseen') {
        return json({ error: 'the index has no document for this tool yet', rule: 'tool', retry: true }, 422);
      }
      // With a version, the use is of `V = (skill, version, sha256:<digest>)`, not of the skill (ADR `0192`).
      versioned = request.version === '' ? null : await planVersionedUse({ tool: request.tool, digest: request.version, reads });
      object = versioned?.versionTripleId ?? request.tool;
      usesId = await reads.tripleId(lineSubject, options.usesPredicate, object);
      edgeExists = await reads.termExists(usesId);
      const [tripleCost, minDeposit] = await Promise.all([reads.tripleCost(), reads.minDeposit()]);
      cost = tripleCost + minDeposit;
      if (account !== null && !(await reads.termExists(account.atomId))) {
        const value = (await reads.atomCost()) + minDeposit;
        const data = encodeCreateAtom(stringToHex(account.label), value);
        subjectCalls = [{ kind: 'create-atom', chainId, to: multiVault, value, data, why: `the buyer's account ${account.label}` }];
      }
      // Task 204, ADR `0240`: on mainnet a domain ARP's testnet tree places is written on demand, its path after the line.
      if (request.domain !== '' && lines.domainTrees != null) {
        const [reference, local] = await Promise.all([lines.domainTrees.reference(), lines.domainTrees.local()]);
        // Normalised as the line's plan normalises it, so `Video ` is the node `video` there and here.
        domainPath = await planDomainPath({ domain: request.domain.trim().toLowerCase(), reference, local, reads });
        if (domainPath.status === 'refused') return json({ error: domainPath.detail, rule: domainPath.rule }, 422);
      }
      const placed = domainPath?.status === 'planned' ? request.domain.trim().toLowerCase() : null;
      plan = await prepareUsageContext({
        usesTripleId: usesId,
        edgePlanned: !edgeExists,
        ...(request.domain === '' ? {} : { domain: request.domain }),
        outcome: request.outcome,
        ...(request.reason === '' ? {} : { reason: request.reason }),
        ...(payment === null ? {} : { payment: paymentLevelLabel(payment, request.endpoint) }),
        ...(request.need === '' ? {} : { need: request.need }),
        ...(evidence === null ? {} : { evidence: receiptEvidenceLabel(evidence.hash) }),
        inContextOf: lines.inContextOf,
        isCategory: async (label) => label === placed || (await categories.isCategory(label)),
        reads,
      });
    } catch (error) {
      return chainUnreadable(String(error instanceof Error ? error.message : error));
    }
    if (plan.status === 'refused') return json({ error: plan.detail, rule: plan.rule }, 422);

    const levels = [
      usesId,
      plan.contextTripleId,
      plan.outcomeTripleId,
      plan.reasonTripleId,
      plan.paymentTripleId,
      plan.needTripleId,
      plan.evidenceTripleId,
    ].filter(
      (term): term is Hex => term !== null,
    );
    const curve = await reads.defaultCurveId();
    const missing: Hex[] = [];
    for (const term of levels) {
      // A term this service is about to create gives it shares already: when it holds the line, it pays no second time.
      if (isBuyer && !(await reads.termExists(term))) continue;
      if ((await reads.sharesOf(holder, term, curve)) === 0n) missing.push(term);
    }
    // A path edge that exists with no position of this service's is not in the index (ADR `0124`): back it.
    const pathBacking: Hex[] = [];
    for (const term of domainPath?.status === 'planned' ? domainPath.existing : []) {
      if ((await reads.sharesOf(wallet.address, term, curve)) === 0n) pathBacking.push(term);
    }
    const pathCalls = domainPath?.status === 'planned' ? domainPath.calls : [];
    const versionCalls = versioned?.calls ?? [];
    if (
      edgeExists && subjectCalls.length === 0 && versionCalls.length === 0 && plan.calls.length === 0 && missing.length === 0 &&
      pathCalls.length === 0 && pathBacking.length === 0
    ) {
      return json({ termId: usesId, levels, created: false, transactions: [], ...versionAnswer(versioned) });
    }

    const value =
      subjectCalls.reduce((sum, call) => sum + call.value, 0n) +
      (versioned?.totalValue ?? 0n) +
      (edgeExists ? 0n : cost) + plan.totalValue + BigInt(missing.length) * limits.depositAmount +
      pathCalls.reduce((sum, call) => sum + call.value, 0n) + BigInt(pathBacking.length) * limits.depositAmount;
    const fits = checkLineLimits(ledger.relevant(now()), { agent, value, now: now(), limits });
    if (!fits.ok) return json({ error: fits.reason, rule: 'limit' }, 429);

    // Whether the agent approved this service, learnt on a term that exists, before anything is spent. A buyer's
    // positions are this service's own, which need no approval (ADR `0214`, `0215`).
    const probe = await planSponsoredDeposit({
      receiver: holder,
      termId: request.tool,
      amount: limits.depositAmount,
      reads,
    });
    const simulated = isBuyer ? { ok: true as const } : await wallet.simulate(probe.call);
    if (!simulated.ok) {
      return json(
        {
          error: `a deposit in the agent's name does not simulate: ${simulated.reason}`,
          approve: planDepositApproval({ multiVault, chainId, sponsor: wallet.address }),
        },
        409,
      );
    }

    const calls = [
      ...subjectCalls,
      ...versionCalls,
      ...(edgeExists
        ? []
        : [
            {
              kind: 'create-triple' as const,
              chainId,
              to: multiVault,
              value: cost,
              data: encodeCreateTriple(lineSubject, options.usesPredicate, object, cost),
              why: `the \`uses\` triple ${usesId}, created for a sponsored line`,
            },
          ]),
      ...plan.calls,
      // After the line's own calls, which create the domain's atom; the feed's call indices above stay the line's.
      ...pathCalls,
    ];
    for (const call of calls) assertMultiVault(call);

    // Kept before the first send, as the spend is reserved: a line that lands always has its request (ADR `0188`).
    if (payment !== null) lines.requests?.keep(signed, now(), payee);
    // ADR `0210`: a refused attempt's request, under the reason level this plan creates; none when the level is there.
    const refusedLevel = refusal && plan.reasonCallIndex !== null ? plan.reasonTripleId : null;
    if (refusedLevel !== null) lines.requests?.keepRefused(refusedLevel, signed, now(), payee);
    if (evidence !== null) lines.receipts?.keep(evidence.hash, evidence.receipt, now());
    // ADR `0232`: an account's line on mainnet; its positions are this service's, so its request is the proof.
    // A paid one is kept by its payment, above, as on testnet (ADR `0237`).
    if (onMainnet && payment === null) lines.requests?.keepAccount(plan.outcomeTripleId ?? usesId, signed, now());
    ledger.reserve({ kind: 'line', subject: agent, value, at: now(), key, termId: usesId });
    const transactions: Hex[] = [];
    // A revert frees the reservation only when nothing landed. Terms already paid for stay counted, and
    // the nonce stays spent, or a replay could lose more without any cap seeing it (ADR `0144`).
    const fail = (hash: Hex) => {
      const last = transactions.at(-1);
      ledger.settle('line', key, last === undefined ? { status: 'reverted', hash } : { status: 'success', hash: last });
      return json({ error: `transaction ${hash} reverted`, transactions }, 502);
    };
    for (const call of calls) {
      const sent = await sendToMultiVault(call);
      if (sent.status === 'unconfirmed') return unconfirmed('line', key, sent.hash, { transactions });
      if (sent.status !== 'success') return fail(sent.hash);
      transactions.push(sent.hash);
    }
    for (const term of missing) {
      const deposit = await planSponsoredDeposit({
        receiver: holder,
        termId: term,
        amount: limits.depositAmount,
        reads,
      });
      const sent = await sendToMultiVault(deposit.call);
      if (sent.status === 'unconfirmed') return unconfirmed('line', key, sent.hash, { transactions });
      if (sent.status !== 'success') return fail(sent.hash);
      transactions.push(sent.hash);
    }
    for (const term of pathBacking) {
      const deposit = await planSponsoredDeposit({ receiver: wallet.address, termId: term, amount: limits.depositAmount, reads });
      const sent = await sendToMultiVault(deposit.call);
      if (sent.status === 'unconfirmed') return unconfirmed('line', key, sent.hash, { transactions });
      if (sent.status !== 'success') return fail(sent.hash);
      transactions.push(sent.hash);
    }
    if (pathCalls.length > 0 || pathBacking.length > 0) lines.domainTrees?.invalidate();
    ledger.settle('line', key, { status: 'success', hash: transactions.at(-1) as Hex }); // at least one, checked above
    // ADR `0206`: a line this service paid for and verified goes into the feed it serves, when it created the payment
    // level itself. A level somebody created first is not this service's, and a rebuild from the chain leaves it out too.
    if (paid !== null && plan.paymentTripleId !== null && plan.paymentCallIndex !== null) {
      const sent = transactions[subjectCalls.length + versionCalls.length + (edgeExists ? 0 : 1) + plan.paymentCallIndex];
      if (sent !== undefined) await appendToFeed(ctx, signed, paid, agent, plan.paymentTripleId, sent, payee, isBuyer);
    } else if (paid !== null && ctx.options.lines?.feed != null) {
      (ctx.options.log ?? console.error)(`x402 feed: the line of ${signed.request.payment} is written, its payment level was not created here, so no record`);
    }
    if (refusedLevel !== null && refusedToolUrl !== null && plan.reasonCallIndex !== null) {
      const sent = transactions[subjectCalls.length + versionCalls.length + (edgeExists ? 0 : 1) + plan.reasonCallIndex];
      if (sent !== undefined) await appendRefusedToFeed(ctx, signed, refusedToolUrl, agent, refusedLevel, sent, payee);
    }
    return json({ termId: usesId, levels, created: calls.length > 0, transactions, ...versionAnswer(versioned), ...buyerAnswer(account) });
  });
}

/** A buyer's line names the account atom it is about (ADR `0215`). */
function buyerAnswer(account: { label: string; atomId: Hex } | null): object {
  return account === null ? {} : { subject: { atomId: account.atomId, label: account.label } };
}

/**
 * One x402 line's record, appended to the feed this service serves (task 154, ADR `0206`). Never in the way of the
 * line: it is written already, and a record that could not be kept is logged; `build-x402-feed.ts` recovers it from
 * the chain. `written_at` is the time of the block the payment level landed in, as the index says it.
 */
async function appendToFeed(
  ctx: SponsorContext,
  signed: SignedLineRequest,
  paid: { transfer: X402Transfer; paidAt: number; toolUrl: string },
  agent: Address,
  lineId: Hex,
  sent: Hex,
  payee: PayeeCheck,
  isBuyer: boolean,
): Promise<void> {
  const feed = ctx.options.lines?.feed ?? null;
  const ref = parsePaymentAtomLabel(signed.request.payment);
  if (feed === null || ref === null || !feed.policy.has(ref.network)) return;
  try {
    let writtenAt = Math.floor(ctx.now() / 1000);
    if (ctx.wallet.blockTimeOf !== undefined) writtenAt = await ctx.wallet.blockTimeOf(sent);
    const record = await x402RecordOfSponsoredLine({
      signed,
      toolUrl: paid.toolUrl,
      transfer: paid.transfer,
      paidAt: paid.paidAt,
      // The signer: an agent's holder, which stands behind every level and whose agentWallet may have paid
      // (`x402-feed.ts`), or a buyer, whose signed request stands behind the line (ADR `0214`, `0215`).
      writer: agent,
      lineId,
      writtenAt,
      payee: payee.status === 'refused' ? { check: 'unchecked', checkedAt: null } : { check: payee.status, checkedAt: payee.checkedAt },
      // ADR `0214`: a buyer's positions are this service's; its signed request is what stands behind the line.
      ...(isBuyer ? { backedBy: 'signature' as const } : {}),
    });
    if ('skip' in record) {
      (ctx.options.log ?? console.error)(`x402 feed: the record of ${lineId} was not kept: ${record.skip}`);
      return;
    }
    feed.store.append(record, ctx.now());
    // ADR `0218`: the new payer's funding is read off the request path.
    void feed.funding?.refresh();
    // ADR `0219`: and the endpoint's offers, off the request path too.
    void feed.offers?.refresh();
  } catch (error) {
    (ctx.options.log ?? console.error)(`x402 feed: the record of ${lineId} was not kept: ${String(error instanceof Error ? error.message : error).slice(0, 200)}`);
  }
}

/**
 * What a refused payment's line is about, checked before anything is spent (ADR `0210`): the tool's URL, which the signed
 * endpoint must name, and the payee check of the terms it signed, `unchecked` when it signed none. Or the answer that
 * refuses it.
 */
async function checkRefusal(
  lines: NonNullable<SponsorContext['options']['lines']>,
  request: SignedLineRequest['request'],
): Promise<{ toolUrl: string; payee: PayeeCheck } | Response> {
  if (lines.toolUrl === undefined) {
    return json({ error: 'a line about a refused payment is not configured on this service', rule: 'config' }, 503);
  }
  let toolUrl: string | null;
  try {
    toolUrl = await lines.toolUrl(request.tool);
  } catch (error) {
    return chainUnreadable(String(error instanceof Error ? error.message : error));
  }
  if (toolUrl === null) return json({ error: 'the index has no document for this tool yet', rule: 'tool', retry: true }, 422);
  if (!isToolUrl(toolUrl) || !isRedactedEndpointUrl(normaliseToolUrl(toolUrl))) {
    return json({ error: `the tool's atom ${toolUrl} is not an endpoint listed with its values removed`, rule: 'endpoint-private' }, 422);
  }
  if (!exactEndpointNamesTool(request.endpoint, toolUrl)) {
    return json({ error: `${request.endpoint} is not a spelling of the tool's URL ${toolUrl}`, rule: 'endpoint' }, 422);
  }
  const terms = refusedTermsOf(request);
  if (terms === null) return { toolUrl, payee: { status: 'unchecked', checkedAt: null } };
  // ADR `0189`, for a payment that never settled: the terms it was refused against must be the endpoint's.
  const readings = lines.x402Terms ?? null;
  const canonical = normaliseToolUrl(toolUrl);
  const payee = await checkPayee({
    terms,
    paidAt: request.termsAt,
    probe: readings === null ? null : await readings.probe(canonical, request.termsAt),
    live: async () => (readings === null ? null : readings.live(request.endpoint)),
  });
  if (payee.status === 'refused') return json({ error: `the terms are not the endpoint's: ${payee.reason}`, rule: 'payee' }, 422);
  return { toolUrl, payee };
}

/**
 * A refused attempt's record, appended to the feed this service serves (ADR `0210`), when this service created its reason
 * level. Never in the way of the line, as for a paid one: a record that could not be kept is logged, and
 * `build-x402-feed.ts` recovers it from the chain.
 */
async function appendRefusedToFeed(
  ctx: SponsorContext,
  signed: SignedLineRequest,
  toolUrl: string,
  agent: Address,
  lineId: Hex,
  sent: Hex,
  payee: PayeeCheck,
): Promise<void> {
  const feed = ctx.options.lines?.feed ?? null;
  if (feed === null) return;
  try {
    let writtenAt = Math.floor(ctx.now() / 1000);
    if (ctx.wallet.blockTimeOf !== undefined) writtenAt = await ctx.wallet.blockTimeOf(sent);
    const record = await x402RecordOfRefusedLine({
      signed,
      toolUrl,
      writer: agent,
      lineId,
      writtenAt,
      payee: payee.status === 'refused' ? { check: 'unchecked', checkedAt: null } : { check: payee.status, checkedAt: payee.checkedAt },
    });
    const left = 'skip' in record ? record.skip : refusedPlacement(record, feed.policy);
    if (left !== null) {
      (ctx.options.log ?? console.error)(`x402 feed: the refused attempt ${lineId} was not kept: ${left}`);
      return;
    }
    if (!('skip' in record)) feed.store.append(record, ctx.now());
  } catch (error) {
    (ctx.options.log ?? console.error)(`x402 feed: the refused attempt ${lineId} was not kept: ${String(error instanceof Error ? error.message : error).slice(0, 200)}`);
  }
}

/**
 * `GET /feeds/x402-outcomes.json`: the x402 lines this service verified, as it appended them (task 154, ADR `0206`),
 * and the refused attempts it wrote, apart (ADR `0210`), in the feed's schema. Read-only, any origin. The site's
 * `/feeds/x402-outcomes.json` forwards here.
 */
export function x402Feed(ctx: SponsorContext): Response {
  const feed = currentX402Feed(ctx);
  if (feed === null) return json({ error: 'the x402 feed is not kept on this service', rule: 'config' }, 503);
  return publicRead(json(feed));
}

/**
 * `GET /x402/endpoint?u=<url>`: one endpoint's part of the feed `GET /feeds/x402-outcomes.json` serves, assembled the
 * same way at the same instant (task 173): its `by_endpoint` summary, the `by_payee` entries it paid, and whether it is
 * below the wallet floor. For a check that runs before a payment. A URL the feed holds nothing for answers 200 with
 * `summary: null`, because no record is itself the answer; a URL with no redacted form answers 400.
 */
export function x402Endpoint(ctx: SponsorContext, url: URL): Response {
  const feed = currentX402Feed(ctx);
  if (feed === null) return publicRead(json({ error: 'the x402 feed is not kept on this service', rule: 'config' }, 503));
  const canonical = x402EndpointCanonical(url.searchParams.get('u') ?? '');
  if (canonical === null) {
    return publicRead(json({ error: 'u is the endpoint URL, http or https, with no credentials', rule: 'u' }, 400));
  }
  const read = x402EndpointRead(feed, canonical, X402_FEED_PATH);
  const observed = ctx.options.lines?.feed?.observed;
  if (observed === undefined || observed === null) return publicRead(json(read));
  return publicRead(json({ ...read, observed: observed.observedFor(canonical, read.summary?.offers) }));
}

/**
 * `GET /x402/payee?address=<0x…>`: what the public record says about one payee (task 178, ADR `0222`): the resources
 * the x402 list names it for, and the transfers to it on the chain. Read-only, any origin. The chain is read only for
 * an address the list or this service's feed names as a payee.
 */
export function x402Payee(ctx: SponsorContext, url: URL): Response {
  const observed = ctx.options.lines?.feed?.observed ?? null;
  if (observed === null) return publicRead(json({ error: 'the public record is not read on this service', rule: 'config' }, 503));
  const given = url.searchParams.get('address') ?? '';
  if (!isAddress(given, { strict: false })) {
    return publicRead(json({ error: 'address is the payee, 0x and forty hexadecimal characters', rule: 'address' }, 400));
  }
  const payee = getAddress(given);
  const feed = currentX402Feed(ctx);
  const feedPayees = new Set(feed !== null && feed.by_payee_network === observed.network ? Object.keys(feed.by_payee) : []);
  return publicRead(json({ payee, network: observed.network, observed: observed.observedForPayee(payee, feedPayees) }));
}

/**
 * `GET /x402/listed`: the x402 list's most called resources with a payee on Base in USDC, each with its payee's
 * transfers on the chain (task 230). Read-only, any origin. The payees are read in advance, so most rows carry a figure.
 */
export function x402Listed(ctx: SponsorContext): Response {
  const observed = ctx.options.lines?.feed?.observed ?? null;
  if (observed === null) return publicRead(json({ error: 'the public record is not read on this service', rule: 'config' }, 503));
  return publicRead(json(observed.listedTop()));
}

/** The feed as this service holds it now, or `null` when it keeps none. */
function currentX402Feed(ctx: SponsorContext): X402Feed | null {
  const feed = ctx.options.lines?.feed ?? null;
  if (feed === null) return null;
  const records = feed.store.records().filter((record) => feed.policy.has(record.network));
  const refused = feed.store.refused().filter((record) => refusedPlacement(record, feed.policy) === null);
  return assembleX402Feed({
    records,
    refused,
    generatedAt: new Date(ctx.now()).toISOString(),
    trace: feed.trace,
    policy: feed.policy,
    signedRequestsFrom: feed.signedRequestsFrom,
    verifiedBy: feed.verifiedBy,
    ...(feed.funding === undefined || feed.funding === null ? {} : { funding: feed.funding.get() }),
    ...(feed.offers === undefined || feed.offers === null ? {} : { offers: feed.offers.get() }),
    ...(feed.declared === undefined ? {} : { declared: feed.declared }),
    ...(feed.observed === undefined || feed.observed === null ? {} : { observed: feed.observed.feedObserved() }),
  });
}

/** A read any origin may make (ADR `0206`), never cached. */
function publicRead(response: Response): Response {
  response.headers.set('access-control-allow-origin', '*');
  response.headers.set('cache-control', 'no-cache');
  return response;
}

/**
 * `GET /line-request?payment=eip155:<chain>/tx/<hash>`: the request an agent signed for the x402 line that
 * names this payment, as it posted it, or 404 (task 121, ADR `0188`). `GET /line-request?line=0x…`: the request
 * of a refused attempt, by the reason level this service created for it (ADR `0210`), or of an account's line on mainnet,
 * by its outcome level (ADR `0232`). Read-only. Every field but the nonce,
 * the expiry, the terms and the signature is already on chain in the line; beside them, `payee_check` and
 * `payee_checked_at` (unix seconds) say which reading named the terms as the endpoint's (ADR `0189`).
 */
export function lineRequest(ctx: SponsorContext, url: URL): Response {
  const store = ctx.options.lines?.requests ?? null;
  if (store === null) return json({ error: 'signed requests are not kept on this service', rule: 'config' }, 503);
  const lineId = url.searchParams.get('line');
  if (lineId !== null) {
    if (!/^0x[0-9a-fA-F]{64}$/.test(lineId)) return json({ error: 'line is 0x and 64 hex: a refused attempt\'s reason level, or an account line\'s outcome level', rule: 'line' }, 400);
    const kept = store.getRefused(lineId) ?? store.getAccount(lineId);
    if (kept === null) return json({ error: 'no signed request is kept for this line' }, 404);
    return json({ ...kept.signed, payee_check: kept.payee.check, payee_checked_at: kept.payee.checkedAt });
  }
  const payment = url.searchParams.get('payment') ?? '';
  if (parsePaymentAtomLabel(payment) === null) {
    return json({ error: 'payment is eip155:<chain>/tx/<hash>, lower case', rule: 'payment' }, 400);
  }
  const kept = store.get(payment);
  if (kept === null) return json({ error: 'no signed request is kept for this payment' }, 404);
  // The payee check beside the request (ADR `0189`): ARP's word on which reading named the signed terms.
  return json({ ...kept.signed, payee_check: kept.payee.check, payee_checked_at: kept.payee.checkedAt });
}

/** The version a line was written on, for the answer: `V`'s id beside the levels, which do not include it. */
function versionAnswer(versioned: Awaited<ReturnType<typeof planVersionedUse>> | null) {
  return versioned === null ? {} : { versionTripleId: versioned.versionTripleId };
}

/**
 * `GET /receipt?hash=0x…`: the content receipt behind a line that names `content-receipt:<hash>`, as the agent
 * sent it, or 404 (task 127, ADR `0192`). Read-only. A stranger recomputes the hash (`contentReceiptHash`),
 * recovers the node (`verifyContentReceipt`) and the digest from the repository at the receipt's commit.
 */
export function lineReceipt(ctx: SponsorContext, url: URL): Response {
  const store = ctx.options.lines?.receipts ?? null;
  if (store === null) return json({ error: 'receipts are not kept on this service', rule: 'config' }, 503);
  const hash = url.searchParams.get('hash') ?? '';
  if (!/^0x[0-9a-f]{64}$/.test(hash)) return json({ error: 'hash is 0x and 64 lower-case hex', rule: 'hash' }, 400);
  const kept = store.get(hash);
  return kept === null ? json({ error: 'no receipt is kept for this hash' }, 404) : json(kept);
}

/**
 * Whether a line's version is a published digest, and its evidence a receipt over it (ADR `0192`): the receipt
 * accepted, or `null` when the line names none; otherwise the answer that refuses the line. Nothing is spent.
 */
async function checkVersion(
  ctx: SponsorContext,
  lines: NonNullable<SponsorContext['options']['lines']>,
  tool: Hex,
  version: string,
  evidenceHash: string,
  sent: unknown,
  agent: Address,
): Promise<{ hash: string; receipt: SignedContentReceipt } | null | Response> {
  if (lines.toolUrl === undefined) {
    return json({ error: 'a line that names a version is not configured on this service', rule: 'config' }, 503);
  }
  let toolUrl: string | null;
  try {
    toolUrl = await lines.toolUrl(tool);
  } catch (error) {
    return chainUnreadable(String(error instanceof Error ? error.message : error));
  }
  if (toolUrl === null) return json({ error: 'the index has no document for this tool yet', rule: 'tool', retry: true }, 422);
  if (skillRefFromUrl(toolUrl) === null) {
    return json({ error: "a version names a skill's directory, and this tool is not a skill", rule: 'version' }, 422);
  }
  if (evidenceHash !== '') {
    if (lines.receipts === undefined || lines.receipts === null) {
      return json({ error: 'a line backed by a receipt is not configured on this service', rule: 'config' }, 503);
    }
    const verdict = await checkReceiptEvidence({
      signed: sent,
      hash: evidenceHash,
      agent,
      tool,
      version,
      chainId: ctx.chainId,
      accepted: ctx.options.acceptedContentSigners,
    });
    if (verdict.status === 'refused') return json({ error: `the receipt does not back this line: ${verdict.reason}`, rule: 'evidence' }, 422);
    // An accepted node served these files, so the digest is one it published.
    return { hash: verdict.hash, receipt: sent as SignedContentReceipt }; // checked by `checkReceiptEvidence`
  }
  if (lines.skillDigest === undefined) {
    return json({ error: 'a line that names a version is not configured on this service', rule: 'config' }, 503);
  }
  let published: string | null;
  try {
    published = await lines.skillDigest(toolUrl);
  } catch (error) {
    // GitHub not answering says nothing about the skill, and no version is written without its files.
    const reason = String(error instanceof Error ? error.message : error).slice(0, 200);
    return json({ error: `the skill's directory could not be read: ${reason}`, rule: 'version', retry: true }, 503);
  }
  if (published !== version.toLowerCase()) {
    return json(
      { error: `${version} is not ${toolUrl}'s directory at HEAD; a local edit writes no version`, rule: 'version' },
      422,
    );
  }
  return null;
}

/**
 * Whether the skill's own SKILL.md names `need` (ADR `0166`), or the answer that refuses the line. `kind` is
 * what the failure's reason calls for, `null` on a worked line, where either shape may stand.
 */
async function checkNeed(
  lines: NonNullable<SponsorContext['options']['lines']>,
  tool: Hex,
  need: string,
  kind: 'program' | 'key' | null,
): Promise<Response | null> {
  if (lines.toolUrl === undefined || lines.skillMarkdown === undefined) {
    return json({ error: 'a line that names what was missing is not configured on this service', rule: 'config' }, 503);
  }
  let toolUrl: string | null;
  try {
    toolUrl = await lines.toolUrl(tool);
  } catch (error) {
    return chainUnreadable(String(error instanceof Error ? error.message : error));
  }
  if (toolUrl === null) return json({ error: 'the index has no document for this tool yet', rule: 'tool', retry: true }, 422);
  if (skillRefFromUrl(toolUrl) === null) {
    return json({ error: 'a line names what was missing only about a skill, whose SKILL.md names it', rule: 'need' }, 422);
  }
  let markdown: string | null;
  try {
    markdown = await lines.skillMarkdown(toolUrl);
  } catch (error) {
    // GitHub not answering says nothing about the skill, and nothing is written without its file.
    const reason = String(error instanceof Error ? error.message : error).slice(0, 200);
    return json({ error: `the skill's SKILL.md could not be read: ${reason}`, rule: 'need' }, 503);
  }
  if (markdown === null) return json({ error: `${toolUrl} has no single SKILL.md to check "${need}" against`, rule: 'need' }, 422);
  if (publishableNeed(need, markdown, kind ?? undefined) === null) {
    return json({ error: `the skill's SKILL.md does not name "${need}", so it is not written`, rule: 'need' }, 422);
  }
  return null;
}
