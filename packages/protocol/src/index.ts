/**
 * `@arp-protocol/core` — a connector for the ERC-8004 agent layer. Holds no key, sends nothing.
 *
 * Give it an ERC-8004 identity and it returns one merged profile: every trust
 * provider's assessment with its EIP-712 signature checked against the signer it names and its
 * declared freshness window actually enforced, the agent's capability
 * declarations, and the live market on each provider claim.
 *
 *     import {createErc8004Client, getAgentProfile, INTUITION_MAINNET_GRAPHQL} from "@arp-protocol/core";
 *
 *     const client = createErc8004Client({graphqlUrl: INTUITION_MAINNET_GRAPHQL});
 *     const profile = await getAgentProfile(client, {chainId: 8453, tokenId: "2340"});
 *     for (const entry of profile.assessments) {
 *         console.log(entry.claim.provider.name, entry.signature.status, entry.freshness.status);
 *     }
 *
 *     const page = await listAgents(client, {order: "evidence-quantity", limit: 25});
 *     console.log(page.total, page.agents[0]?.metadata.name);
 *
 * Providers publish signed assessments and declare validity windows. Consumers
 * read the number and trust it. This package checks both, and reports what it
 * cannot check rather than rounding up to a pass.
 *
 * **Holds no key and sends no transaction.** That was once "never signs", and before that
 * "read-only throughout"; both were too broad. `declare/` prepares the calls an agent needs to
 * declare what it used and deposit on it, and hands them back unsigned. The receipt and sponsor
 * request modules do sign, but only through a signer the caller injects (`receipt.ts`,
 * `hire-receipt.ts`, `sponsor/request.ts`). The package holds no key, builds no wallet client and
 * has no send path — which is what makes "ARP is not a party" (ADR `0035`) an enforceable property
 * rather than a promise. See ADR `0038`.
 */

export {createErc8004Client, type Erc8004Client, type Erc8004ClientConfig} from "./client.js";

export {
    AllSourcesFailedError,
    DOCUMENT_AGENT_MISMATCH_REASON,
    getAgentProfile,
    getAssessments,
    getCapabilities,
    getMarkets,
    marketCapableSources,
    resolveAgent,
    type GetAgentProfileOptions,
} from "./profile.js";

export {
    DEFAULT_LIST_ORDER,
    DEFAULT_PAGE_SIZE,
    listAgents,
    ListAgentsFailedError,
    MAX_PAGE_SIZE,
    NoListingSourceError,
    resolveListOptions,
} from "./listing.js";

export {
    fetchAssessment,
    narrowAssessmentDocument,
    type FetchAssessmentOptions,
} from "./assessment.js";

export {
    ABSENT_SIGNATURE_REASON,
    DEFAULT_SIGNATURE_STRATEGIES,
    isConfirmedForProvider,
    providerIdCaip19LowercaseStrategy,
    providerIdCaip19Strategy,
    providerNameCaip19Strategy,
    providerUrlCaip19Strategy,
    verifyAssessmentSignature,
    type SignatureStrategyInput,
    type SignatureValueStrategy,
    type VerifyAssessmentSignatureOptions,
} from "./signature.js";

export {assessFreshness} from "./freshness.js";

export {canonicalBytesRfc8785, canonicalizeRfc8785, CanonicalizationError} from "./canonicalize.js";

export {DEFAULT_IDENTITY_REGISTRY, parseCaip19, resolveRef, toCaip19} from "./caip.js";

export {
    DEFAULT_CURVE_ID,
    DEFAULT_LIST_TIMEOUT_MS,
    INTUITION_MAINNET_GRAPHQL,
    INTUITION_TESTNET_GRAPHQL,
    intuitionSource,
    type IntuitionSourceConfig,
} from "./sources/intuition/index.js";

/**
 * The `same as` predicate's Intuition term id — the canonical ERC-8004 identity
 * edge, identical on mainnet (1155) and testnet (13579).
 *
 * The one term id this package exports, and the exception needs a reason. Every
 * other id is an internal detail of how the reads are filtered, and no public
 * signature mentions one. This one leaks because a *writer* has to name the
 * same predicate this package's preflight filters on: an agent linked with a
 * differently-resolved `same as` atom is not on the edge anything here reads.
 * Two frozen copies of a constant whose whole purpose is to be frozen is the
 * worse failure, so the writer takes this one rather than keeping its own.
 *
 * Exporting it adds no send path. This package still holds no key and sends no transaction;
 * `declare/` prepares calls for the agent's own key (ADR `0038`).
 */
export {
    CAPABILITY_PREDICATE_IDS as INTUITION_CAPABILITY_PREDICATE_IDS,
    SAME_AS as INTUITION_SAME_AS_TERM_ID,
    USES as INTUITION_USES_TERM_ID,
    HAS_TAG as INTUITION_HAS_TAG_MAINNET,
    /**
     * The hierarchy predicate. **Not published by Intuition** — unlike every other term here, it
     * is absent from `docs/07`'s tables, and it carries zero edges on mainnet 1155.
     */
    IS_A_SUB_DOMAIN_OF as INTUITION_IS_A_SUB_DOMAIN_OF,
    /** The predicate a skill's version hangs on, `(skill, version, sha256:<digest>)` (task 127, ADR `0192`). */
    VERSION as INTUITION_VERSION_TERM_ID,
} from "./sources/intuition/terms.js";

/** A skill's version, where it hangs, and what backs a line (task 127, ADR `0192`). */
export {digestOfVersionLabel, isVersionDigest, manifestOfHashes, VERSION_LABEL_PREFIX, versionAtomLabel} from "./skill-version.js";
export {planVersionedUse, type VersionedUsePlan} from "./declare/versioned-use.js";
export {
    HAS_EVIDENCE_LABEL,
    checkReceiptEvidence,
    CONTENT_RECEIPT_EVIDENCE_PREFIX,
    contentReceiptHash,
    isReceiptHash,
    receiptEvidenceLabel,
    receiptHashOfEvidenceLabel,
    type ReceiptEvidenceVerdict,
} from "./line-evidence.js";

export {
    erc8004RegistrySource,
    ERC8004_REGISTRY_SOURCE_ID,
    SUPPORTED_CHAINS,
    type Erc8004RegistrySourceConfig,
} from "./sources/erc8004-registry/index.js";

export type {TrustSource} from "./sources/source.js";

export {DEFAULT_TIMEOUT_MS, HttpError, isTimeoutError, type FetchLike} from "@arp-protocol/graphql";
// For a read the app makes itself through the shared transport: the test identities (task 74).
export {createGraphqlTransport, GraphqlError, SAME_AS_SUBJECTS_QUERY} from "@arp-protocol/graphql";

export type {
    AgentAtomMarket,
    AgentIdentity,
    AgentListing,
    AgentListOrder,
    AgentMetadata,
    AgentPage,
    AgentProfile,
    AgentRef,
    AssessmentDocument,
    AssessmentEvidence,
    AssessmentFetch,
    AssessmentFetchError,
    AssessmentFreshnessWindow,
    AssessmentSignature,
    Capabilities,
    CapabilityRef,
    CapabilityRelation,
    ClaimMarket,
    ClaimRelation,
    FreshnessVerdict,
    ListAgentsOptions,
    MarketSide,
    ProfileConflict,
    Provenance,
    ProviderAssessment,
    ProviderClaim,
    ResolvedAgentRef,
    ResolvedListAgentsOptions,
    SignatureAttempt,
    SignatureVerdict,
    SourceError,
    TrustProvider,
} from "./types.js";

/**
 * The external verifier — reads what an agent published about itself and checks whether it holds up.
 *
 * Needs no cooperation from the agent being checked. `readDeclaredEndpoints` and `classifyEndpoint`
 * are pure functions of a registration document: no network, no clock, no configuration.
 *
 * The one thing a consumer must get right: `not-checkable` is **not** a failure. Enough declared
 * endpoints land there that rendering it beside a confirmed defect would mass-slander the cohort —
 * 82% of them in the 2026-10-16 sample and 4% on 2026-10-27, a share that moves with whoever minted
 * most recently, which is why the rule is stated and not the proportion. `partitionByCheckability` exists so that split does not get re-implemented per caller.
 */
export {
    classifyEndpoint,
    partitionByCheckability,
    readDeclaredEndpoints,
} from "./verify/declaration.js";

export {
    DEFAULT_PROBE_TIMEOUT_MS,
    DEFAULT_USER_AGENT,
    MCP_PROTOCOL_VERSION,
    // A probe fetches a URL somebody else supplied, from the machine it runs on. Exported because
    // the decision is the caller's: ARP's own rig probes its own endpoints on purpose.
    // The scheme check `privateProbeTarget` assigns to its caller, in one place so both callers
    // get it: one of them did not, and `file:///etc/passwd` reached `fetch`.
    fetchableDocumentUrl,
    // Every hop checked, redirects followed by hand, one deadline, a capped body.
    guardedFetchText,
    IPFS_GATEWAY,
    IPFS_GATEWAYS,
    readIpfsJson,
    MAX_DOCUMENT_HOPS,
    nextDocumentHop,
    privateAddress,
    privateProbeTarget,
    PROBE_MAX_BODY_BYTES,
    probeEndpoint,
} from "./verify/probe.js";
export type {
    FetchableUrl,
    GuardedFetch,
    GuardedFetchOptions,
    ProbeOptions,
    ResolveHost,
} from "./verify/probe.js";

export {HostLimiter, hostOf} from "./verify/host-limiter.js";

export {asAgentIdentityAtom, NoAgentIdentityError} from "./verify/subject.js";
export type {AgentIdentityAtom} from "./verify/subject.js";
export type {HostLimiterOptions} from "./verify/host-limiter.js";

export type {
    DeclarationSpelling,
    DeclaredEndpoint,
    DocumentOutcome,
    EndpointClassification,
    KnownProtocol,
    NotCheckableCode,
    ProbedEndpoint,
    ProbeOutcome,
    ProbeRequest,
} from "./verify/types.js";

/**
 * A tool's standing, as the sum of what agents put behind using it.
 *
 * The read half of `docs/12`'s mechanism — an agent stakes on the modules it used, which builds
 * reputation for the tool as well as the agent. Until this existed the `uses` edges were a write
 * path with no reader.
 *
 * Keyed by atom id rather than `AgentRef`, because a tool is not always an agent. Where it is (the
 * common case in ERC-8004 plus MCP, `docs/14`), resolve its atom through the identity path first.
 *
 * **Never render `totals.supportAssets` without `totals.supportPositions`.** Live on 2026-10-16,
 * GitHub shows 22.59 TRUST across 6 positions of which one is 22.44: the figure alone reads as a
 * market when it is one account's conviction. ADR 0023.
 */
export {getToolUsage} from "./tool-usage.js";
export type {ToolUsage, ToolUsageConfig, ToolUsageEdge} from "./tool-usage.js";

/**
 * The predicate-agnostic sibling of `getToolUsage`: one atom, its own market, and every edge
 * pointing at it grouped by predicate. What a tag, a category or a protocol needs and `uses`-only
 * reading could not give them.
 */
/**
 * The ERC-8004 registration file — the document an `agentURI` points at.
 *
 * `register()` with no argument mints an identity whose `tokenURI` is empty, which is legal and
 * says nothing: probed on Base, agents 6649 and 500000 are in exactly that state and are the rows
 * this package already reports as `metadata.isFallback`. Minting with a file is what makes an
 * identity readable.
 */
export {
    buildRegistrationFile,
    registrationUriBytes,
    REGISTRATION_V1_TYPE,
    serialiseRegistrationFile,
    toRegistrationDataUri,
    toRegistrationUrl,
} from "./registration-file.js";
export type {
    RegistrationEntry,
    RegistrationFile,
    RegistrationInput,
    RegistrationService,
} from "./registration-file.js";

/**
 * The newest declarations an identified agent wrote, for a surface that claims the protocol is
 * alive. Empty is the honest answer on mainnet today and must render as "nothing yet".
 */
export {getRecentDeclarations, getRecentStakes} from "./recent.js";
export type {RecentConfig, RecentDeclaration, RecentStake} from "./recent.js";

export {getAtomStanding} from "./atom-standing.js";
export {
    getDeclaredModulesFor,
    getListedCapabilitiesFor,
    resolveAgentRefForAtom,
} from "./atom-standing.js";
export type {
    AtomClaim,
    AtomEdge,
    AtomEdgeGroup,
    AtomStanding,
    AtomStandingConfig,
} from "./atom-standing.js";

/**
 * Declaring what an agent used, and putting TRUST behind it — the write half of `docs/12`.
 *
 * Returns **plans**, not transactions: `PreparedCall[]` for the agent's own runtime to sign with
 * its own key. ARP never holds the key and never sends (ADR `0038`), so it cannot spend an
 * operator's TRUST even by mistake — the property ADR `0035` asks for, made structural.
 *
 * A third party needs a funded wallet and an ERC-8004 identity. No API key: a tool's atom derives
 * from its URI (ADR `0008`) and the identity atom already exists for the mirrored cohort.
 *
 * The signer signs `plan.calls` as they come, and its own TRUST is spent. The delegated mode, which
 * spent an operator's TRUST under caveats it signed, is on the `future/hire-loop` branch (task 139).
 */
export {
    AmbiguousToolAtomError,
    atomDataForUri,
    BelowMinDepositError,
    derivesItsOwnAtom,
    EmptyPlanError,
    encodeCreateAtom,
    encodeCreateAtoms,
    encodeCreateTriple,
    encodeCreateTriples,
    encodeDeposit,
    IdentityTermHasNoPositionError,
    intuitionToolAtomLookup,
    isToolUrl,
    multiVaultDeclareAbi,
    multiVaultReads,
    RpcChainMismatchError,
    canonicalAgentThing,
    canonicalCaipThing,
    NonPositiveAmountError,
    normaliseToolUrl,
    prepareDeclareUsed,
    prepareMarketExit,
    prepareMarketPosition,
    prepareIdentityAtom,
    prepareStakeOnUsed,
    resolveDeclarationSubject,
    resolveIdentityAtomStrict,
    type StrictIdentityAtom,
    toolAtomUri,
    thingDocument,
    thingUri,
    toolThing,
    toolThingDocument,
    ZeroPositionError,
    checkCategoryLabel,
    isCategoryIn,
    normaliseCategoryLabel,
    planCategory,
    IS_A_SUB_DOMAIN_OF_LABEL,
    planDomainPath,
    type DomainPathPlan,
} from "./declare/index.js";

export type {
    AgentThing,
    CategoryDeps,
    CategoryPlan,
    CategoryProposal,
    CategoryRefusal,
    CategoryRule,
    DeclarePlan,
    MarketExitPlan,
    MarketPositionPlan,
    IdentityAtomPlan,
    MultiVaultReads,
    MultiVaultReadsConfig,
    PlannedStake,
    PlannedTool,
    PreparedCall,
    StakePlan,
    ToolAtomCandidate,
    ToolAtomLookup,
    ToolAtomLookupConfig,
} from "./declare/index.js";

/**
 * The two Intuition chain definitions, and the only thing left under `arp/`.
 *
 * It exported a client, a `ModuleRegistry` reader and an agent-reputation surface — folded in from
 * `@arp-protocol/sdk` by ADR `0041`. Measured 2026-10-21, every one of those had **zero consumers**
 * outside this package, and all of it was the catalogue ADR `0051` retired. `ModuleRegistry.sol` and
 * `DomainScopeEnforcer.sol` went the same day.
 *
 * What stays is why the namespace exists at all: `rules/portability.md` makes this the one place in
 * the package allowed to name a chain, because an L3 is not in viem's registry.
 */
export {ARP_DOMAIN_ATTESTORS, intuitionMainnet, intuitionTestnet, X402_DEFAULT_NETWORKS, x402FeedDeployment, x402FeedNetworks, x402FeedPath} from "./arp/index.js";
export type {MainnetDeploymentRecord, TestnetDeploymentRecord, X402FeedDeployment, X402FeedKind} from "./arp/index.js";
/** What the x402 feed reads besides the graph: an agent's keys, the sponsor's kept requests, an endpoint's 402 (task 222, ADR `0249`). */
export {agentRegistryReads, erc8004AgentKeys, sponsorLineRequests, x402OffersOfEndpoint} from "./x402-feed-sources.js";
export type {AgentRegistryReads} from "./x402-feed-sources.js";

/**
 * An x402 line's payment and the outcomes feed built from them (task 89, ADR `0159`). Reads the paying
 * chain, never signs on it. Since task 93 (ADR `0162`) the payment level also carries the exact URL paid, its values removed since task 119 (ADR `0186`).
 */
export {
    checkX402Payment,
    chainIdOfNetwork,
    exactEndpointNamesTool,
    isExactEndpointUrl,
    MAX_EXACT_ENDPOINT_LENGTH,
    PAID_WITH_LABEL,
    parsePaymentAtomLabel,
    parsePaymentLevelLabel,
    paymentAtomLabel,
    paymentLevelLabel,
    TRANSFER_TOPIC,
    transfersIn,
    x402NetworksFrom,
    x402Policy,
    x402Reading,
    x402TransferReads,
    type X402NetworkPolicy,
    type X402NetworkTable,
    type X402PaymentCheck,
    type X402PaymentRef,
    type X402Transfer,
    type X402TransferReads,
} from "./x402-payment.js";
/** The terms an x402 payment was made against, and whether they are the endpoint's (task 122, ADR `0189`). */
export {
    checkPayee,
    readingDisagrees,
    x402OffersOf,
    x402OffersOfRequired,
    x402SchemedOffersOf,
    x402SchemedOffersOfRequired,
    x402NetworkOf,
    type PayeeCheck,
    type PayeeSource,
    type X402Offer,
    type X402SchemedOffer,
    type X402Terms,
    type X402TermsReading,
} from "./x402-terms.js";
/** What each x402 endpoint offers to be paid through, by recipient, and what the feed paid there (task 170, ADR `0219`). */
export {
    OFFERS_NO_402,
    OFFERS_NOT_READ,
    readX402Offers,
    withOffers,
    x402EndpointOffers,
    type X402EndpointOffer,
    type X402EndpointOffers,
    type X402OfferRecord,
    type X402OffersRead,
    type X402OffersReading,
} from "./x402-offers.js";
/** A seller's own wallets, as it publishes them, against an endpoint's payers (task 171). */
export {
    declaredListFor,
    declaredSummary,
    declaredWalletLists,
    parseDeclaredWalletList,
    refreshDeclaredWalletLists,
    withDeclared,
    type DeclaredWallet,
    type DeclaredWalletList,
    type DeclaredWalletSource,
    type X402Declared,
    type X402EndpointDeclared,
} from "./x402-declared.js";
/** What an x402 endpoint URL may carry onto the chain: values removed before signing (task 119, ADR `0186`). */
export {
    EndpointNotRedactableError,
    isRedactedEndpointUrl,
    looksPersonal,
    redactEndpointUrl,
    REDACTED_SEGMENT,
} from "./endpoint-redaction.js";
/** Whether a tool's URL may be listed as it is: refused while it carries a value (task 123, ADR `0190`). */
export {
    assertPublishableToolUrl,
    publishableToolUrl,
    ToolUrlCarriesValuesError,
    type ToolUrlVerdict,
} from "./tool-url-values.js";
/** A paid x402 call kept by the hook, and the line it can become (task 154, ADR `0206`). */
export {
    decideX402,
    parseX402Answers,
    parseX402Calls,
    suggestedOutcome,
    termsForPaidCall,
    termsForRefusedCall,
    x402AnswersIn,
    x402CallKey,
    x402GrantKey,
    x402ProposalText,
    X402_CALL_OUTCOMES,
    X402_FAILURE_REASONS,
    X402_PAID_OUTCOMES,
    type X402Answer,
    type X402CallOutcome,
    type X402CallRow,
    type X402LocalOffer,
    type X402LocalTerms,
    type X402Pending,
    type X402Sharing,
} from "./x402-local.js";
export {
    assembleX402Feed,
    buildX402Feed,
    signedByPayer,
    x402EndpointSummaries,
    x402PayeeSummaries,
    X402_PAYEE_NETWORK,
    type X402PayeeSummary,
    x402FeedRecordOf,
    x402RecordEndpoints,
    x402RecordOfSponsoredLine,
    x402RecordOfRefusedLine,
    x402RefusedRecordOf,
    refusedPlacement,
    signedByWriter,
    type X402RefusedRecord,
    x402RecordReason,
    type X402LineFacts,
    X402_FEED_NOTE,
    X402_FEED_SCHEMA,
    FUNDING_NOT_READ,
    x402Coverage,
    type X402Coverage,
    type X402AgentKeys,
    type X402EndpointSummary,
    type X402Feed,
    type X402FeedConfig,
    type X402Backing,
    type X402FeedRecord,
    type X402SignedRequest,
    type X402SignedRequests,
} from "./x402-feed.js";
export {
    X402_ENDPOINT_READ_NOTE,
    X402_ENDPOINT_READ_SCHEMA,
    x402EndpointCanonical,
    x402EndpointRead,
    type X402EndpointRead,
} from "./x402-endpoint-read.js";
export {
    CHAIN_TOO_BUSY,
    X402_FEED_OBSERVED_ENDPOINTS,
    X402_FEED_OBSERVED_NOTE,
    X402_LISTED_SOURCE,
    X402_OBSERVED_NOTE,
    X402_PAYEE_OBSERVED_NOTE,
    readX402ChainObserved,
    readX402Listed,
    summariseTransfers,
    x402FeedObserved,
    x402ListedByPayee,
    x402ListedIndex,
    x402ListedUrlsByPayee,
    type X402ChainObserved,
    type X402FeedObserved,
    type X402FeedObservedPayee,
    type X402Listed,
    type X402ListedForPayee,
    type X402ListedIndex,
    type X402ListedPayee,
    type X402Observed,
    type X402PayeeObserved,
} from "./x402-observed.js";
export {
    FUNDING_BLOCK_SECONDS,
    FUNDING_LOGS_RPC,
    FUNDING_LOGS_SPAN,
    FUNDING_LOOKBACK_DAYS,
    FUNDING_LOOKBACK_SECONDS,
    FUNDING_SYNC_SECONDS,
    RAIL_MIN_DESTINATIONS,
    RAIL_WINDOW_SECONDS,
    TOP_FUNDERS,
    fundingOfGroup,
    fundingSummary,
    isRail,
    readFundingInputs,
    readX402Funding,
    x402FundingFrom,
    x402FundingReads,
    type FundingFeedRecord,
    type FundingInputs,
    type FundingPayment,
    type FundingRecord,
    type FundingTransfer,
    type PayerTransfers,
    type X402Funder,
    type X402Funding,
    type X402FundingRead,
    type X402FundingReads,
} from "./x402-funding.js";
export {
    buildSkillLinesFeed,
    SKILL_LINES_NOTE,
    SKILL_LINES_SCHEMA,
    type SkillLineRecord,
    type SkillLinesEntry,
    type SkillLinesFeed,
    type SkillLinesInput,
} from "./skill-lines-feed.js";
export {readAccountLineRequests, requestMatchesLine, type KeptAccountRequest} from "./skill-line-requests.js";
export {
    ARP_USAGE_ADAPTER,
    ARP_USAGE_NOTE,
    ARP_USAGE_SCHEMA,
    arpUsageScore,
    buildArpUsageFeed,
    type ArpUsageFeed,
    type ArpUsageRecord,
} from "./arp-usage.js";
export {
    AGENT_SIEVE_NOTE,
    AGENT_SIEVE_SCHEMA,
    buildAgentSieveFeed,
    type AgentSieveFeed,
    type AgentSieveRecord,
    type AgentSieveRow,
} from "./agent-sieve-feed.js";

export {
    getAccountActivity,
    getAccountHoldings,
    getTermActivity,
    getTermBackers,
    getTermShape,
    getTermValueHistory,
    INTUITION_MAX_POSITIONS_PAGE,
    type AccountActivityBucket,
    type AccountHoldings,
    type TermActivityBucket,
    type TermBacker,
    type TermActivityGrain,
    type TermShape,
    type TermShapeConfig,
    type TermValuePoint,
} from "./term-shape.js";

export {
    listRegisteredTools,
    type RegisteredTool,
    type RegisteredToolsConfig,
    type RegisteredToolsOrder,
    type RegisteredToolsPage,
} from "./registered-tools.js";

export {
    INTUITION_MAX_PAGE,
    getToolWallets,
    listTools,
    type ToolWallet,
    type ToolListing,
    type ToolListingConfig,
    type ToolListingOrder,
    type ToolListingPage,
} from "./tool-listing.js";

/**
 * The domain tree: searching by **need** rather than by atom id, and the path witness.
 *
 * `listTools` answers "what tools exist". Nothing answered "what tools are for taking a payment",
 * and that gap is what stood between the registry and an agent that can use it.
 */
/**
 * Reachability, the planning half: the calls that move what an address asserts about one endpoint.
 *
 * Plans, never signs (ADR `0038`). The caller signs with its own key, which is what lets an agent
 * record a verdict ARP's attestor did not make — the point rather than a limitation, since the one
 * reproducible claim in this system deserves more than one observer.
 */
export {
    planReachability,
    readReachabilityState,
    type ReachabilityPlan,
    type ReachabilityState,
    type ReachabilityTerms,
} from "./declare/reachability-plan.js";

/**
 * Reachability: from a probe's verdict to what ARP asserts on chain.
 *
 * The only claim in this system a third party can check for the price of one HTTP request, which
 * is why it is the only one recorded as a fact rather than as a declaration.
 */
export {
    decideTransition,
    DOWN_VERDICTS_TO_CONDEMN,
    verdictOf,
    type FlipCost,
    type RecordedState,
    type Transition,
    type Verdict,
} from "./reachability.js";

export {
    DomainTree,
    nearDomains,
    readDomainTree,
    readHierarchy,
    toolsInDomain,
    type DomainsConfig,
    type HierarchyTriple,
    type PathResult,
    type TaggedTool,
} from "./domains.js";

/**
 * **Discover** — who is out there, from what agents declared about themselves.
 *
 * Not hiring. The buyer-to-stranger delegation that used to live here is gone (ADR `0060`): it
 * needed the agent's runtime address, which you only have if you already know them, so it was a
 * marketplace primitive answering a question ARP does not ask. What ARP is for is the record —
 * an agent declares what it used and pays to say so — and this is how anyone reads that record.
 */
export {
    CAPABILITY_PREDICATES,
    findAgents,
    type AgentCandidate,
    type FindAgentsConfig,
    type FindAgentsPage,
} from "./discover.js";

/**
 * **Corroborate** — what a runtime actually invoked, and what a node signs for having served it.
 *
 * The two halves of `docs/tasks/31`. `resolveInvocations` turns a hook's log into the tools ARP can
 * name, and refuses a name several repositories carry rather than picking one. A receipt is the
 * second party's side of the same moment: the node says it served these bytes to this key, and
 * `verifyContentReceipt` plus `receiptMatchesContent` let a stranger check both halves without
 * asking us for anything.
 *
 * Neither signs on its own account. `signContentReceipt` takes a signer the caller supplies, and
 * that key must not be one that can move value (ADR `0038`).
 */
export {
    parseSessionLog,
    refForInvocation,
    resolveInvocations,
    type CataloguedSkill,
    type FetchedRef,
    type Invocation,
    type Resolution,
} from "./session.js";

/**
 * What an agent did, as one ordered stream: the hook's session log, the skill receipts and the
 * signer's log, each line turned into an event. Pure, so the local feed and the browser share it.
 */
export {
    activityFromLine,
    activityFromRecord,
    activityFromWire,
    decodeMultiVaultCall,
    orderActivity,
    type ActivityEvent,
    type ActivitySource,
    type DecodedCall,
    type InvocationOutcome,
} from "./activity.js";

/**
 * Which file inside a repository a tool's atom refers to — read from the repository's own listing,
 * because `scripts/measure/skill-layouts.ts` found 19 layouts across 31 repositories and 8 of them
 * using more than one. A formula would be right most of the time, which is the worst outcome
 * available: the wrong answers would be silent.
 */
export {
    directoryOf,
    rawContentUrl,
    resolveContentPath,
    skillFilesIn,
    skillRefFromUrl,
    type ContentPathResolution,
    type RepositoryFile,
    type SkillRef,
} from "./content-path.js";

/**
 * What a skill's own files show, read when somebody asks (task 63, ADR `0134`): what it mentions
 * needing, which results of a search are the same content, and every way the read can fail.
 */
export {
    frontmatterName,
    fuseSearches,
    githubPulseSource,
    groupByContent,
    MAX_NAME_READS,
    MAX_SKILL_FILES_READ,
    parseSkillsFind,
    readPulse,
    readSkillFacts,
    SCRIPT_READ_CAP,
    type FileCache,
    type GitHubQuota,
    type ListedFile,
    type ListingCache,
    type PulseFailure,
    type PulseGroup,
    type PulseSource,
    type RepositoryListing,
    type SkillFacts,
    type SkillPulse,
    type SkillRepository,
    type SkillSearchResult,
} from "./pulse.js";
export {readRequires, type SkillRequires} from "./skill-requires.js";
export {classifySkill, SKILL_DOMAINS, type DomainRule} from "./skill-domains.js";
export {domainInText, resolveDomain, suggestNodes, type DomainResolution, type DomainWords} from "./domain-words.js";
export {SHARE_OFFER, shareOfferLines} from "./share-offer.js";
export {
    choiceForAnswer,
    SHARE_ANSWERS,
    shareAnswerIn,
    SHARING_HOWS,
    sharingChoiceOf,
    sharingFileText,
    type ShareAnswer,
    type SharingChoice,
    type SharingHow,
} from "./sharing-state.js";
export {
    ARP_SITE,
    linePageUrl,
    publishedRowsOf,
    publishedRowText,
    publishedSentence,
    shownText,
    TELL_AT_MOST,
    toolNameOf,
    untold,
    type PublishedRow,
} from "./published-lines.js";
export {parseLocalFailures, yourFailures, type LocalFailure, type YourFailures} from "./local-failures.js";
export {
    answersIn,
    isOutcomeAnswer,
    OUTCOME_ANSWERS,
    parseLocalOutcomes,
    type LocalOutcome,
    type OutcomeAnswer,
} from "./local-outcomes.js";
export {
    decideShare,
    installedFromReceipts,
    installedFromSkillLock,
    isSharingOn,
    sharedLineKey,
    type InstalledSkill,
    type ShareDecision,
    type SharedLine,
} from "./share-failures.js";

/** The score of a skill in a context: public, recomputable, never on chain (ADR `0137`). */
export {
    entersList,
    lineWeight,
    priorFromRank,
    scoreFrom,
    scoreSkill,
    SCORE_VERSION,
    SIGNAL_WEIGHTS,
    signalOf,
    unconfirmedNote,
    WALLETS_TO_MOVE,
    type Capability,
    type PulseScore,
    type SignalContext,
    type WeighedLine,
} from "./pulse-score.js";

/** What agents wrote about a tool: declarations, their domain and their outcome (ADR `0135`). */
export {
    findDeclaredTools,
    findToolAtoms,
    readEdgeWriters,
    readThingUrl,
    getPulseUsage,
    usageOnVersion,
    versionedSubject,
    workedInDomain,
    type PulseDeclaration,
    type PulseLine,
    type PulseUsage,
    type PulseUsageConfig,
} from "./pulse-usage.js";
export {getAgentLines, getWalletLineAgents, type AgentLines, type AgentUsedLine, type WalletLineAgents} from "./agent-lines.js";
export {
    atomIsCanonicalFor,
    findAgentsInDomains,
    findAgentsWithEndpoints,
    wordsMatchingOffer,
    readLineReceipts,
    receiptHolds,
    resolveAgentAtom,
    walletControlsSubject,
    type SubjectControl,
    type AgentInDomain,
    type LineReceipt,
    type LineReceipts,
    type PaymentFacts,
} from "./agent-pulse.js";
export {
    BECAUSE_LABEL,
    BUYER_SIDE_REASONS,
    HAS_OUTCOME_LABEL,
    PAID_REASONS,
    PAYMENT_REFUSED,
    isUsageOutcome,
    budgetRefusal,
    isUsageReason,
    prepareUsageContext,
    USAGE_OUTCOMES,
    USAGE_REASONS,
    type UsageContextPlan,
    type UsageContextRefusal,
    type UsageOutcome,
    type UsageReason,
} from "./declare/usage-context.js";
export {
    KEY_NAME,
    namedInSkill,
    needKindOf,
    needKindOfReason,
    NEEDS_LABEL,
    needShapeProblem,
    PROGRAM_NAME,
    publishableNeed,
    WITH_LABEL,
    type NeedKind,
} from "./declare/line-need.js";

/**
 * Serving a tool's content and signing for having served it. Every piece of IO is injected, so this
 * holds no key and touches no network; `apps/mcp/src/content.ts` is the transport.
 */
export {
    contentIndexOf,
    serveContent,
    type CataloguedAtom,
    type ContentAnswer,
    type ContentServeConfig,
} from "./content-serve.js";

/** A skill's whole directory with one receipt over a manifest of its files (task 57). */
export {
    bundleManifest,
    bundleMatchesReceipt,
    isSafeRelativePath,
    serveSkillBundle,
    type BundleAnswer,
    type BundleFile,
    type BundleServeConfig,
} from "./content-bundle.js";

/** The facts a person reads before a skill is installed: counts and lines, never a verdict (task 61). */
export {
    REVIEW_PATTERNS,
    renderSkillPrompt,
    reviewSkill,
    type MatchedLine,
    type ReviewFile,
    type SkillPrompt,
    type SkillReview,
    type SkillReviewInput,
    type ThirdPartyFigure,
} from "./skill-review.js";

/** What a skill contains, from its own files, shown before it is installed: facts, never a verdict (task 96). */
export {
    CONTENTS_LIMITS,
    contentsFileOf,
    readSkillContents,
    type BundledPackage,
    type ContentsFile,
    type ContentsLine,
    type ContentsProgram,
    type FetchAndRunKind,
    type HiddenKind,
    type ProgramSource,
    type SkillContents,
    type SkippedFile,
} from "./skill-contents.js";
/** Keys and programs a skill needs, read from its files (task 112). */
export {isSecretName, isTestFile, keysIn, programsNeededIn, type NeededProgram, type SkillKey} from "./skill-needs.js";
/** "Before you install": a reading in the order of the questions a person asks (task 112, ADR `0182`). */
export {
    beforeInstall,
    beforeInstallSummary,
    bundledText,
    contentsLines,
    PAID_SERVICES,
    programSourceText,
    type BeforeInstall,
    type BeforeInstallInput,
    type PaidService,
} from "./before-install.js";
/** A skills install recognised in a shell command and read before it runs (task 98). */
export {
    MAX_SKILLS_READ,
    readSkillInstall,
    skillInstallOf,
    skillInstallReport,
    type InstallRead,
    type InstallReading,
    type SkillInstall,
} from "./skill-install.js";
export {readAgentContents, type AgentContents, type AgentEndpointFact, type SieveReadingRow} from "./agent-contents.js";

/** Somebody else's figures about a repository or an endpoint, dated and sourced, never scored (task 101). */
export {
    endpointFacts,
    failureIssueQuery,
    failureIssueSearchUrl,
    outsideIndex,
    repoFacts,
    repoLabelOf,
    summariseTrustIndex,
    titleNamesSkill,
    FAILURE_WORDS,
    RECENT_ISSUES,
    TRUST_INDEX_CREDIT,
    TRUST_INDEX_DATASET,
    TRUST_INDEX_LICENCE,
    TRUST_INDEX_LOOKUP,
    type FailureIssues,
    type IssueRef,
    type OutsideFact,
    type OutsideSignals,
    type RepoSignals,
    type RepoStatus,
    type SkillIssues,
    type TrustEntry,
    type TrustHost,
    type TrustIndexRow,
} from "./outside-signals.js";

export {
    contentDigest,
    contentReceiptDomain,
    contentRequestDomain,
    contentRequestTypedData,
    corroborationOf,
    contentReceiptTypedData,
    CONTENT_RECEIPT_TYPES,
    CONTENT_REQUEST_TYPES,
    receiptMatchesContent,
    recoverContentRequester,
    signContentReceipt,
    UNAUTHENTICATED,
    verifyContentReceipt,
    type ContentReceipt,
    type Corroboration,
    type ReceiptVerdict,
    type SignedContentReceipt,
    type TypedDataSigner,
} from "./receipt.js";

/**
 * The receipt an agent's node signs when it is hired — EIP-712, the agent named the way ERC-8004
 * names it, the payment as the nonce, and (v2, task 44) the one verifier it is for. `apps/sponsor`
 * and the agent pulse verify it. The node that signed it and `ReceiptEnforcer`, which verified it on
 * chain, are on the `future/hire-loop` branch since task 139.
 */
export {
    HIRE_RECEIPT_TYPES,
    HIRE_RECEIPT_V1_TYPES,
    HIRE_RECEIPT_VERSION,
    hireDigest,
    hireReceiptDomain,
    hireReceiptIsFor,
    hireReceiptMatches,
    hireReceiptTypedData,
    hireReceiptV1Domain,
    hireReceiptV1TypedData,
    signHireReceipt,
    verifyHireReceipt,
    type AnySignedHireReceipt,
    type HireReceipt,
    type HireReceiptFields,
    type HireReceiptSigner,
    type HireReceiptV1,
    type HireReceiptVerdict,
    type SignedHireReceipt,
    type SignedHireReceiptV1,
} from "./hire-receipt.js";

/**
 * The install handshake and the directory (task 39, ADR `0094` §1).
 *
 * The node is bound to its ERC-8004 token by a Sign-In with Ethereum message the token's owner
 * signs, and the node key signs too (ADR `0095`). The binding is written to Intuition as a plan,
 * and anyone re-checks it against the registry without ARP. A transfer of the token voids it. The
 * directory returns the endpoint; the call then goes agent to agent and never through ARP.
 */
export {
    asEndpointBinding,
    bindingFromDocument,
    bindingStatement,
    createHandshakeVerifier,
    DEFAULT_CHALLENGE_TTL_SECONDS,
    DEFAULT_MAX_PENDING,
    ENDPOINT_BINDING_VERSION,
    endpointBindingDocument,
    memoryChallengeStore,
    nodeAddressOf,
    normaliseEndpoint,
    parseAgentRegistry,
    validateHandshakeRequest,
    verifyEndpointBinding,
    type BindingVerdict,
    type ChallengeStore,
    type EndpointBinding,
    type HandshakeAgent,
    type HandshakeChain,
    type HandshakeChallenge,
    type HandshakeCompletion,
    type HandshakeError,
    type HandshakeRequest,
    type HandshakeResult,
    type HandshakeVerifier,
    type HandshakeVerifierOptions,
    type PendingChallenge,
} from "./handshake.js";
export {
    DEFAULT_MAX_PROOFS_PER_CLAIM,
    getAgentEndpoints,
    isSameAgent,
    type DirectoryConfig,
    type DirectorySubject,
    type EndpointProof,
    type ListedEndpoint,
} from "./directory.js";

/**
 * ARP's sponsoring service, as plans and checks (ADR `0094` §2-§3, `docs/tasks/40`): the agent's
 * one-time `approve`, the request it signs, the proof that unlocks a sponsored deposit, the limits,
 * and the deposit with the agent as `receiver`. `apps/sponsor` holds the key and sends; nothing here
 * does.
 */
export {
    DEPOSIT_APPROVAL,
    encodeApproveDeposit,
    multiVaultApproveAbi,
    planDepositApproval,
} from "./sponsor/approval.js";
export {
    signSponsorRequest,
    sponsorProofDigest,
    sponsorRequestDomain,
    sponsorRequestTypedData,
    SPONSOR_REQUEST_TYPES,
    SPONSOR_REQUEST_VERSION,
    verifySponsorRequest,
    type SignedSponsorRequest,
    type SponsorRequest,
    type SponsorRequestSigner,
    type SponsorRequestVerdict,
} from "./sponsor/request.js";
export {
    MINT_GAS_MAX_TTL_SECONDS,
    mintGasRequestTypedData,
    signMintGasRequest,
    verifyMintGasRequest,
    type MintGasRequest,
    type SignedMintGasRequest,
} from "./sponsor/mint-gas.js";
export {
    LIST_TOOL_MAX_TTL_SECONDS,
    LIST_TOOL_REQUEST_TYPES,
    listToolRequestTypedData,
    canonicalToolUrl,
    chooseRepoSpelling,
    githubRepoOf,
    planToolListing,
    signListToolRequest,
    subjectTypeOf,
    SOURCE_PREDICATE,
    verifyListToolRequest,
    type ListToolRequest,
    type ListToolRequestSigner,
    type ListToolRequestVerdict,
    type SignedListToolRequest,
    type ToolListingPlan,
} from "./sponsor/list-tool.js";
export {PIN_TOOL_TIMEOUT_MS, pinToolDocument, type PinToolAnswer} from "./sponsor/pin-tool.js";
export {
    isA2aCard,
    isMcpAnswer,
    isMcpSseAnswer,
    isX402Answer,
    manifestForm,
    MAX_MANIFEST_READS,
    MCP_REGISTRY_SCHEMA_PREFIX,
    repositoryForms,
    type HeaderLookup,
    type ToolForm,
    type ToolRefusalRule,
} from "./sponsor/tool-forms.js";
export {
    LINE_MAX_DOMAIN_LENGTH,
    LINE_MAX_TTL_SECONDS,
    LINE_REQUEST_TYPES,
    LINE_REQUEST_TYPES_V5,
    readArchivedLineRequest,
    lineRequestTypedData,
    lineRequestTypedDataJson,
    LINE_REQUEST_VERSION,
    lineTermsOf,
    isBuyerLineRequest,
    buyerSubjectLabel,
    buyerOfSubjectLabel,
    isRefusedLineRequest,
    refusedTermsOf,
    signLineRequest,
    verifyLineRequest,
    type ArchivedLineRequestV5,
    type LineRequest,
    type LineRequestSigner,
    type LineRequestTypedDataJson,
    type LineRequestOptions,
    type LineRequestVerdict,
    type SignedLineRequest,
} from "./sponsor/line.js";
export {
    CATEGORY_REQUEST_MAX_LABEL_LENGTH,
    CATEGORY_REQUEST_MAX_REASON_LENGTH,
    CATEGORY_REQUEST_TYPES,
    categoryRequestTypedData,
    signCategoryRequest,
    verifyCategoryRequest,
    type CategoryRequest as SponsorCategoryRequest,
    type CategoryRequestSigner,
    type CategoryRequestVerdict,
    type SignedCategoryRequest,
} from "./sponsor/category.js";
export {
    checkSponsorProof,
    type AgentIdentityRef,
    type AgentKeyReads,
    type PaymentReads,
    type ProofCheckContext,
    type ProofVerdict,
    type ProvenProof,
    type SponsorProof,
} from "./sponsor/proof.js";
// A revert is an answer; an unreachable chain is not. Callers that read the registry themselves
// (`apps/sponsor`'s `AgentKeyReads`) need the same line.
export {ChainUnreadableError, isContractRevert, isTransactionAbsent} from "./chain-errors.js";
export {
    ADR_0092_LIMITS,
    ANONYMOUS_LISTER,
    checkCreateLimits,
    checkDepositLimits,
    checkGasLimits,
    checkIdentityLimits,
    checkCategoryLimits,
    checkLineLimits,
    checkListToolLimits,
    checkMintGasLimits,
    spentOnDay,
    sponsoredPositions,
    utcDay,
    withdrawnBps,
    type LimitDecision,
    type SponsorLimits,
    type SponsorRecord,
} from "./sponsor/limits.js";
export {
    planSponsoredDeposit,
    SPONSORED_MIN_SHARES_BPS,
    SponsoredBelowMinDepositError,
    SponsoredTermMissingError,
    SponsoredZeroSharesError,
    type SponsoredDepositPlan,
} from "./sponsor/plan.js";

export {
    parseSkillsIndex,
    searchSkillsIndex,
    skillUrlOf,
    SKILLS_INDEX_URL,
    type IndexedSkill,
    type SkillsIndexAnswer,
    type SkillsIndexOptions,
} from "./skills-index.js";
export {isWithdrawnSource, isWithdrawnUrl, splitWithdrawn, withdrawnNotice, withdrawnSet} from "./withdrawn.js";
export {
    auditIdOf,
    auditLine,
    auditsFact,
    auditsSentence,
    flaggedAudits,
    parseSkillAudits,
    readSkillAudits,
    SKILLS_AUDIT_BASE,
    type AuditStatus,
    type SkillAudit,
    type SkillAuditRead,
} from "./skill-audits.js";
export {
    isCallable,
    RUNG_NAMES,
    sieve,
    statedEmails,
    wilsonInterval,
    type Rung,
    type SievedEndpoint,
    type SieveInput,
    type SieveResult,
} from "./sieve.js";
