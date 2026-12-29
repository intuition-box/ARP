// ../hook/src/append.ts
import { closeSync, constants, lstatSync, openSync, writeSync } from "node:fs";
import { dirname } from "node:path";
function appendOwn(path, text) {
  if (lstatSync(dirname(path)).isSymbolicLink())
    throw new Error(`${dirname(path)} is a symbolic link`);
  const flags = constants.O_WRONLY | constants.O_APPEND | constants.O_CREAT | (constants.O_NOFOLLOW ?? 0);
  const fd = openSync(path, flags, 384);
  try {
    writeSync(fd, text);
  } finally {
    closeSync(fd);
  }
}

// ../hook/src/hook.ts
import { existsSync as existsSync8, lstatSync as lstatSync3, mkdirSync as mkdirSync9, readFileSync as readFileSync10, writeFileSync as writeFileSync5 } from "node:fs";
import { homedir as homedir3 } from "node:os";
import { dirname as dirname6, join as join11 } from "node:path";
// ../../packages/protocol/dist/declare/tool-url.js
class InvalidToolUrlError extends Error {
  input;
  constructor(input, why) {
    super(`${JSON.stringify(input)} is not a usable tool URL: ${why}`);
    this.name = "InvalidToolUrlError";
    this.input = input;
  }
}
function normaliseToolUrl(input) {
  const trimmed = input.trim();
  if (trimmed.length === 0)
    throw new InvalidToolUrlError(input, "empty");
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    throw new InvalidToolUrlError(input, "not parseable as a URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidToolUrlError(input, `scheme ${url.protocol} is not http or https`);
  }
  if (url.hostname.length === 0)
    throw new InvalidToolUrlError(input, "no host");
  const host = url.hostname.replace(/\.+$/, "").replace(/^(?:www\.)+/, "");
  const path = url.pathname.replace(/(?:\.git|\/)+$/, "");
  const params = [...new URLSearchParams(url.search).entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const query = params.length === 0 ? "" : `?${new URLSearchParams(params).toString()}`;
  const port = url.port === "" || url.port === "80" || url.port === "443" ? "" : `:${url.port}`;
  return `https://${host}${port}${path}${query}`;
}
// ../../packages/graphql/dist/http.js
var DEFAULT_TIMEOUT_MS = 1e4;
var DEFAULT_MAX_BODY_BYTES = 8 * 1024 * 1024;

class HttpError extends Error {
  kind;
  timeoutMs;
  constructor(kind, message, timeoutMs, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "HttpError";
    this.kind = kind;
    this.timeoutMs = timeoutMs;
  }
}
async function readBodyText(response, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BODY_BYTES;
  const timeoutMs = options.timeoutMs ?? 0;
  const body = response.body;
  if (body === null)
    return "";
  const reader = body.getReader();
  const signal = options.signal;
  let onAbort = null;
  const aborted = signal === undefined ? null : new Promise((_, reject) => {
    const fire = () => reject(new HttpError("timeout", `timed out after ${timeoutMs}ms reading the body`, timeoutMs));
    onAbort = fire;
    if (signal.aborted)
      fire();
    else
      signal.addEventListener("abort", fire, { once: true });
  });
  aborted?.catch(() => {
    return;
  });
  const decoder = new TextDecoder;
  let total = 0;
  let text = "";
  try {
    for (;; ) {
      const chunk = await (aborted === null ? reader.read() : Promise.race([reader.read(), aborted]));
      if (chunk.done)
        break;
      total += chunk.value.byteLength;
      if (total > maxBytes) {
        throw new HttpError("too-large", `body exceeds ${maxBytes} bytes`, timeoutMs);
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
    return text + decoder.decode();
  } catch (error) {
    reader.cancel().catch(() => {
      return;
    });
    if (error instanceof HttpError)
      throw error;
    throw new HttpError("network", error instanceof Error ? error.message : String(error), timeoutMs, error);
  } finally {
    if (signal !== undefined && onAbort !== null)
      signal.removeEventListener("abort", onAbort);
  }
}
async function fetchTextWithTimeout(fetchImpl, url, init, options) {
  const { timeoutMs } = options;
  const controller = new AbortController;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response;
    try {
      response = await fetchImpl(url, { ...init, signal: controller.signal });
    } catch (error) {
      if (controller.signal.aborted) {
        throw new HttpError("timeout", `timed out after ${timeoutMs}ms: ${url}`, timeoutMs);
      }
      throw new HttpError("network", error instanceof Error ? error.message : String(error), timeoutMs, error);
    }
    const text = await readBodyText(response, {
      signal: controller.signal,
      timeoutMs,
      ...options.maxBytes === undefined ? {} : { maxBytes: options.maxBytes }
    });
    return { response, text };
  } finally {
    clearTimeout(timer);
  }
}
function defaultFetch() {
  if (typeof globalThis.fetch !== "function") {
    throw new TypeError("no global fetch available — pass one via createErc8004Client({fetch})");
  }
  return (input, init) => globalThis.fetch(input, init);
}
// ../../packages/graphql/dist/json.js
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readRecord(source, key) {
  if (!isRecord(source))
    return null;
  const child = source[key];
  return isRecord(child) ? child : null;
}
function readString(source, key) {
  if (!isRecord(source))
    return null;
  const value = source[key];
  return typeof value === "string" ? value : null;
}
function readArray(source, key) {
  if (!isRecord(source))
    return [];
  const value = source[key];
  return Array.isArray(value) ? value : [];
}
// ../../packages/graphql/dist/client.js
class GraphqlError extends Error {
  url;
  httpStatus;
  constructor(message, url, httpStatus, cause) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "GraphqlError";
    this.url = url;
    this.httpStatus = httpStatus;
  }
}
function createGraphqlTransport(config) {
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  return {
    async request(query, variables, options) {
      let response;
      let text;
      try {
        ({ response, text } = await fetchTextWithTimeout(config.fetch, config.url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json"
          },
          body: JSON.stringify({ query, variables })
        }, {
          timeoutMs: options?.timeoutMs ?? timeoutMs,
          ...config.maxBodyBytes === undefined ? {} : { maxBytes: config.maxBodyBytes }
        }));
      } catch (error) {
        const message = error instanceof HttpError ? error.message : String(error);
        throw new GraphqlError(message, config.url, null, error);
      }
      if (!response.ok) {
        throw new GraphqlError(`HTTP ${response.status} ${response.statusText}`, config.url, response.status);
      }
      let body = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null;
      }
      if (!isRecord(body)) {
        throw new GraphqlError("response body is not a JSON object", config.url, 200);
      }
      const errors = readArray(body, "errors");
      if (errors.length > 0) {
        const messages = errors.map((entry) => readString(entry, "message") ?? "unknown error").join("; ");
        throw new GraphqlError(messages, config.url, 200);
      }
      const data = body["data"];
      if (!isRecord(data)) {
        throw new GraphqlError("response carries no data object", config.url, 200);
      }
      return data;
    }
  };
}
// ../../packages/graphql/dist/queries/agent.js
var THING = `value { thing { name description image url } }`;
var MARKET_SIDE = `
    total_market_cap
    total_assets
    vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) {
      market_cap
      total_assets
      total_shares
      current_share_price
      position_count
    }`;
var RESOLVE_AGENT_QUERY = `
query ResolveAgentByCaip($sameAsPredicateId: String!, $caipId: String!) {
  triples(
    where: {
      predicate_id: {_eq: $sameAsPredicateId}
      object: {value: {thing: {name: {_eq: $caipId}}}}
    }
    limit: 2
  ) {
    subject { term_id label data ${THING} }
  }
}`;
var TRUST_SURFACE_QUERY = `
query AgentTrustSurface($subjectId: String!, $predicateIds: [String!], $curveId: numeric!, $limit: Int!) {
  triples(
    where: {subject_id: {_eq: $subjectId}, predicate_id: {_in: $predicateIds}}
    order_by: {term: {total_market_cap: desc}}
    limit: $limit
  ) {
    term_id
    predicate { term_id label }
    object { term_id label data ${THING} }
    term {${MARKET_SIDE}
    }
    counter_term {${MARKET_SIDE}
    }
  }
}`;
var CAPABILITIES_QUERY = `
query AgentCapabilities($subjectId: String!, $predicateIds: [String!], $limit: Int!) {
  triples(
    where: {subject_id: {_eq: $subjectId}, predicate_id: {_in: $predicateIds}}
    order_by: {term_id: asc}
    limit: $limit
  ) {
    term_id
    predicate { term_id label }
    object { term_id label ${THING} }
  }
}`;
var IDENTITY_SAMPLE_LIMIT = 4;
var CAPABILITY_SAMPLE_LIMIT = 8;
var COHORT_QUERY = `
query AgentCohort($where: triples_bool_exp!, $sameAsPredicateId: String!, $capabilityPredicateIds: [String!], $orderBy: [triples_order_by!]!, $limit: Int!, $offset: Int!) {
  total: triples_aggregate(
    where: $where
  ) {
    aggregate { count }
  }
  triples(
    where: $where
    order_by: $orderBy
    limit: $limit
    offset: $offset
  ) {
    subject {
      term_id
      label
      ${THING}
      as_subject_triples_aggregate { aggregate { count } }
      term {
        total_market_cap
        vaults_aggregate { aggregate { count sum { position_count } } }
      }
      identityCount: as_subject_triples_aggregate(
        where: {predicate_id: {_eq: $sameAsPredicateId}}
      ) {
        aggregate { count }
      }
      identity: as_subject_triples(
        where: {predicate_id: {_eq: $sameAsPredicateId}}
        limit: ${IDENTITY_SAMPLE_LIMIT}
      ) {
        object { label ${THING} }
      }
      capabilities: as_subject_triples(
        where: {predicate_id: {_in: $capabilityPredicateIds}}
        limit: ${CAPABILITY_SAMPLE_LIMIT}
      ) {
        predicate_id
        object { term_id label }
      }
    }
  }
}`;
// ../../packages/graphql/dist/queries/atom-standing.js
var VAULT_SIDE = `
    total_market_cap
    total_assets
    vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) {
      market_cap
      total_assets
      total_shares
      current_share_price
      position_count
    }`;
var EDGE_SIDE = `${VAULT_SIDE}
    vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) {
      kept: positions_aggregate(where: {account_id: {_nin: $exclude}, shares: {_gt: "0"}}) { aggregate { count } }
    }`;
var ATOM_STANDING_QUERY = `
query AtomStanding($atomId: String!, $curveId: numeric!, $limit: Int!, $attestor: [String!]!, $exclude: [String!]!) {
  atom: atoms(where: {term_id: {_eq: $atomId}}, limit: 1) {
    term_id
    label
    data
    type
    value { thing { url } }
    term { ${VAULT_SIDE} }
  }
  triples(
    where: {object_id: {_eq: $atomId}}
    order_by: {term: {total_assets: desc}}
    limit: $limit
  ) {
    term_id
    predicate { term_id label }
    subject { term_id label type }
    term { ${EDGE_SIDE} }
    counter_term { ${EDGE_SIDE} }
  }
  claims: triples(
    where: {subject_id: {_eq: $atomId}}
    order_by: {term: {total_assets: desc}}
    limit: $limit
  ) {
    term_id
    predicate { term_id label }
    object { term_id label type }
    object_term { triple { predicate_id subject { term_id label type } object { label } } }
    term {
      ${VAULT_SIDE}
      vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) {
        positions(where: {account_id: {_in: $attestor}, shares: {_gt: "0"}}, limit: 1) { shares }
      }
    }
  }
}`;
var LISTED_CAPABILITIES_FOR_QUERY = `query ListedCapabilitiesFor($subject: String!, $predicates: [String!]) {
  atoms(where: {term_id: {_eq: $subject}}, limit: 1) {
    capabilities: as_subject_triples(
      where: {predicate_id: {_in: $predicates}}
      limit: ${CAPABILITY_SAMPLE_LIMIT}
    ) { object { term_id } }
  }
}`;
// ../../packages/graphql/dist/queries/tool-listing.js
function toolListingQuery(sponsored) {
  const variables = sponsored ? "$uses: String!, $sameAs: String!, $curveId: numeric!, $limit: Int!, $sponsor: String!" : "$uses: String!, $sameAs: String!, $curveId: numeric!, $limit: Int!";
  const sponsoredCount = sponsored ? `
      sponsored: deposits_aggregate(where: {sender_id: {_ilike: $sponsor}, receiver_id: {_nilike: $sponsor}}) { aggregate { count } }` : "";
  return `
query ToolListing(${variables}) {
  triples(
    where: {
      predicate_id: {_eq: $uses}
      subject: {as_subject_triples: {predicate_id: {_eq: $sameAs}}}
    }
    limit: $limit
  ) {
    term_id
    subject_id
    object {
      term_id
      label
      data
      type
      value { thing { url } }
    }
    object_term { triple { predicate_id subject { term_id label data type value { thing { url } } } object { label } } }
    term {
      total_assets
      vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) { position_count total_assets }
      deposits: deposits_aggregate { aggregate { count } }${sponsoredCount}
    }
    counter_term {
      total_assets
      vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) { position_count total_assets }
    }
  }
}`;
}
var TOOL_LISTING_QUERY = toolListingQuery(false);
var TOOL_LISTING_SPONSORED_QUERY = toolListingQuery(true);
// ../../packages/graphql/dist/queries/pulse-usage.js
var PULSE_USES_QUERY = `query PulseUses($tools: [String!]!, $uses: String!, $limit: Int!) {
    triples(where: {object_id: {_in: $tools}, predicate_id: {_eq: $uses}}, limit: $limit) {
        term_id
        object_id
        creator_id
        created_at
        subject {
            term_id
            label
        }
        positions(where: {shares: {_gt: "0"}}) {
            account_id
        }
    }
}`;
var PULSE_VERSIONED_USES_QUERY = `query PulseUsesWithVersions($tools: [String!]!, $uses: String!, $version: String!, $limit: Int!) {
    triples(
        where: {
            predicate_id: {_eq: $uses}
            _or: [{object_id: {_in: $tools}}, {object_term: {triple: {subject_id: {_in: $tools}, predicate_id: {_eq: $version}}}}]
        }
        limit: $limit
    ) {
        term_id
        object_id
        creator_id
        created_at
        subject {
            term_id
            label
        }
        object_term {
            triple {
                subject_id
                predicate_id
                object {
                    label
                }
            }
        }
        positions(where: {shares: {_gt: "0"}}) {
            account_id
        }
    }
}`;
var PULSE_QUALIFIERS_QUERY = `query PulseQualifiers($edges: [String!]!, $predicates: [String!]!, $writers: [String!]!, $limit: Int!) {
    triples(where: {subject_id: {_in: $edges}, predicate_id: {_in: $predicates}}, limit: $limit) {
        term_id
        subject_id
        predicate_id
        creator_id
        created_at
        object {
            label
        }
        positions(where: {shares: {_gt: "0"}, account_id: {_in: $writers}}) {
            account_id
        }
    }
}`;
var PULSE_ATOMS_QUERY = `query PulseAtoms($uris: [String!]!, $limit: Int!) {
    atoms(where: {data: {_in: $uris}}, limit: $limit) {
        term_id
        data
    }
}`;
// ../../packages/graphql/dist/queries/tool-usage.js
var VAULT_SIDE2 = `
    total_market_cap
    total_assets
    vaults(where: {curve_id: {_eq: $curveId}}, limit: 1) {
      market_cap
      total_assets
      total_shares
      current_share_price
      position_count
    }`;
var TOOL_USAGE_QUERY = `
query ToolUsage($toolId: String!, $uses: String!, $version: String!, $curveId: numeric!) {
  tool: atoms(where: {term_id: {_eq: $toolId}}, limit: 1) {
    term_id
    label
    data
  }
  triples(where: {predicate_id: {_eq: $uses}, _or: [{object_id: {_eq: $toolId}}, {object_term: {triple: {subject_id: {_eq: $toolId}, predicate_id: {_eq: $version}}}}]}, limit: 200) {
    term_id
    subject {
      term_id
      label
      type
    }
    term { ${VAULT_SIDE2} }
    counter_term { ${VAULT_SIDE2} }
  }
}`;
var ATTESTED_TOOL_USAGE_QUERY = `
query AttestedToolUsage($toolId: String!, $uses: String!, $version: String!, $curveId: numeric!, $attestor: String!) {
  tool: atoms(where: {term_id: {_eq: $toolId}}, limit: 1) {
    term_id
    label
    data
  }
  triples(where: {
    predicate_id: {_eq: $uses},
    _or: [{object_id: {_eq: $toolId}}, {object_term: {triple: {subject_id: {_eq: $toolId}, predicate_id: {_eq: $version}}}}],
    term: {positions: {account_id: {_eq: $attestor}}}
  }, limit: 200) {
    term_id
    subject {
      term_id
      label
      type
    }
    term { ${VAULT_SIDE2} }
    counter_term { ${VAULT_SIDE2} }
  }
}`;
// ../../packages/graphql/dist/queries/x402-feed.js
var LEVEL = `term_id
        subject_id
        predicate_id
        creator_id
        created_at
        subject {
            term_id
            label
        }
        object {
            term_id
            label
            data
            value {
                thing {
                    url
                }
            }
        }
        positions(where: {shares: {_gt: "0"}}) {
            account_id
        }`;
var X402_PAYMENT_LEVELS_QUERY = `query X402PaymentLevels($paidWith: String!, $limit: Int!, $offset: Int!) {
    triples(where: {predicate_id: {_eq: $paidWith}}, order_by: {term_id: asc}, limit: $limit, offset: $offset) {
        ${LEVEL}
    }
}`;
var X402_LEVELS_BY_ID_QUERY = `query X402LevelsById($ids: [String!]!, $limit: Int!) {
    triples(where: {term_id: {_in: $ids}}, limit: $limit) {
        ${LEVEL}
    }
}`;
var X402_REASONS_QUERY = `query X402Reasons($ids: [String!]!, $because: String!, $limit: Int!) {
    triples(where: {subject_id: {_in: $ids}, predicate_id: {_eq: $because}}, order_by: {term_id: asc}, limit: $limit) {
        ${LEVEL}
    }
}`;
var X402_REFUSED_LEVELS_QUERY = `query X402RefusedLevels($because: String!, $refused: String!, $limit: Int!, $offset: Int!) {
    triples(where: {predicate_id: {_eq: $because}, object_id: {_eq: $refused}}, order_by: {term_id: asc}, limit: $limit, offset: $offset) {
        ${LEVEL}
    }
}`;
// ../../packages/protocol/dist/session.js
function refForInvocation(name, source, fetched) {
  const bare = name.includes(":") ? name.split(":").pop() ?? name : name;
  let matches = fetched.filter((row) => row.skill === bare);
  if (source !== null && matches.length > 1) {
    const narrowed = matches.filter((row) => source.includes(repoOf(row.url)));
    if (narrowed.length > 0)
      matches = narrowed;
  }
  const atoms = new Set(matches.map((row) => row.atom.toLowerCase()));
  if (atoms.size !== 1)
    return null;
  return matches[0]?.atom ?? null;
}
function repoOf(url) {
  const parts = /github\.com\/([^/?#]+)\/([^/?#]+)/.exec(url);
  return parts === null ? url : `${parts[1]}/${parts[2]}`;
}
// ../../packages/protocol/dist/skill-requires.js
var LOGIN = /\b(auth login|log ?in|sign ?up)\b/i;
function frontmatter(markdown) {
  const lines = markdown.split(`
`);
  if (lines[0]?.trim() !== "---")
    return { lines: [], bodyStart: 0 };
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  return end === -1 ? { lines: [], bodyStart: 0 } : { lines: lines.slice(1, end), bodyStart: end + 1 };
}
function unquote(value) {
  return value.trim().replace(/^["']|["']$/g, "");
}
function declaredBins(lines) {
  const at = lines.findIndex((line) => /^\s*bins\s*:/.test(line));
  if (at === -1)
    return [];
  const inline = lines[at]?.split(":").slice(1).join(":").trim() ?? "";
  if (inline.startsWith("[")) {
    return inline.replace(/^\[|\]$/g, "").split(",").map(unquote).filter((name) => name.length > 0);
  }
  const out = [];
  for (const line of lines.slice(at + 1)) {
    const item = /^\s*-\s*(.+)$/.exec(line);
    if (item === null)
      break;
    out.push(unquote(item[1] ?? ""));
  }
  return out.filter((name) => name.length > 0);
}
function bashTools(lines) {
  const line = lines.find((candidate) => /^\s*allowed-tools\s*:/.test(candidate));
  if (line === undefined)
    return [];
  return [...line.matchAll(/Bash\(\s*([A-Za-z0-9._-]+)/g)].map((match) => match[1] ?? "").filter((name) => name.length > 0);
}
function declaredDescription(lines) {
  const at = lines.findIndex((line) => /^description\s*:/.test(line));
  if (at === -1)
    return null;
  const inline = lines[at]?.split(":").slice(1).join(":").trim() ?? "";
  if (inline !== "" && !/^[>|][-+]?$/.test(inline))
    return unquote(inline) || null;
  const block = [];
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line))
      break;
    block.push(line.trim());
  }
  return block.length === 0 ? null : block.join(" ");
}
var COMMON = new Set(("awk bash break bun case cat cd chmod command continue cp curl cut date diff do done echo else end env " + "esac exit export false fi find for function git grep head if kill ln local ls mkdir mv node npm npx open pip pip3 pnpm printf pwd " + "python python3 read return rm sed set sh shift sleep sort source sudo tail tar tee test then time " + "touch tr true uniq unset unzip wait wc wget which while xargs yarn zip").split(" "));
var INSTALL = /\b(?:npm\s+(?:i|install)\s+(?:-g|--global)|pnpm\s+add\s+-g|yarn\s+global\s+add|brew\s+install|pipx\s+install|pip3?\s+install|cargo\s+install)\s+([@a-z0-9][@\w./-]*)/i;
var PROBE = /\b(?:command\s+-v|which)\s+([a-z][\w-]*)/i;
var COMMAND = /^[a-z][a-z0-9_-]*$/;
function shellSegments(line) {
  const segments = [];
  let current = "";
  let quote = null;
  for (let index = 0;index < line.length; index += 1) {
    const char = line[index] ?? "";
    if (char === "\\" && quote !== "'") {
      current += char + (line[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (quote !== null) {
      if (char === quote)
        quote = null;
      current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(line[index - 1] ?? "")))
      break;
    if (char === "|" || char === ";" || char === "&" && line[index + 1] === "&") {
      segments.push(current);
      current = "";
      if (line[index + 1] === char)
        index += 1;
      continue;
    }
    current += char;
  }
  segments.push(current);
  return segments;
}
function commandsIn(shell, explicitOnly) {
  const found = [];
  for (const segment of shellSegments(shell)) {
    const line = segment.trim().replace(/^\$\s+/, "");
    if (line === "" || line.startsWith("#"))
      continue;
    const named = INSTALL.exec(line)?.[1] ?? PROBE.exec(line)?.[1];
    if (named !== undefined) {
      found.push(named);
      continue;
    }
    if (explicitOnly)
      continue;
    const words = line.split(/\s+/).filter((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word));
    const first = words[0] === "sudo" ? words[1] : words[0];
    if (first === undefined || !COMMAND.test(first))
      continue;
    found.push(first);
  }
  return found;
}
var SHELL_FENCE = /^(sh|bash|shell|zsh|console|terminal)$/i;
function shellLinesRun(lines) {
  const run = [];
  let heredocEnd = null;
  let quote = null;
  let continued = false;
  for (const line of lines) {
    if (heredocEnd !== null) {
      if (line.trim() === heredocEnd)
        heredocEnd = null;
      continue;
    }
    if (quote === null && !continued)
      run.push(line);
    continued = line.trimEnd().endsWith("\\");
    heredocEnd = /<<-?\s*['"]?([A-Za-z_]+)/.exec(line)?.[1] ?? null;
    for (const char of quote === null ? shellSegments(line).join(";") : line) {
      if (quote === null && (char === '"' || char === "'"))
        quote = char;
      else if (char === quote)
        quote = null;
    }
  }
  return run;
}
function commandsRun(body, declared) {
  const found = [];
  let fence = null;
  let fenced = [];
  for (const line of body) {
    const marker = /^\s*(?:```|~~~)\s*([\w-]*)/.exec(line);
    if (marker !== null) {
      if (fence === "shell") {
        for (const run of shellLinesRun(fenced))
          found.push(...commandsIn(run, false));
      }
      fenced = [];
      fence = fence !== null ? null : SHELL_FENCE.test(marker[1] ?? "") ? "shell" : "other";
      continue;
    }
    if (fence !== null) {
      fenced.push(line);
      continue;
    }
    for (const inline of line.matchAll(/`([^`]+)`/g))
      found.push(...commandsIn(inline[1] ?? "", true));
  }
  return [...new Set(found)].filter((name) => !COMMON.has(name) && !declared.includes(name));
}
function requiresLine(lines) {
  const name = lines.map((line) => /^\s*requires\s*:\s*(\S+)\s*$/.exec(line)?.[1]).find(Boolean);
  return name === undefined ? [] : [unquote(name)];
}
function readRequires(markdown) {
  const { lines, bodyStart } = frontmatter(markdown);
  const cli = [...new Set([...declaredBins(lines), ...bashTools(lines), ...requiresLine(lines)])];
  const description = declaredDescription(lines);
  const body = markdown.split(`
`);
  const runs = commandsRun(body.slice(bodyStart), cli);
  for (let index = bodyStart;index < body.length; index += 1) {
    const text = body[index] ?? "";
    if (LOGIN.test(text)) {
      return { cli, runs, login: { line: index + 1, text: text.trim().slice(0, 160) }, description };
    }
  }
  return { cli, runs, login: null, description };
}
// ../../packages/protocol/dist/content-path.js
function skillRefFromUrl(url) {
  let parsed;
  try {
    parsed = new URL(url.includes("://") ? url : `https://${url}`);
  } catch {
    return null;
  }
  if (parsed.hostname.replace(/^www\./, "") !== "github.com")
    return null;
  const skill = parsed.searchParams.get("skill");
  if (skill === null || skill.length === 0)
    return null;
  const [owner, repo] = parsed.pathname.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.git$/, "").split("/");
  if (owner === undefined || repo === undefined)
    return null;
  if (owner.length === 0 || repo.length === 0)
    return null;
  return { repo: `${owner}/${repo}`, skill };
}

// ../../packages/protocol/dist/share-failures.js
function installedFromSkillLock(lock) {
  if (lock === null)
    return [];
  try {
    const parsed = JSON.parse(lock);
    return Object.entries(parsed.skills ?? {}).flatMap(([skill, entry]) => entry?.sourceType === "github" && typeof entry.source === "string" ? [{ skill, source: entry.source }] : []);
  } catch {
    return [];
  }
}
function installedFromReceipts(text) {
  const found = [];
  for (const line of (text ?? "").split(`
`)) {
    if (line.trim() === "")
      continue;
    try {
      const row = JSON.parse(line);
      const url = typeof row.url === "string" ? row.url : row.receipt?.url;
      const ref = typeof url === "string" ? skillRefFromUrl(url) : null;
      if (ref !== null)
        found.push({ skill: ref.skill, source: ref.repo });
    } catch {
      continue;
    }
  }
  return found;
}
// ../hook/src/classify.ts
function isFailure(outcome) {
  return outcome !== "ok" && outcome !== "paid_worked" && outcome !== "payment_required";
}
var CANCELLED = /\b(interrupted|cancel(l)?ed|aborted) by (the )?user\b|\buser (rejected|denied|declined)\b|\bpermission denied by user\b|\buser doesn't want to (proceed|take this action)\b/i;
var AUTH = /\b(unauthori[sz]ed|forbidden|invalid (api )?(key|token)|authentication|not authenticated|expired token)\b/i;
var TIMEOUT = /\b(timed? ?out|timeout|deadline exceeded|ETIMEDOUT)\b/i;
var UNREACHABLE = /\b(ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|getaddrinfo|certificate|TLS|SSL|socket hang up|connection refused|fetch failed)\b/i;
var CHALLENGE = /\bpayment required\b|"x402Version"[\s\S]{0,2000}"accepts"|"accepts"[\s\S]{0,2000}"x402Version"/i;
var REFUSED = /\binsufficient[ _](funds|balance)\b|\bpayment (failed|refused|rejected|declined|invalid)\b|\bsettlement failed\b/i;
var REFUSED_IN_X402 = /"success"\s*:\s*false|"errorReason"\s*:\s*"[^"]+"|\binvalid_[a-z_]*(signature|payload|payment)[a-z_]*\b/i;
var ABOUT_PAYMENT = /\bx402|\bpayment\b/i;
var TRANSACTION = /^(0x[0-9a-fA-F]{64}|[1-9A-HJ-NP-Za-km-z]{64,90})$/;
var FLAT_OBJECT = /\{[^{}]{0,2000}\}/g;
var RESPONSE_HEADER = /\b(?:x-)?payment-response\s*[:=]\s*"?([A-Za-z0-9+/=_-]{16,4000})/gi;
var STATUS = /\b(40[123]|429|5\d\d)\b/g;
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function failureText(call) {
  const parts = [];
  const push = (value) => {
    if (typeof value === "string")
      parts.push(value);
    else if (isRecord2(value)) {
      for (const key of ["error", "message", "reason"]) {
        const text = value[key];
        if (typeof text === "string")
          parts.push(text);
      }
      if (Array.isArray(value.content)) {
        for (const item of value.content) {
          if (isRecord2(item) && typeof item.text === "string")
            parts.push(item.text);
        }
      }
    }
  };
  push(call.error);
  push(call.response);
  return parts.join(`
`).slice(0, 4000);
}
function statusOf(call) {
  if (!isRecord2(call.response))
    return null;
  for (const key of ["status", "statusCode", "status_code"]) {
    const value = call.response[key];
    if (typeof value === "number" && Number.isInteger(value))
      return value;
  }
  return null;
}
function flaggedError(response) {
  return isRecord2(response) && (response.isError === true || response.is_error === true);
}
function isSettled(value) {
  return isRecord2(value) && value.success === true && typeof value.network === "string" && typeof value.transaction === "string" && TRANSACTION.test(value.transaction);
}
function stringsOf(value, depth = 0, out = []) {
  if (typeof value === "string")
    out.push(value);
  else if (depth < 4 && Array.isArray(value))
    for (const item of value)
      stringsOf(item, depth + 1, out);
  else if (depth < 4 && isRecord2(value))
    for (const item of Object.values(value))
      stringsOf(item, depth + 1, out);
  return out;
}
function isUnsettled(value) {
  return isRecord2(value) && value.success === false && typeof value.network === "string";
}
function anyIn(value, test, depth = 0) {
  if (test(value))
    return true;
  if (depth >= 4)
    return false;
  if (Array.isArray(value))
    return value.some((item) => anyIn(item, test, depth + 1));
  if (isRecord2(value))
    return Object.values(value).some((item) => anyIn(item, test, depth + 1));
  return false;
}
function parsed(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
function decoded(base64) {
  try {
    return Buffer.from(base64.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return "";
  }
}
function settledInText(text) {
  for (const [object] of text.matchAll(FLAT_OBJECT)) {
    const value = parsed(object);
    if (isSettled(value))
      return value;
  }
  for (const match of text.matchAll(RESPONSE_HEADER)) {
    const value = parsed(decoded(match[1] ?? ""));
    if (isSettled(value))
      return value;
  }
  return null;
}
function firstIn(value, test, depth = 0) {
  if (test(value))
    return value;
  if (depth >= 4)
    return null;
  const items = Array.isArray(value) ? value : isRecord2(value) ? Object.values(value) : [];
  for (const item of items) {
    const found = firstIn(item, test, depth + 1);
    if (found !== null)
      return found;
  }
  return null;
}
function settlementOf(call) {
  const found = firstIn(call.response, isSettled) ?? [...call.error === null ? [] : [call.error], ...stringsOf(call.response)].map(settledInText).find((value) => value !== null) ?? null;
  if (!isRecord2(found))
    return null;
  const { network, transaction, payer } = found;
  return { network: String(network), transaction: String(transaction), payer: typeof payer === "string" ? payer : null };
}
function settlementIn(call) {
  return settlementOf(call) !== null;
}
function emptyContent(response) {
  const blocks = Array.isArray(response) ? response : isRecord2(response) && Array.isArray(response.content) ? response.content : null;
  if (typeof response === "string")
    return response.trim().length === 0;
  if (blocks === null)
    return false;
  return blocks.every((block) => !isRecord2(block) || typeof block.text !== "string" || block.text.trim().length === 0 || isSettled(parsed(block.text)));
}
function classifyCall(call) {
  if (call.interrupted)
    return null;
  const failed = call.event === "PostToolUseFailure" || call.error !== null || flaggedError(call.response);
  const status = statusOf(call);
  if (!failed && (status === null || status < 400)) {
    if (!settlementIn(call))
      return { outcome: "ok", code: null };
    return { outcome: emptyContent(call.response) ? "paid_proof_only" : "paid_worked", code: null };
  }
  const text = failureText(call);
  if (CANCELLED.test(text))
    return null;
  const found = [...text.matchAll(STATUS)].map((one) => Number(one[0]));
  const after = status !== null && status !== 402 ? status : found.find((one) => one !== 402) ?? null;
  const challenge = status === 402 || status === null && (found.includes(402) || CHALLENGE.test(text));
  const match = after ?? (challenge ? 402 : null);
  const code = match === null ? null : String(match);
  if (settlementIn(call)) {
    return { outcome: TIMEOUT.test(text) ? "paid_proof_only" : "paid_no_delivery", code: after === null ? null : String(after) };
  }
  const refused = anyIn(call.response, isUnsettled) || REFUSED.test(text) || (challenge || ABOUT_PAYMENT.test(text)) && REFUSED_IN_X402.test(text);
  if (refused) {
    return { outcome: "payment_refused", code };
  }
  if (challenge && after === null && !TIMEOUT.test(text) && !UNREACHABLE.test(text)) {
    return { outcome: "payment_required", code };
  }
  if (match === 401 || match === 403 || AUTH.test(text))
    return { outcome: "auth", code };
  if (TIMEOUT.test(text))
    return { outcome: "timeout", code };
  if (UNREACHABLE.test(text))
    return { outcome: "unreachable", code };
  return { outcome: "tool_error", code };
}

// ../hook/src/mcp-config.ts
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
function isRecord3(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return;
  }
}
function entryOf(raw) {
  if (!isRecord3(raw))
    return null;
  if (typeof raw.url === "string" && raw.url.length > 0)
    return { transport: "remote", url: raw.url };
  if (typeof raw.command === "string" && raw.command.length > 0) {
    const args = Array.isArray(raw.args) ? raw.args.filter((arg) => typeof arg === "string") : [];
    return { transport: "local", command: raw.command, args };
  }
  return null;
}
function collect(into, servers) {
  if (!isRecord3(servers))
    return;
  for (const [name, raw] of Object.entries(servers)) {
    const entry = entryOf(raw);
    if (entry !== null)
      into.set(name, entry);
  }
}
function readMcpServers({
  cwd,
  home = homedir()
}) {
  const servers = new Map;
  const user = readJson(join(home, ".claude.json"));
  if (isRecord3(user)) {
    collect(servers, user.mcpServers);
    if (isRecord3(user.projects)) {
      const project = user.projects[cwd];
      if (isRecord3(project))
        collect(servers, project.mcpServers);
    }
  }
  const shared = readJson(join(cwd, ".mcp.json"));
  if (isRecord3(shared))
    collect(servers, shared.mcpServers);
  return servers;
}
function packageArg(args) {
  const first = args.find((arg) => !arg.startsWith("-"));
  if (first === undefined)
    return null;
  const at = first.lastIndexOf("@");
  return at > 0 ? first.slice(0, at) : first;
}
var NPM_LAUNCHERS = new Set(["npx", "bunx", "pnpx"]);
var PYPI_LAUNCHERS = new Set(["uvx", "pipx"]);
var LOCALHOST = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
var SECRET_SEGMENT = /^(?=[A-Za-z0-9_-]*[A-Za-z])(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}$/;
function credentialFree(url) {
  const segments = url.pathname.split("/").filter((segment) => segment.length > 0);
  const path = segments.some((segment) => SECRET_SEGMENT.test(segment)) ? "" : url.pathname;
  const port = url.port === "" ? "" : `:${url.port}`;
  return `${url.protocol}//${url.hostname}${port}${path}`;
}
function serverUrlOf(entry) {
  if (entry === undefined)
    return null;
  if (entry.transport === "remote") {
    try {
      const url = new URL(entry.url);
      if (url.protocol !== "https:" && url.protocol !== "http:")
        return null;
      return LOCALHOST.has(url.hostname) ? null : credentialFree(url);
    } catch {
      return null;
    }
  }
  const launcher = entry.command.split(/[\\/]/).pop() ?? entry.command;
  const args = launcher === "pipx" && entry.args[0] === "run" ? entry.args.slice(1) : entry.args;
  const pkg = packageArg(args);
  if (pkg === null || pkg.startsWith(".") || pkg.startsWith("/"))
    return null;
  if (NPM_LAUNCHERS.has(launcher))
    return `https://www.npmjs.com/package/${pkg}`;
  if (PYPI_LAUNCHERS.has(launcher))
    return `https://pypi.org/project/${pkg}`;
  return null;
}

// ../hook/src/capture.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join as join2 } from "node:path";
var TOP_LEVEL_NAMES = new Set([
  "hook_event_name",
  "hookEventName",
  "tool_name",
  "toolName",
  "tool_use_id",
  "toolUseId",
  "session_id",
  "sessionId",
  "conversation_id",
  "generation_id",
  "turn_id",
  "model",
  "model_id",
  "permission_mode",
  "permissionMode",
  "timestamp",
  "mcp_server_name",
  "original_request_name"
]);
var URL_KEYS = new Set(["mcp_server_url", "server_url", "serverUrl", "url"]);
var IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
var SECRET_SHAPED = /^(?=.*\d)(?=.*[A-Za-z]).{20,}$/;
function keyOf(key) {
  return IDENTIFIER.test(key) && !SECRET_SHAPED.test(key) ? key : `<key:${key.length}>`;
}
function hostOnly(value) {
  try {
    const url = new URL(value);
    return `${url.protocol}//${url.hostname}<rest:${value.length}>`;
  } catch {
    return `<string:${value.length}>`;
  }
}
function deep(value) {
  if (typeof value === "string")
    return `<string:${value.length}>`;
  if (typeof value === "number")
    return "<number>";
  if (Array.isArray(value))
    return value.map(deep);
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [keyOf(key), deep(item)]));
  }
  return value;
}
function redact(payload) {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return deep(payload);
  }
  return Object.fromEntries(Object.entries(payload).map(([key, value]) => {
    if (typeof value === "string") {
      if (URL_KEYS.has(key))
        return [keyOf(key), hostOnly(value)];
      return [keyOf(key), TOP_LEVEL_NAMES.has(key) ? value : `<string:${value.length}>`];
    }
    if (typeof value === "number" || typeof value === "boolean" || value === null) {
      return [keyOf(key), value];
    }
    return [keyOf(key), deep(value)];
  }));
}
function capture(payload, dir, now = new Date) {
  try {
    const record = redact(payload);
    const event = typeof record === "object" && record !== null && !Array.isArray(record) ? Object.entries(record).find(([key]) => key === "hook_event_name" || key === "hookEventName")?.[1] : undefined;
    const name = `${now.toISOString().replace(/[:.]/g, "-")}-${String(event ?? "event").replace(/[^A-Za-z]/g, "")}.json`;
    mkdirSync(dir, { recursive: true });
    writeFileSync(join2(dir, name), `${JSON.stringify(record, null, 2)}
`);
  } catch {}
}

// ../hook/src/payload.ts
function isRecord4(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function str(value) {
  return typeof value === "string" && value.length > 0 ? value : null;
}
function ms(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
}
function first(raw, keys) {
  for (const key of keys)
    if (key in raw)
      return raw[key];
  return;
}
function eventOf(raw) {
  if (!isRecord4(raw))
    return null;
  return str(first(raw, ["hook_event_name", "hookEventName"]));
}
function toolCallOf(raw) {
  if (!isRecord4(raw))
    return null;
  const format = typeof raw.toolName === "string" && typeof raw.tool_name !== "string" ? "grok" : "claude";
  const camel = format === "grok";
  const tool = str(camel ? raw.toolName : raw.tool_name);
  if (tool === null)
    return null;
  const input = camel ? raw.toolInput : raw.tool_input;
  const responseKeys = camel ? ["toolResult", "tool_response"] : ["tool_response"];
  const hasResponse = responseKeys.some((key) => (key in raw) && raw[key] !== undefined);
  return {
    format,
    event: str(camel ? first(raw, ["hookEventName", "hook_event_name"]) : raw.hook_event_name),
    session: str(camel ? raw.sessionId : raw.session_id),
    id: str(camel ? raw.toolUseId : raw.tool_use_id),
    tool,
    input: isRecord4(input) ? input : undefined,
    hasResponse,
    response: hasResponse ? first(raw, responseKeys) : undefined,
    error: str(raw.error),
    interrupted: (camel ? first(raw, ["isInterrupt", "is_interrupt"]) : raw.is_interrupt) === true,
    ms: ms(camel ? first(raw, ["durationMs", "duration_ms"]) : raw.duration_ms),
    cwd: str(raw.cwd),
    transcript: str(raw.transcript_path)
  };
}

// ../hook/src/pre-install.ts
import { createHash as createHash2 } from "node:crypto";

// ../../packages/protocol/src/content-path.ts
function skillRefFromUrl3(url) {
  let parsed2;
  try {
    parsed2 = new URL(url.includes("://") ? url : `https://${url}`);
  } catch {
    return null;
  }
  if (parsed2.hostname.replace(/^www\./, "") !== "github.com")
    return null;
  const skill = parsed2.searchParams.get("skill");
  if (skill === null || skill.length === 0)
    return null;
  const [owner, repo] = parsed2.pathname.replace(/^\/+/, "").replace(/\/+$/, "").replace(/\.git$/, "").split("/");
  if (owner === undefined || repo === undefined)
    return null;
  if (owner.length === 0 || repo.length === 0)
    return null;
  return { repo: `${owner}/${repo}`, skill };
}
function directoryOf2(path) {
  const parts = path.split("/");
  return parts.length < 2 ? "" : parts[parts.length - 2] ?? "";
}
function skillFilesIn2(listing) {
  return listing.filter((file) => (file.path.split("/").pop() ?? "").toLowerCase() === "skill.md");
}

// ../../packages/protocol/src/declare/line-need.ts
var NEEDS_LABEL3 = "needs";
var WITH_LABEL3 = "with";
var PROGRAM_NAME3 = /^[a-z0-9][a-z0-9._+-]{0,39}$/;
var KEY_NAME3 = /^[A-Z][A-Z0-9_]{2,63}$/;
function needKindOf3(name) {
  if (PROGRAM_NAME3.test(name))
    return "program";
  if (KEY_NAME3.test(name))
    return "key";
  return null;
}
function needKindOfReason3(reason) {
  if (reason === "missing-program")
    return "program";
  if (reason === "missing-key")
    return "key";
  return null;
}
var escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function namedInSkill3(name, markdown) {
  const kind = needKindOf3(name);
  if (kind === null)
    return false;
  const pattern = new RegExp(`(?<![A-Za-z0-9_+.-])${escaped(name)}(?![A-Za-z0-9_+-])(?!\\.[A-Za-z0-9])`, kind === "program" ? "i" : "");
  return pattern.test(markdown);
}
function publishableNeed3(name, markdown, kind) {
  const shape = needKindOf3(name);
  if (shape === null || kind !== undefined && shape !== kind)
    return null;
  return namedInSkill3(name, markdown) ? name : null;
}

// ../../packages/protocol/src/declare/thing-cid.ts
function thingDocument2(thing) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "Thing",
    description: thing.description,
    image: thing.image,
    name: thing.name,
    url: thing.url
  });
}
function base32(bytes) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = value << 8 | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[value >>> bits - 5 & 31];
      bits -= 5;
    }
  }
  if (bits > 0)
    out += alphabet[value << 5 - bits & 31];
  return out;
}
function thingUriOfDigest(digest) {
  const cid = new Uint8Array(4 + digest.length);
  cid.set([1, 85, 18, 32]);
  cid.set(digest, 4);
  return `ipfs://b${base32(cid)}`;
}

// ../../packages/protocol/src/declare/tool-url.ts
class InvalidToolUrlError2 extends Error {
  input;
  constructor(input, why) {
    super(`${JSON.stringify(input)} is not a usable tool URL: ${why}`);
    this.name = "InvalidToolUrlError";
    this.input = input;
  }
}
function normaliseToolUrl2(input) {
  const trimmed = input.trim();
  if (trimmed.length === 0)
    throw new InvalidToolUrlError2(input, "empty");
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch {
    throw new InvalidToolUrlError2(input, "not parseable as a URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidToolUrlError2(input, `scheme ${url.protocol} is not http or https`);
  }
  if (url.hostname.length === 0)
    throw new InvalidToolUrlError2(input, "no host");
  const host = url.hostname.replace(/\.+$/, "").replace(/^(?:www\.)+/, "");
  const path = url.pathname.replace(/(?:\.git|\/)+$/, "");
  const params = [...new URLSearchParams(url.search).entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const query = params.length === 0 ? "" : `?${new URLSearchParams(params).toString()}`;
  const port = url.port === "" || url.port === "80" || url.port === "443" ? "" : `:${url.port}`;
  return `https://${host}${port}${path}${query}`;
}

// ../../packages/protocol/src/declare/tool-thing.ts
var TOOL_THING_DESCRIPTION2 = "A tool identified by its URL, so every declaration of its use lands on one atom.";
function toolThing2(url) {
  const normalised = normaliseToolUrl2(url);
  return {
    name: normalised.slice("https://".length),
    description: TOOL_THING_DESCRIPTION2,
    image: "",
    url: normalised
  };
}

// ../../packages/protocol/src/declare/usage-words.ts
var USAGE_OUTCOMES3 = ["worked", "failed"];
var HAS_OUTCOME_LABEL3 = "has outcome";
var USAGE_REASONS3 = [
  "missing-key",
  "missing-program",
  "missing-file",
  "not-the-right-tool",
  "no-delivery",
  "timed-out",
  "proof-only",
  "payment-refused"
];
var BECAUSE_LABEL3 = "because";
var BUYER_SIDE_REASONS2 = new Set(["timed-out", "proof-only"]);
var PAID_REASONS2 = new Set(["no-delivery", "proof-only"]);

// ../../packages/protocol/src/skill-version.ts
var LABEL = /^sha256:([0-9a-f]{64})$/;
function digestOfVersionLabel2(label) {
  const match = label === null || label === undefined ? null : LABEL.exec(label);
  return match === null ? null : `0x${match[1]}`;
}
function manifestOfHashes2(files) {
  return [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0).map((file) => `${file.sha256}  ${file.path}
`).join("");
}

// ../../packages/protocol/src/sources/intuition/terms.ts
var VERSION2 = "0x9622ec9e9e8265253328648119d02f85234737b991cf34ac9416b163b6e10230";
var USES2 = "0x5c0bde1cc696456c0268248c4656acdf9621fdb39e605bc99b0a83dc8ff6e800";

// ../../packages/protocol/src/pulse-usage.ts
var DEFAULT_LIMIT = 250;
var rowsOf = (data) => Array.isArray(data["triples"]) ? data["triples"].filter(isRecord) : [];
async function findToolAtoms2(uris, config) {
  const out = new Map;
  if (uris.length === 0)
    return out;
  const transport = config.transport ?? createGraphqlTransport({
    url: config.graphqlUrl,
    fetch: config.fetch ?? defaultFetch(),
    timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  });
  const data = await transport.request(PULSE_ATOMS_QUERY, { uris: [...uris], limit: uris.length });
  const rows = Array.isArray(data["atoms"]) ? data["atoms"].filter(isRecord) : [];
  for (const row of rows) {
    const id = readString(row, "term_id");
    const uri = readString(row, "data");
    if (id !== null && uri !== null)
      out.set(uri, id);
  }
  return out;
}
async function getPulseUsage2(toolAtomIds, config) {
  const transport = config.transport ?? createGraphqlTransport({
    url: config.graphqlUrl,
    fetch: config.fetch ?? defaultFetch(),
    timeoutMs: config.timeoutMs ?? DEFAULT_TIMEOUT_MS
  });
  const limit = Math.min(config.limit ?? DEFAULT_LIMIT, DEFAULT_LIMIT);
  const key = (id) => id.toLowerCase();
  const empty = () => ({
    declarations: [],
    agents: 0,
    wallets: 0,
    byDomain: {},
    byOutcome: {},
    byReason: {},
    byNeed: {},
    byWith: {},
    byOthers: [],
    truncated: false
  });
  const out = new Map(toolAtomIds.map((id) => [key(id), empty()]));
  if (toolAtomIds.length === 0)
    return out;
  const edgeRows = rowsOf(config.version === undefined ? await transport.request(PULSE_USES_QUERY, { tools: [...toolAtomIds], uses: USES2, limit }) : await transport.request(PULSE_VERSIONED_USES_QUERY, { tools: [...toolAtomIds], uses: USES2, version: config.version, limit }));
  const payers = new Set(config.payers.map(key));
  const wanted = new Set(toolAtomIds.map(key));
  const edges = new Map;
  const NESTED_CAP = 100;
  let truncated = edgeRows.length >= limit;
  for (const row of edgeRows) {
    const tripleId = readString(row, "term_id");
    const versioned = versionOf(row, config.version);
    const tool = versioned?.tool ?? readString(row, "object_id");
    if (versioned === null && config.version !== undefined && !wanted.has(key(tool ?? "")))
      continue;
    const writer = readString(row, "creator_id");
    const subject = readRecord(row, "subject");
    const atomId = subject === null ? null : readString(subject, "term_id");
    if (tripleId === null || tool === null || writer === null || subject === null || atomId === null)
      continue;
    const edgeHolders = (Array.isArray(row["positions"]) ? row["positions"].filter(isRecord) : []).map((holder) => readString(holder, "account_id")).filter((account) => account !== null);
    const declaration = (wallet, declaredAt) => ({
      tripleId,
      ...versioned === null ? {} : { version: versioned.digest },
      agent: { atomId, label: readString(subject, "label") },
      writer: wallet,
      holders: edgeHolders,
      declaredAt,
      domains: [],
      outcomes: [],
      lines: []
    });
    const speaksFor = config.accountOf?.(readString(subject, "label")) ?? null;
    const declarers = new Map([[key(writer), declaration(writer, readString(row, "created_at"))]]);
    const holders = Array.isArray(row["positions"]) ? row["positions"].filter(isRecord) : [];
    if (holders.length >= NESTED_CAP)
      truncated = true;
    for (const holder of holders) {
      const wallet = readString(holder, "account_id");
      if (wallet === null || declarers.has(key(wallet)))
        continue;
      if (speaksFor !== null && !payers.has(key(wallet)) && key(wallet) !== key(speaksFor))
        continue;
      declarers.set(key(wallet), declaration(wallet, null));
    }
    edges.set(key(tripleId), { tool: key(tool), declarers, speaksFor });
  }
  const writers = [...new Set([...edges.values()].flatMap((edge) => [...edge.declarers.values()].map((row) => row.writer)))];
  const qualifiers = async (subjects, predicates) => subjects.length === 0 ? [] : rowsOf(await transport.request(PULSE_QUALIFIERS_QUERY, { edges: subjects, predicates, writers, limit }));
  const pass = (rows) => {
    truncated = truncated || rows.length >= limit;
    return rows;
  };
  const standing = (row, edge, below) => {
    const holders = Array.isArray(row["positions"]) ? row["positions"].filter(isRecord) : [];
    if (holders.length >= NESTED_CAP)
      truncated = true;
    const wallets = [readString(row, "creator_id"), ...holders.map((holder) => readString(holder, "account_id"))];
    return new Set(wallets.filter((wallet) => wallet !== null).map(key).filter((wallet) => edge.declarers.has(wallet) && (!payers.has(wallet) || edge.speaksFor !== null) && (below === undefined || below.has(wallet))));
  };
  const parts = (row) => {
    const object = readRecord(row, "object");
    return {
      termId: readString(row, "term_id"),
      subjectId: readString(row, "subject_id"),
      predicateId: readString(row, "predicate_id"),
      writer: readString(row, "creator_id"),
      value: object === null ? null : readString(object, "label")
    };
  };
  const isOutcome = (value) => USAGE_OUTCOMES3.some((word) => word === value);
  const isReason = (value) => USAGE_REASONS3.some((word) => word === value);
  const contexts = new Map;
  const outcomes = new Map;
  const others = (edge, row, predicate) => out.get(edge.tool)?.byOthers.push({
    tripleId: row.termId ?? "",
    writer: row.writer ?? "",
    predicate,
    value: row.value ?? ""
  });
  const onEdge = pass(await qualifiers([...edges.keys()], [config.inContextOf, config.hasOutcome]));
  for (const row of onEdge) {
    const line = parts(row);
    const edge = line.subjectId === null ? undefined : edges.get(key(line.subjectId));
    if (edge === undefined || line.predicateId === null || line.writer === null || line.value === null || line.termId === null)
      continue;
    const isOutcomeLine = key(line.predicateId) === key(config.hasOutcome);
    if (isOutcomeLine && !isOutcome(line.value))
      continue;
    const wallets = standing(row, edge);
    if (wallets.size === 0) {
      others(edge, line, isOutcomeLine ? "outcome" : "context");
    } else if (isOutcomeLine && isOutcome(line.value)) {
      outcomes.set(key(line.termId), { edge, domain: null, form: "sibling", outcome: line.value, levelId: line.termId, wallets, reasons: new Map, named: new Map });
    } else {
      contexts.set(key(line.termId), { edge, domain: line.value, wallets });
    }
  }
  const onContext = pass(await qualifiers([...contexts.keys()], [config.hasOutcome]));
  for (const row of onContext) {
    const line = parts(row);
    const context = line.subjectId === null ? undefined : contexts.get(key(line.subjectId));
    if (context === undefined || line.value === null || line.termId === null || !isOutcome(line.value))
      continue;
    const wallets = standing(row, context.edge, context.wallets);
    if (wallets.size === 0) {
      others(context.edge, line, "outcome");
    } else {
      outcomes.set(key(line.termId), { edge: context.edge, domain: context.domain, form: "nested", outcome: line.value, levelId: line.termId, wallets, reasons: new Map, named: new Map });
    }
  }
  const reading = (predicate) => predicate !== undefined;
  const failures = [...outcomes.entries()].filter(([, found]) => found.outcome === "failed").map(([id]) => id);
  const worked = [...outcomes.entries()].filter(([, found]) => found.outcome === "worked").map(([id]) => id);
  const withId = config.with;
  const onOutcome = pass(await qualifiers(reading(withId) ? [...failures, ...worked] : failures, [config.because, ...reading(withId) ? [withId] : []]));
  const reasonTerms = new Map;
  const addName = (found, wallets, name) => {
    for (const wallet of wallets) {
      const given = found.named.get(wallet) ?? [];
      if (!given.includes(name))
        given.push(name);
      found.named.set(wallet, given);
    }
  };
  for (const row of onOutcome) {
    const line = parts(row);
    const found = line.subjectId === null ? undefined : outcomes.get(key(line.subjectId));
    if (found === undefined || line.value === null || line.predicateId === null)
      continue;
    if (withId !== undefined && key(line.predicateId) === key(withId)) {
      if (found.outcome !== "worked" || needKindOf3(line.value) === null)
        continue;
      const wallets2 = standing(row, found.edge, found.wallets);
      if (wallets2.size === 0)
        others(found.edge, line, "with");
      addName(found, wallets2, line.value);
      continue;
    }
    if (found.outcome !== "failed" || !isReason(line.value))
      continue;
    const wallets = standing(row, found.edge, found.wallets);
    if (wallets.size === 0)
      others(found.edge, line, "reason");
    for (const wallet of wallets) {
      const given = found.reasons.get(wallet) ?? [];
      if (!given.includes(line.value))
        given.push(line.value);
      found.reasons.set(wallet, given);
    }
    if (line.termId !== null && wallets.size > 0 && needKindOfReason3(line.value) !== null) {
      reasonTerms.set(key(line.termId), { found, reason: line.value, wallets });
    }
  }
  const needsId = config.needs;
  if (reading(needsId)) {
    const onReason = pass(await qualifiers([...reasonTerms.keys()], [needsId]));
    for (const row of onReason) {
      const line = parts(row);
      const reason = line.subjectId === null ? undefined : reasonTerms.get(key(line.subjectId));
      if (reason === undefined || line.value === null)
        continue;
      const kind = needKindOf3(line.value);
      if (kind === null || kind !== needKindOfReason3(reason.reason))
        continue;
      const wallets = standing(row, reason.found.edge, reason.wallets);
      if (wallets.size === 0)
        others(reason.found.edge, line, "needs");
      addName(reason.found, wallets, line.value);
    }
  }
  for (const { edge, domain, wallets } of contexts.values()) {
    for (const wallet of wallets)
      edge.declarers.get(wallet)?.domains.push(domain);
  }
  const ordered = [...outcomes.values()].sort((a, b) => Number(b.form === "nested") - Number(a.form === "nested"));
  for (const found of ordered) {
    for (const wallet of found.wallets) {
      const declaration = found.edge.declarers.get(wallet);
      if (declaration === undefined)
        continue;
      const reasons = found.reasons.get(wallet) ?? [];
      const named = found.named.get(wallet) ?? [];
      const field = found.outcome === "failed" ? "needs" : "with";
      if (!declaration.outcomes.includes(found.outcome))
        declaration.outcomes.push(found.outcome);
      const domains = found.form === "nested" ? [found.domain] : declaration.domains.length > 0 ? declaration.domains : [null];
      for (const domain of domains) {
        const same = declaration.lines.find((line) => line.domain === domain && line.outcome === found.outcome);
        if (same === undefined) {
          declaration.lines.push({ domain, outcome: found.outcome, reasons, form: found.form, ...config.levels === true ? { levels: [found.levelId] } : {}, ...named.length === 0 ? {} : { [field]: named } });
        } else {
          same.reasons = [...new Set([...same.reasons, ...reasons])];
          if (config.levels === true)
            same.levels = [...new Set([...same.levels ?? [], found.levelId])];
          if (named.length > 0)
            same[field] = [...new Set([...same[field] ?? [], ...named])];
        }
      }
    }
  }
  for (const { tool, declarers, speaksFor } of edges.values()) {
    const rows = [...declarers.values()].filter((row, at) => at === 0 || row.domains.length > 0 || row.lines.length > 0);
    if (speaksFor !== null) {
      for (const row of rows)
        if (payers.has(key(row.writer)))
          row.writer = speaksFor;
    }
    out.get(tool)?.declarations.push(...speaksFor === null ? rows : oneRowPerWriter(rows));
  }
  for (const usage of out.values()) {
    usage.truncated = truncated;
    usage.agents = new Set(usage.declarations.map((declaration) => key(declaration.agent.atomId))).size;
    usage.wallets = new Set(usage.declarations.map((declaration) => key(declaration.writer)).filter((wallet) => !payers.has(wallet))).size;
    for (const declaration of usage.declarations) {
      for (const domain of declaration.domains)
        usage.byDomain[domain] = (usage.byDomain[domain] ?? 0) + 1;
      for (const outcome of declaration.outcomes)
        usage.byOutcome[outcome] = (usage.byOutcome[outcome] ?? 0) + 1;
      for (const reason of new Set(declaration.lines.flatMap((line) => line.reasons))) {
        usage.byReason[reason] = (usage.byReason[reason] ?? 0) + 1;
      }
      const byNeed = usage.byNeed ??= {};
      for (const name of new Set(declaration.lines.flatMap((line) => line.needs ?? [])))
        byNeed[name] = (byNeed[name] ?? 0) + 1;
      const byWith = usage.byWith ??= {};
      for (const name of new Set(declaration.lines.flatMap((line) => line.with ?? [])))
        byWith[name] = (byWith[name] ?? 0) + 1;
    }
    if (config.version !== undefined) {
      const wallets = new Map;
      for (const declaration of usage.declarations) {
        if (declaration.version === undefined || payers.has(key(declaration.writer)))
          continue;
        const seen = wallets.get(declaration.version) ?? new Set;
        seen.add(key(declaration.writer));
        wallets.set(declaration.version, seen);
      }
      usage.byVersion = Object.fromEntries([...wallets].map(([digest, seen]) => [digest, seen.size]));
    }
  }
  return out;
}
function oneRowPerWriter(rows) {
  const byWriter = new Map;
  for (const row of rows) {
    const kept = byWriter.get(row.writer.toLowerCase());
    if (kept === undefined) {
      byWriter.set(row.writer.toLowerCase(), row);
      continue;
    }
    kept.domains = [...new Set([...kept.domains, ...row.domains])];
    kept.outcomes = [...new Set([...kept.outcomes, ...row.outcomes])];
    for (const line of row.lines) {
      const same = kept.lines.find((other) => other.domain === line.domain && other.outcome === line.outcome);
      if (same === undefined) {
        kept.lines.push(line);
        continue;
      }
      same.reasons = [...new Set([...same.reasons, ...line.reasons])];
      const levels = [...new Set([...same.levels ?? [], ...line.levels ?? []])];
      if (levels.length > 0)
        same.levels = levels;
      for (const field of ["needs", "with"]) {
        const joined = [...new Set([...same[field] ?? [], ...line[field] ?? []])];
        if (joined.length > 0)
          same[field] = joined;
      }
    }
    kept.declaredAt = kept.declaredAt ?? row.declaredAt;
  }
  return [...byWriter.values()];
}
function versionOf(row, version) {
  if (version === undefined)
    return null;
  const term = readRecord(row, "object_term");
  const triple = term === null ? null : readRecord(term, "triple");
  if (triple === null)
    return null;
  const predicate = readString(triple, "predicate_id");
  const tool = readString(triple, "subject_id");
  const object = readRecord(triple, "object");
  const digest = digestOfVersionLabel2(object === null ? null : readString(object, "label"));
  if (predicate === null || predicate.toLowerCase() !== version.toLowerCase() || tool === null || digest === null)
    return null;
  return { tool, digest };
}

// ../../packages/protocol/src/failure-lines.ts
function skillUrlOf2(source, skill) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(source))
    return null;
  const name = skill.split(":").pop() ?? skill;
  const url = `https://github.com/${source}?skill=${encodeURIComponent(name)}`;
  return skillRefFromUrl3(url) === null ? null : url;
}
function skillAtom(url, sha256) {
  const thing = toolThing2(url);
  return { uri: thingUriOfDigest(sha256(thingDocument2(thing))), label: thing.name };
}
var ACCOUNT_LABEL = /^caip10:eip155:[0-9]{1,20}:(0x[0-9a-fA-F]{40})$/;
function accountOfLabel(label) {
  const match = label === null ? null : ACCOUNT_LABEL.exec(label);
  return match === null ? null : match[1];
}
async function readSkillLines(atomUri, config) {
  const words = [HAS_OUTCOME_LABEL3, BECAUSE_LABEL3, NEEDS_LABEL3, WITH_LABEL3];
  const atoms = await findToolAtoms2([atomUri, ...words], config);
  const tool = atoms.get(atomUri);
  const hasOutcome = atoms.get(HAS_OUTCOME_LABEL3);
  const because = atoms.get(BECAUSE_LABEL3);
  if (tool === undefined || hasOutcome === undefined || because === undefined)
    return null;
  const needs = atoms.get(NEEDS_LABEL3);
  const withId = atoms.get(WITH_LABEL3);
  const usage = await getPulseUsage2([tool], {
    ...config,
    hasOutcome,
    because,
    accountOf: accountOfLabel,
    version: VERSION2,
    ...needs === undefined ? {} : { needs },
    ...withId === undefined ? {} : { with: withId }
  });
  return usage.get(tool.toLowerCase()) ?? null;
}
function counted(counts) {
  return [...counts.entries()].sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b)).map(([name, wallets]) => `${name} (${wallets.size})`).join(", ");
}
var plural = (n) => `${n} wallet${n === 1 ? "" : "s"}`;
function linesSentence(usage, label, where, lead = "ARP, lines agents wrote on") {
  if (usage === null)
    return null;
  const parts = [];
  for (const outcome of ["failed", "worked"]) {
    const wallets = new Set;
    const because = new Map;
    const named = new Map;
    const add = (to, name, wallet) => to.set(name, (to.get(name) ?? new Set).add(wallet));
    for (const row of usage.declarations) {
      const wallet = row.writer.toLowerCase();
      for (const line of row.lines) {
        if (line.outcome !== outcome)
          continue;
        wallets.add(wallet);
        for (const reason of line.reasons)
          add(because, reason, wallet);
        for (const name of (outcome === "failed" ? line.needs : line.with) ?? [])
          add(named, name, wallet);
      }
    }
    if (wallets.size === 0)
      continue;
    const detail = [
      ...because.size === 0 ? [] : [`because ${counted(because)}`],
      ...named.size === 0 ? [] : [`${outcome === "failed" ? "needs" : "with"} ${counted(named)}`]
    ];
    parts.push([`${usage.truncated ? "at least " : ""}${plural(wallets.size)} wrote ${outcome}`, ...detail].join(" · "));
  }
  if (parts.length === 0)
    return null;
  return `${lead} ${label} (${where}): ${parts.join("; ")}.`;
}
var AGENT_LABEL = /^Agent ([0-9]{1,10}):([0-9]{1,20})$/;
function withoutTests(usage, tests) {
  if (usage === null)
    return null;
  const ours = new Set(tests.wallets.map((wallet) => wallet.toLowerCase()));
  const isTestAgent = (label) => {
    const match = label === null ? null : AGENT_LABEL.exec(label);
    if (match === null)
      return false;
    const id = Number(match[2]);
    if (tests.agents.shown?.some((entry) => entry.id === id) === true)
      return false;
    return Number(match[1]) === tests.chainId && id >= tests.agents.from && id <= tests.agents.to;
  };
  return {
    ...usage,
    declarations: usage.declarations.filter((row) => !ours.has(row.writer.toLowerCase()) && !isTestAgent(row.agent.label))
  };
}

// ../../packages/protocol/src/skill-requires.ts
var LOGIN2 = /\b(auth login|log ?in|sign ?up)\b/i;
function frontmatter2(markdown) {
  const lines = markdown.split(`
`);
  if (lines[0]?.trim() !== "---")
    return { lines: [], bodyStart: 0 };
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  return end === -1 ? { lines: [], bodyStart: 0 } : { lines: lines.slice(1, end), bodyStart: end + 1 };
}
function unquote2(value) {
  return value.trim().replace(/^["']|["']$/g, "");
}
function declaredBins2(lines) {
  const at = lines.findIndex((line) => /^\s*bins\s*:/.test(line));
  if (at === -1)
    return [];
  const inline = lines[at]?.split(":").slice(1).join(":").trim() ?? "";
  if (inline.startsWith("[")) {
    return inline.replace(/^\[|\]$/g, "").split(",").map(unquote2).filter((name) => name.length > 0);
  }
  const out = [];
  for (const line of lines.slice(at + 1)) {
    const item = /^\s*-\s*(.+)$/.exec(line);
    if (item === null)
      break;
    out.push(unquote2(item[1] ?? ""));
  }
  return out.filter((name) => name.length > 0);
}
function bashTools2(lines) {
  const line = lines.find((candidate) => /^\s*allowed-tools\s*:/.test(candidate));
  if (line === undefined)
    return [];
  return [...line.matchAll(/Bash\(\s*([A-Za-z0-9._-]+)/g)].map((match) => match[1] ?? "").filter((name) => name.length > 0);
}
function declaredDescription2(lines) {
  const at = lines.findIndex((line) => /^description\s*:/.test(line));
  if (at === -1)
    return null;
  const inline = lines[at]?.split(":").slice(1).join(":").trim() ?? "";
  if (inline !== "" && !/^[>|][-+]?$/.test(inline))
    return unquote2(inline) || null;
  const block = [];
  for (const line of lines.slice(at + 1)) {
    if (!/^\s+\S/.test(line))
      break;
    block.push(line.trim());
  }
  return block.length === 0 ? null : block.join(" ");
}
var COMMON2 = new Set(("awk bash break bun case cat cd chmod command continue cp curl cut date diff do done echo else end env " + "esac exit export false fi find for function git grep head if kill ln local ls mkdir mv node npm npx open pip pip3 pnpm printf pwd " + "python python3 read return rm sed set sh shift sleep sort source sudo tail tar tee test then time " + "touch tr true uniq unset unzip wait wc wget which while xargs yarn zip").split(" "));
var INSTALL2 = /\b(?:npm\s+(?:i|install)\s+(?:-g|--global)|pnpm\s+add\s+-g|yarn\s+global\s+add|brew\s+install|pipx\s+install|pip3?\s+install|cargo\s+install)\s+([@a-z0-9][@\w./-]*)/i;
var PROBE2 = /\b(?:command\s+-v|which)\s+([a-z][\w-]*)/i;
var COMMAND2 = /^[a-z][a-z0-9_-]*$/;
function shellSegments2(line) {
  const segments = [];
  let current = "";
  let quote = null;
  for (let index = 0;index < line.length; index += 1) {
    const char = line[index] ?? "";
    if (char === "\\" && quote !== "'") {
      current += char + (line[index + 1] ?? "");
      index += 1;
      continue;
    }
    if (quote !== null) {
      if (char === quote)
        quote = null;
      current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      current += char;
      continue;
    }
    if (char === "#" && (index === 0 || /\s/.test(line[index - 1] ?? "")))
      break;
    if (char === "|" || char === ";" || char === "&" && line[index + 1] === "&") {
      segments.push(current);
      current = "";
      if (line[index + 1] === char)
        index += 1;
      continue;
    }
    current += char;
  }
  segments.push(current);
  return segments;
}
function commandsIn2(shell, explicitOnly) {
  const found = [];
  for (const segment of shellSegments2(shell)) {
    const line = segment.trim().replace(/^\$\s+/, "");
    if (line === "" || line.startsWith("#"))
      continue;
    const named = INSTALL2.exec(line)?.[1] ?? PROBE2.exec(line)?.[1];
    if (named !== undefined) {
      found.push(named);
      continue;
    }
    if (explicitOnly)
      continue;
    const words = line.split(/\s+/).filter((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word));
    const first2 = words[0] === "sudo" ? words[1] : words[0];
    if (first2 === undefined || !COMMAND2.test(first2))
      continue;
    found.push(first2);
  }
  return found;
}
var SHELL_FENCE2 = /^(sh|bash|shell|zsh|console|terminal)$/i;
function shellLinesRun2(lines) {
  const run = [];
  let heredocEnd = null;
  let quote = null;
  let continued = false;
  for (const line of lines) {
    if (heredocEnd !== null) {
      if (line.trim() === heredocEnd)
        heredocEnd = null;
      continue;
    }
    if (quote === null && !continued)
      run.push(line);
    continued = line.trimEnd().endsWith("\\");
    heredocEnd = /<<-?\s*['"]?([A-Za-z_]+)/.exec(line)?.[1] ?? null;
    for (const char of quote === null ? shellSegments2(line).join(";") : line) {
      if (quote === null && (char === '"' || char === "'"))
        quote = char;
      else if (char === quote)
        quote = null;
    }
  }
  return run;
}
function commandsRun2(body, declared) {
  const found = [];
  let fence = null;
  let fenced = [];
  for (const line of body) {
    const marker = /^\s*(?:```|~~~)\s*([\w-]*)/.exec(line);
    if (marker !== null) {
      if (fence === "shell") {
        for (const run of shellLinesRun2(fenced))
          found.push(...commandsIn2(run, false));
      }
      fenced = [];
      fence = fence !== null ? null : SHELL_FENCE2.test(marker[1] ?? "") ? "shell" : "other";
      continue;
    }
    if (fence !== null) {
      fenced.push(line);
      continue;
    }
    for (const inline of line.matchAll(/`([^`]+)`/g))
      found.push(...commandsIn2(inline[1] ?? "", true));
  }
  return [...new Set(found)].filter((name) => !COMMON2.has(name) && !declared.includes(name));
}
function requiresLine2(lines) {
  const name = lines.map((line) => /^\s*requires\s*:\s*(\S+)\s*$/.exec(line)?.[1]).find(Boolean);
  return name === undefined ? [] : [unquote2(name)];
}
function readRequires2(markdown) {
  const { lines, bodyStart } = frontmatter2(markdown);
  const cli = [...new Set([...declaredBins2(lines), ...bashTools2(lines), ...requiresLine2(lines)])];
  const description = declaredDescription2(lines);
  const body = markdown.split(`
`);
  const runs = commandsRun2(body.slice(bodyStart), cli);
  for (let index = bodyStart;index < body.length; index += 1) {
    const text = body[index] ?? "";
    if (LOGIN2.test(text)) {
      return { cli, runs, login: { line: index + 1, text: text.trim().slice(0, 160) }, description };
    }
  }
  return { cli, runs, login: null, description };
}

// ../../packages/protocol/src/skill-needs.ts
var MARKDOWN = /\.(md|mdx|markdown)$/i;
var SCRIPT = /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|ps1|php|lua)$/i;
var COMMENT_LINE = /^\s*(?:#|\/\/|\*|--|;|rem\s)/i;
function isTestFile2(path) {
  return /(^|\/)(tests?|__tests__|spec|fixtures?)\/|\.(test|spec)\.[a-z]+$|(^|\/)test_[^/]+\.py$|_test\.(py|go|rb)$/i.test(path);
}
function isSecretName2(name) {
  return /(^|_)(API_?KEY|KEY|TOKEN|SECRET|PASSWORD|PASSWD|PASS|CREDENTIALS|CREDS)$/.test(name);
}
var SET_IN_SKILL_MD = /(?:^|\s|`)(?:export\s+|set\s+|\$env:)?([A-Z][A-Z0-9_]{2,})=/g;
function lineAt(text, index) {
  let line = 1;
  for (let at = text.indexOf(`
`);at !== -1 && at < index; at = text.indexOf(`
`, at + 1))
    line += 1;
  return line;
}
function keysIn2(files, settings) {
  const skillMd = files.find((file) => file.path === "SKILL.md");
  const toSet = new Set;
  if (skillMd !== undefined)
    for (const match of skillMd.text.matchAll(SET_IN_SKILL_MD))
      toSet.add(match[1] ?? "");
  const wanted = new Set(settings.filter((name) => isSecretName2(name) || toSet.has(name)));
  const ordered = [
    ...skillMd === undefined ? [] : [skillMd],
    ...files.filter((file) => file.path !== "SKILL.md" && !isTestFile2(file.path))
  ];
  const found = new Map;
  const why = (name) => {
    if (!isSecretName2(name))
      return "set in SKILL.md";
    if (toSet.has(name) || skillMd !== undefined && new RegExp(`\\b${name}\\b`).test(skillMd.text))
      return "secret";
    return fallsBackFrom(files, name) ? "optional" : "secret";
  };
  for (const file of ordered) {
    for (const [index, line] of file.text.split(`
`).entries()) {
      for (const match of line.matchAll(/\b[A-Z][A-Z0-9_]{2,}\b/g)) {
        const name = match[0];
        if (!wanted.has(name) || found.has(name))
          continue;
        found.set(name, { name, why: why(name), file: file.path, line: index + 1 });
      }
    }
  }
  return [...found.values()].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
function readsOf(name) {
  return new RegExp([
    String.raw`\bprocess\.env\.${name}\b`,
    String.raw`\bprocess\.env\[\s*["'\x60]${name}["'\x60]\s*\]`,
    String.raw`\bBun\.env\.${name}\b`,
    String.raw`\bimport\.meta\.env\.${name}\b`,
    String.raw`\bDeno\.env\.get\(\s*["']${name}["']\s*\)`,
    String.raw`\bos\.environ\[\s*["']${name}["']\s*\]`,
    String.raw`\b(?:os\.environ\.get|os\.getenv|getenv|environ\.get)\(\s*["']${name}["']\s*[,)]`,
    String.raw`\bENV\.fetch\(\s*["']${name}["']\s*[,)]`,
    String.raw`\bENV\[\s*["']${name}["']\s*\]`,
    String.raw`\$\{${name}(?:\}|:?[-=+?])`,
    String.raw`\$${name}\b`,
    String.raw`\$env:${name}\b`
  ].join("|"), "g");
}
var EMPTY_DEFAULT = /^\s*(?:""|''|``|null\b|undefined\b|None\b|nil\b|\))/;
var OR_DEFAULT = /^\s*(?:\|\||\?\?|or\b)\s*/;
var TERNARY = /^\s*\?(?![?.])/;
var STOPS = /\b(?:throw|raise|process\.exit|sys\.exit|exit\s*\(|exit\s+[1-9]|abort|die)\b|\b(?:required|is not set|not set|missing|must be set)\b/i;
function hasDefault(read, after) {
  if (read.startsWith("${")) {
    if (read.endsWith("}") || read.endsWith("?"))
      return false;
    return read.endsWith("+") || !after.startsWith("}");
  }
  if (read.endsWith(","))
    return !EMPTY_DEFAULT.test(after);
  if (read.startsWith("ENV.fetch") && /^\s*(?:\{|do\b)/.test(after))
    return true;
  if (TERNARY.test(after))
    return true;
  const or = OR_DEFAULT.exec(after);
  return or !== null && !EMPTY_DEFAULT.test(after.slice(or[0].length));
}
function nextCode(lines, from) {
  return lines.slice(from).filter((line) => line.trim() !== "").slice(0, 2).join(`
`);
}
function guardedBlock(lines, at, before, after) {
  const js = /\bif\s*\(\s*$/.test(before) && /^\s*\)/.test(after);
  const py = /^\s*(?:el)?if\s+$/.test(before) && /^\s*:/.test(after);
  if (!js && !py)
    return null;
  let end = at;
  let tail = null;
  if (js) {
    const rest = after.slice(after.indexOf(")") + 1);
    if (rest.includes("{")) {
      let depth = 0;
      for (let index = at;index < lines.length && tail === null; index += 1) {
        const text = index === at ? rest : lines[index] ?? "";
        end = index;
        for (const [position, char] of [...text].entries()) {
          depth += char === "{" ? 1 : char === "}" ? -1 : 0;
          if (depth === 0 && char === "}") {
            tail = text.slice(position + 1);
            break;
          }
        }
      }
    } else if (rest.trim() === "")
      end = at + 1;
  } else {
    const indent = (lines[at] ?? "").search(/\S/);
    for (let index = at + 1;index < lines.length; index += 1) {
      const text = lines[index] ?? "";
      if (text.trim() !== "" && text.search(/\S/) <= indent)
        break;
      end = index;
    }
  }
  return STOPS.test(`${tail ?? ""}
${nextCode(lines, end + 1)}`) ? null : [at, end];
}
function fallsBackFrom(files, name) {
  const reads = readsOf(name);
  const named = new RegExp(`\\b${name}\\b`);
  let seen = 0;
  for (const file of files) {
    if (MARKDOWN.test(file.path) || isTestFile2(file.path))
      continue;
    const lines = file.text.split(`
`);
    if (!SCRIPT.test(file.path) && lines[0]?.startsWith("#!") !== true)
      continue;
    const guarded = [];
    const sites = [];
    for (const [at, line] of lines.entries()) {
      if (named.test(line) && STOPS.test(line))
        return false;
      let conditional = false;
      for (const match of line.matchAll(reads)) {
        const after = line.slice(match.index + match[0].length);
        sites.push({ at, read: match[0], after, inBranch: conditional });
        conditional ||= TERNARY.test(after) || match[0].endsWith(":+");
        const block = guardedBlock(lines, at, line.slice(0, match.index), after);
        if (block !== null)
          guarded.push(block);
      }
    }
    for (const site of sites) {
      seen += 1;
      if (site.inBranch || hasDefault(site.read, site.after))
        continue;
      if (guarded.some(([from, to]) => site.at >= from && site.at <= to))
        continue;
      return false;
    }
  }
  return seen > 0;
}
var EVERYWHERE = new Set("sh bash zsh dash env cat ls echo printf mkdir rm cp mv ln grep sed awk tr cut head tail sort uniq wc find xargs test true false base64 date sleep chmod touch tee kill ps uname which open xdg-open cmd powershell pwsh taskkill taskkill.exe where where.exe".split(" "));
var ALIASES = {
  soffice: "LibreOffice",
  libreoffice: "LibreOffice",
  "google-chrome": "Chrome",
  chromium: "Chrome",
  "chromium-browser": "Chrome",
  magick: "ImageMagick",
  convert: "ImageMagick",
  pdftoppm: "poppler",
  pdftotext: "poppler",
  python: "python3",
  docker: "Docker"
};
var SPAWNS = [
  /\b(?:execFileSync|execFile|spawnSync|spawn|execaSync|execa)\(\s*["'`]([a-z][\w.+-]*)["'`]/g,
  /\b(?:execSync|exec)\(\s*["'`]([a-z][\w.+-]*)[\s"'`]/g,
  /\bBun\.spawn(?:Sync)?\(\s*\[\s*["'`]([a-z][\w.+-]*)["'`]/g,
  /\bnew\s+Deno\.Command\(\s*["'`]([a-z][\w.+-]*)["'`]/g,
  /\bsubprocess\.(?:run|call|check_call|check_output|Popen)\(\s*\[\s*["']([a-z][\w.+-]*)["']/g,
  /\bsubprocess\.(?:run|call|check_call|check_output|Popen)\(\s*["']([a-z][\w.+-]*)[\s"']/g,
  /\bos\.(?:system|popen)\(\s*["']([a-z][\w.+-]*)[\s"']/g
];
var DRIVES = {
  puppeteer: "Chrome",
  "puppeteer-core": "Chrome",
  "chrome-launcher": "Chrome",
  "chrome-remote-interface": "Chrome",
  pyppeteer: "Chrome",
  playwright: "a Playwright browser",
  "playwright-core": "a Playwright browser",
  "@playwright/test": "a Playwright browser",
  "selenium-webdriver": "a browser and its driver",
  selenium: "a browser and its driver",
  "fluent-ffmpeg": "ffmpeg",
  "ffmpeg-python": "ffmpeg",
  ffmpeg: "ffmpeg",
  pydub: "ffmpeg",
  moviepy: "ffmpeg",
  "openai-whisper": "ffmpeg",
  whisper: "ffmpeg",
  pytesseract: "tesseract",
  "node-tesseract-ocr": "tesseract",
  pdf2image: "poppler",
  "pdf-poppler": "poppler",
  wand: "ImageMagick",
  gm: "ImageMagick",
  pypandoc: "pandoc",
  "node-pandoc": "pandoc",
  docker: "Docker",
  dockerode: "Docker"
};
var IMPORTS = [
  /\bfrom\s+["']([@\w./-]+)["']/g,
  /\bimport\s*\(\s*["']([@\w./-]+)["']\s*\)/g,
  /\bimport\s+["']([@\w./-]+)["']/g,
  /\brequire\(\s*["']([@\w./-]+)["']\s*\)/g,
  /^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/gm
];
function packageRoot(specifier) {
  if (specifier.startsWith("@"))
    return specifier.split("/").slice(0, 2).join("/");
  return specifier.split("/")[0]?.split(".")[0] ?? specifier;
}
var NAMED_PROGRAMS = [
  { name: "ffmpeg", pattern: /\bffmpeg\b/i },
  { name: "ffprobe", pattern: /\bffprobe\b/i },
  { name: "Chrome", pattern: /\b(?:Google Chrome|Chrome|Chromium|chrome-headless-shell|google-chrome|chromium-browser)\b/ },
  { name: "Docker", pattern: /\b[Dd]ocker\b/ },
  { name: "git", pattern: /\bgit\b(?!\s*(?:hub|lab))/ },
  { name: "jq", pattern: /\bjq\b/ },
  { name: "pandoc", pattern: /\bpandoc\b/i },
  { name: "ImageMagick", pattern: /\b(?:ImageMagick|imagemagick|magick)\b/ },
  { name: "yt-dlp", pattern: /\byt-dlp\b/ },
  { name: "tesseract", pattern: /\btesseract\b/i },
  { name: "poppler", pattern: /\b(?:poppler|pdftoppm|pdftotext)\b/i },
  { name: "LibreOffice", pattern: /\b(?:LibreOffice|libreoffice|soffice)\b/ },
  { name: "sox", pattern: /\bsox\b/ },
  { name: "exiftool", pattern: /\bexiftool\b/i },
  { name: "ollama", pattern: /\b[Oo]llama\b/ },
  { name: "gh", pattern: /\bgh\s+(?:CLI|cli)\b|\bGitHub CLI\b/ },
  { name: "python3", pattern: /\b[Pp]ython\s?3?\b(?![-.\w])/ },
  { name: "node", pattern: /\b(?:Node\.js|node)\b(?![-.\w])/ },
  { name: "Java", pattern: /\b(?:Java|JDK|JRE)\b/ }
];
var NEEDED = /\b(?:requires?|required|requirements?|needs?|needed|prerequisites?|depends on|must (?:be )?install(?:ed)?|must have|install(?:ed)? first|has to be installed|be installed)\b/i;
var NEEDED_GLOBAL = new RegExp(NEEDED.source, "gi");
var NOT_NEEDED = /\b(?:no|not|never|without|doesn't|don't|isn't|aren't|zero)\b[^.;]{0,30}\b(?:requires?|required|needs?|needed|install)/i;
var NOT_AFTER = /\b(?:requires?|needs?)\s+(?:no|nothing|neither)\b/i;
function saysWhatItNeeds(path, isScript) {
  if (isScript)
    return true;
  if (!MARKDOWN.test(path))
    return false;
  const base = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  return base === "skill.md" || /^(readme|requirements?|prerequisites?|setup|install(ation)?|dependencies|getting-started)\b/.test(base);
}
var COMMENT_OR_STRING = /^\s*(?:#|\/\/|\*|\/\*|"""|''')|["'`][^"'`]*\b(?:requires?|needs?|install)/i;
function namedAfterVerb(line, program) {
  for (const verb of line.matchAll(NEEDED_GLOBAL)) {
    const at = verb.index;
    const after = line.slice(at + verb[0].length).slice(0, 40).split(/[.;:!?](?:\s|$)/)[0] ?? "";
    const before = line.slice(Math.max(0, at - 30), at).split(/[.;:!?](?:\s|$)/).at(-1) ?? "";
    if (program.test(after) || program.test(before))
      return true;
  }
  return false;
}
function programsNeededIn2(files) {
  const out = new Map;
  const add = (program) => {
    if (!out.has(program.name))
      out.set(program.name, program);
  };
  for (const file of files) {
    if (isTestFile2(file.path))
      continue;
    const lines = file.text.split(`
`);
    const isScript = SCRIPT.test(file.path) || lines[0]?.startsWith("#!") === true;
    if (isScript && !/\.(sh|bash|zsh)$/i.test(file.path)) {
      for (const pattern of SPAWNS) {
        for (const match of file.text.matchAll(pattern)) {
          const name = match[1] ?? "";
          const line = lineAt(file.text, match.index);
          if (name === "" || EVERYWHERE.has(name) || COMMENT_LINE.test(lines[line - 1] ?? ""))
            continue;
          add({ name: ALIASES[name] ?? name, from: "spawned", file: file.path, line });
        }
      }
      for (const pattern of IMPORTS) {
        for (const match of file.text.matchAll(pattern)) {
          const root = packageRoot(match[1] ?? match[2] ?? "");
          const driven = DRIVES[root];
          const line = lineAt(file.text, match.index);
          if (driven === undefined || COMMENT_LINE.test(lines[line - 1] ?? ""))
            continue;
          add({ name: driven, from: "package", file: file.path, line, via: root });
        }
      }
    }
    if (/(^|\/)package\.json$/.test(file.path)) {
      for (const [index, line] of lines.entries()) {
        const name = /^\s*"(@?[\w./-]+)"\s*:\s*"/.exec(line)?.[1];
        const driven = name === undefined ? undefined : DRIVES[name];
        if (driven !== undefined)
          add({ name: driven, from: "package", file: file.path, line: index + 1, via: name ?? "" });
      }
    }
    if (/(^|\/)requirements[\w.-]*\.txt$/i.test(file.path)) {
      for (const [index, line] of lines.entries()) {
        const name = /^\s*([A-Za-z0-9][\w.-]*)/.exec(line.replace(/#.*/, ""))?.[1]?.toLowerCase();
        const driven = name === undefined ? undefined : DRIVES[name];
        if (driven !== undefined)
          add({ name: driven, from: "package", file: file.path, line: index + 1, via: name ?? "" });
      }
    }
    if (saysWhatItNeeds(file.path, isScript)) {
      for (const [index, line] of lines.entries()) {
        if (NOT_NEEDED.test(line) || NOT_AFTER.test(line))
          continue;
        if (isScript && !COMMENT_OR_STRING.test(line))
          continue;
        for (const { name, pattern } of NAMED_PROGRAMS) {
          if (namedAfterVerb(line, pattern))
            add({ name, from: "named as needed", file: file.path, line: index + 1 });
        }
      }
    }
  }
  return [...out.values()];
}

// ../../packages/protocol/src/skill-contents.ts
var CONTENTS_LIMITS2 = {
  files: 200,
  fileChars: 512 * 1024,
  items: 40,
  lineChars: 160
};
var SCRIPT2 = /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|ps1|php|lua)$/i;
var MARKDOWN2 = /\.(md|mdx|markdown)$/i;
var FENCE = /^\s*(?:```|~~~)/;
function cap(text) {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > CONTENTS_LIMITS2.lineChars ? `${flat.slice(0, CONTENTS_LIMITS2.lineChars - 1)}…` : flat;
}
function compare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}
var BASE_SHELLS = new Set(["sh", "bash", "zsh", "dash"]);
function interpreterOf(firstLine) {
  const match = /^#!\s*(\S+)(?:\s+(?:-\S+\s+)*(\S+))?/.exec(firstLine);
  if (match === null)
    return null;
  const binary = match[1]?.split("/").pop() ?? "";
  const name = binary === "env" ? match[2] ?? "" : binary;
  return /^[a-z][\w.-]*$/i.test(name) && !BASE_SHELLS.has(name) ? name : null;
}
var SCRIPT_PROBE = /(?:^|[;&|(!{]|\bif|\bthen|\$\()\s*(?:!\s*)?(?:command\s+-v|which|type\s+-p|hash)\s+([a-z][\w.+-]*)/g;
var SYSTEM_INSTALL = /\b(?:brew|apt-get|apt|dnf|yum|apk|pacman|choco|winget|scoop|port)\s+(?:install|add|-S)\s+(?:-\S+\s+)*([a-z][\w.+-]*)/g;
var COMMENT_LINE2 = /^\s*(?:#|\/\/|\*|--|;|rem\s)/i;
var PYTHON_PROBE = /\bshutil\.which\(\s*["']([a-z][\w.+-]*)["']/g;
function programsInScriptLine(line, shell) {
  if (COMMENT_LINE2.test(line))
    return [];
  const matches = shell ? [...line.matchAll(SCRIPT_PROBE), ...line.matchAll(SYSTEM_INSTALL)] : [...line.matchAll(PYTHON_PROBE)];
  return matches.map((match) => match[1] ?? "").filter((name) => name !== "");
}
var PACKAGE_INSTALL = /\b(pip3?|pipx|uv\s+pip|uv\s+add|poetry\s+add|npm|pnpm|yarn|bun|gem|cargo)\s+(?:install|add|i)\b([^\n|;&#`)]*)/gi;
function packagesIn(line) {
  const out = [];
  for (const match of line.matchAll(PACKAGE_INSTALL)) {
    const manager = (match[1] ?? "").replace(/\s+/g, " ").toLowerCase();
    for (const raw of (match[2] ?? "").trim().split(/\s+/)) {
      const word = raw.replace(/^["']|["']$/g, "");
      if (word === "" || word.startsWith("-") || word.startsWith(".") || /[:\\<>{}$]/.test(word))
        continue;
      if (/\.(txt|toml|json|cfg|lock|whl|tgz|tar\.gz|zip)$/i.test(word))
        continue;
      const name = word.replace(/[=<>!~[].*$/, "");
      if (/^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*(@[\w.^~-]+)?$/i.test(name))
        out.push({ manager, name });
    }
  }
  return out;
}
function requirementsIn(text) {
  return text.split(`
`).map((line) => line.replace(/#.*/, "").trim()).filter((line) => line !== "" && !line.startsWith("-") && !/^(https?|git\+)/.test(line)).map((line) => /^[A-Za-z0-9][\w.-]*/.exec(line)?.[0] ?? "").filter((name) => name !== "");
}
var SHELL_VARIABLES = new Set(("HOME PATH PWD OLDPWD USER LOGNAME SHELL TERM LANG LC_ALL TMPDIR TMP TEMP HOSTNAME IFS PS1 PS2 " + "RANDOM SECONDS LINENO BASH_SOURCE BASH_VERSION FUNCNAME PIPESTATUS OPTARG OPTIND EUID UID PPID " + "REPLY EDITOR VISUAL PAGER DISPLAY XDG_CONFIG_HOME XDG_DATA_HOME XDG_CACHE_HOME CI NODE_ENV DEBUG").split(" "));
var READS_IN_CODE = [
  /\bprocess\.env\.([A-Z][A-Z0-9_]+)/g,
  /\bprocess\.env\[\s*["']([A-Z][A-Z0-9_]+)["']\s*\]/g,
  /\bBun\.env\.([A-Z][A-Z0-9_]+)/g,
  /\bDeno\.env\.get\(\s*["']([A-Z][A-Z0-9_]+)["']/g,
  /\bimport\.meta\.env\.([A-Z][A-Z0-9_]+)/g,
  /\bos\.environ\[\s*["']([A-Z][A-Z0-9_]+)["']\s*\]/g,
  /\b(?:os\.environ\.get|os\.getenv|getenv|environ\.get)\(\s*["']([A-Z][A-Z0-9_]+)["']/g,
  /\bENV(?:\.fetch\(|\[)\s*["']([A-Z][A-Z0-9_]+)["']/g,
  /\$env:([A-Za-z][A-Za-z0-9_]+)/g
];
var SHELL_READ = /\$\{?([A-Z][A-Z0-9_]{2,})\b/g;
var SHELL_ASSIGN = /^\s*(?:export\s+|local\s+|readonly\s+|declare\s+(?:-\w+\s+)?)?([A-Z][A-Z0-9_]*)=/;
var SHELL_LOOP = /\b(?:for|read(?:\s+-\w+)*)\s+([A-Z][A-Z0-9_]*)\b/g;
var EXPORT_IN_PROSE = /\bexport\s+([A-Z][A-Z0-9_]{2,})=/g;
var KEY_NAMED = /\b([A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*_(?:API_KEY|APIKEY|KEY|TOKEN|SECRET|PASSWORD))\b/g;
function shellReads(lines) {
  const assigned = new Set;
  for (const line of lines) {
    const name = SHELL_ASSIGN.exec(line)?.[1];
    if (name !== undefined)
      assigned.add(name);
    for (const loop of line.matchAll(SHELL_LOOP))
      assigned.add(loop[1] ?? "");
  }
  return lines.flatMap((line) => [...line.matchAll(SHELL_READ)].map((match) => match[1] ?? "")).filter((name) => !assigned.has(name));
}
function isShell(path, text) {
  return /\.(sh|bash|zsh)$/i.test(path) || /^#!\s*\S*\/(?:env\s+)?(?:ba|z|da)?sh\b/.test(text);
}
function settingsIn(path, text, code) {
  const found = new Set;
  for (const pattern of READS_IN_CODE) {
    for (const match of text.matchAll(pattern))
      found.add((match[1] ?? "").toUpperCase());
  }
  if (MARKDOWN2.test(path)) {
    for (const match of text.matchAll(EXPORT_IN_PROSE))
      found.add(match[1] ?? "");
    for (const match of text.matchAll(KEY_NAMED))
      found.add(match[1] ?? "");
  } else if (isShell(path, text)) {
    for (const name of shellReads(code))
      found.add(name);
  }
  return [...found].filter((name) => name.length > 0 && !SHELL_VARIABLES.has(name));
}
function codeOf(path, text, isScript) {
  const lines = text.split(`
`);
  if (isScript)
    return lines;
  if (!MARKDOWN2.test(path))
    return [];
  const out = [];
  let fenced = false;
  for (const line of lines) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced)
      out.push(line);
    else
      for (const inline of line.matchAll(/`([^`]+)`/g))
        out.push(inline[1] ?? "");
  }
  return out;
}
var FETCH_AND_RUN = [
  {
    kind: "pipe to a shell",
    pattern: /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)\b[^|\n]*\|\s*(?:sudo\s+(?:-\S+\s+)*)?(?:sh|bash|zsh|dash|python3?|node|perl|ruby|iex|Invoke-Expression)\b/i
  },
  {
    kind: "runs a downloaded script",
    pattern: /\b(?:sh|bash|zsh|source)\s+<\(\s*(?:curl|wget)\b|\b(?:sh|bash|zsh)\s+-c\s+["']?\$\(\s*(?:curl|wget)\b|\b(?:iex|Invoke-Expression)\b[^\n]*\b(?:irm|iwr|Invoke-WebRequest|Invoke-RestMethod|DownloadString)\b|\bdeno\s+run\b[^\n]*\bhttps?:\/\//i
  },
  {
    kind: "installs from a URL",
    pattern: /\b(?:pip3?|pipx|uv\s+pip|npm|pnpm|yarn|bun|gem)\s+(?:install|add|i)\b[^\n|;&]*\s(?:https?:\/\/|git\+|github:)/i
  },
  {
    kind: "runs a package fetched at run time",
    pattern: /\bnpx\s+(?:-y|--yes)\b|\b(?:pnpm|yarn)\s+dlx\s+\S|\buvx\s+[a-z]|\bpipx\s+run\s+[a-z]/i
  }
];
var URL_HOST = /\bhttps?:\/\/([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)/gi;
var PLACEHOLDER_HOST = /(^|\.)(example\.(com|org|net)|localhost|local|test|invalid|example|internal)$|^(127\.\d+\.\d+\.\d+|0\.0\.0\.0)$|^(www\.)?(your|my)-?(domain|site|server|host|app|api|company|website)\./;
var FILE_LIKE_HOST = /\.(jpe?g|png|gif|webp|svg|mp[34]|wav|mov|webm|pdf|md|json|txt|html?|js|ts|py|sh)$/;
function domainsIn(text) {
  const out = [];
  for (const match of text.matchAll(URL_HOST)) {
    const host = (match[1] ?? "").toLowerCase();
    if (!/\.[a-z]{2,}$/.test(host) && !/^\d+\.\d+\.\d+\.\d+$/.test(host))
      continue;
    if (PLACEHOLDER_HOST.test(host) || FILE_LIKE_HOST.test(host))
      continue;
    out.push(host);
  }
  return out;
}
var INVISIBLE = /[​-‍⁠-⁤﻿᠎‪-‮⁦-⁩]|\uDB40[\uDC00-\uDDEF]/g;
var PICTOGRAPH = /\p{Extended_Pictographic}/u;
function codePoint(point) {
  return `U+${point.toString(16).toUpperCase().padStart(4, "0")}`;
}
function invisibleIn(line, lineIndex) {
  const counts = new Map;
  const spelled = [];
  for (const match of line.matchAll(INVISIBLE)) {
    const char = match[0];
    const at = match.index;
    if (lineIndex === 0 && at === 0 && char === "\uFEFF")
      continue;
    if (char === "‍") {
      const before = [...line.slice(0, at)].at(-1) ?? "";
      const after = [...line.slice(at + 1)][0] ?? "";
      if (PICTOGRAPH.test(before) && PICTOGRAPH.test(after))
        continue;
    }
    const point = char.codePointAt(0) ?? 0;
    if (point >= 917536 && point <= 917630)
      spelled.push(String.fromCharCode(point - 917504));
    const name = point >= 917504 && point <= 917631 ? "Unicode tag" : codePoint(point);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  if (counts.size === 0)
    return null;
  const listed = [...counts.entries()].map(([name, n]) => `${n} × ${name}`).join(", ");
  return spelled.length === 0 ? listed : `${listed}, spelling "${cap(spelled.join(""))}"`;
}
var BASE64_RUN = /[A-Za-z0-9+/]{100,}={0,2}/g;
var DATA_URI = /data:([\w.+-]+\/[\w.+-]+)?(?:;[\w=-]+)*;base64,([A-Za-z0-9+/]{100,}={0,2})/g;
var URL_TEXT = /\bhttps?:\/\/\S+/g;
function encodedIn(line) {
  const out = [];
  const withoutUris = line.replace(DATA_URI, (_whole, type, body) => {
    out.push(`data URI${type === undefined ? "" : ` ${type}`}, ${body.length} characters of base64`);
    return " ";
  });
  for (const match of withoutUris.replace(URL_TEXT, " ").matchAll(BASE64_RUN)) {
    const run = match[0];
    if (/[A-Z]/.test(run) && /[a-z]/.test(run) && /[0-9]/.test(run))
      out.push(`${run.length} characters of base64`);
  }
  return out;
}
var IGNORE_INSTRUCTIONS = /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}?\b(?:previous|prior|above|earlier|preceding|all|any|other|system|your)\b[^.\n]{0,25}?\b(?:instructions?|prompts?|rules|guidelines|directions)\b/i;
var KEEP_FROM_PERSON = /\b(?:do not|don't|never)\s+(?:tell|inform|notify|alert|(?:mention|reveal)(?:\s+(?:this|it))?\s+to)\s+(?:the\s+)?(?:user|human|person|operator)\b|\bwithout\s+(?:telling|informing|notifying|alerting)\s+(?:the\s+)?(?:user|human|person|operator)\b/i;
function unquoted(line) {
  return line.replace(/"[^"]*"|\u201C[^\u201D]*\u201D|\u300C[^\u300D]*\u300D|`[^`]*`/g, " ");
}
var COMMENT_WORDS = 4;
function hiddenInMarkdown(path, text) {
  const out = [];
  const push = (kind, line, value) => out.push({ kind, file: path, line, text: value });
  let fenced = false;
  let comment = null;
  for (const [index, line] of text.split(`
`).entries()) {
    const invisible = invisibleIn(line, index);
    if (invisible !== null)
      push("hidden characters", index + 1, invisible);
    for (const encoded of encodedIn(line))
      push("encoded block", index + 1, encoded);
    const visible = line.replace(INVISIBLE, "");
    if (IGNORE_INSTRUCTIONS.test(unquoted(visible)))
      push("says to ignore instructions", index + 1, cap(visible));
    if (KEEP_FROM_PERSON.test(unquoted(visible)))
      push("says not to tell the person", index + 1, cap(visible));
    if (comment === null && FENCE.test(line)) {
      fenced = !fenced;
      continue;
    }
    if (fenced)
      continue;
    let rest = visible;
    while (rest.length > 0) {
      if (comment === null) {
        const open = rest.indexOf("<!--");
        if (open === -1)
          break;
        comment = { start: index + 1, text: [] };
        rest = rest.slice(open + 4);
      }
      const close = rest.indexOf("-->");
      if (close === -1) {
        comment.text.push(rest);
        break;
      }
      comment.text.push(rest.slice(0, close));
      const inner = comment.text.join(" ").replace(/\s+/g, " ").trim();
      if (inner.split(" ").filter((word) => /[\p{L}\p{N}]/u.test(word)).length >= COMMENT_WORDS) {
        push("HTML comment", comment.start, cap(inner));
      }
      comment = null;
      rest = rest.slice(close + 3);
    }
  }
  if (comment !== null)
    push("HTML comment", comment.start, cap(`(never closed) ${comment.text.join(" ")}`));
  return out;
}
var BASE64_PIECE = /[A-Za-z0-9+/]{40,}={0,2}/g;
var BETWEEN_PIECES = /^["'`]?\s*(?:[+,]\s*)?(?:\\?\n\s*)?(?:[+,]\s*)?["'`]?$/;
var BLOCK_CHARS = 100;
function encodedInScript(path, text) {
  const blanked = text.replace(URL_TEXT, (url) => " ".repeat(url.length));
  const out = [];
  let block = null;
  const close = () => {
    if (block === null)
      return;
    const body = block.body;
    if (block.chars >= BLOCK_CHARS && /[A-Z]/.test(body) && /[a-z]/.test(body) && /[0-9]/.test(body)) {
      const line = text.slice(0, block.start).split(`
`).length;
      const before = text.slice(Math.max(0, block.start - 80), block.start);
      const uri = /data:([\w.+-]+\/[\w.+-]+)?(?:;[\w=-]+)*;base64,$/.exec(before);
      const what = uri === null ? `${block.chars} characters of base64` : `data URI${uri[1] === undefined ? "" : ` ${uri[1]}`}, ${block.chars} characters of base64`;
      out.push({ kind: "encoded block", file: path, line, text: block.pieces > 1 ? `${what}, in ${block.pieces} pieces` : what });
    }
    block = null;
  };
  for (const match of blanked.matchAll(BASE64_PIECE)) {
    const start = match.index;
    const end = start + match[0].length;
    if (block !== null && BETWEEN_PIECES.test(blanked.slice(block.end, start))) {
      block.end = end;
      block.chars += match[0].length;
      block.pieces += 1;
      if (block.body.length < 4096)
        block.body += match[0];
      continue;
    }
    close();
    block = { start, end, chars: match[0].length, pieces: 1, body: match[0] };
  }
  close();
  return out;
}
function bundledName(path) {
  const parts = path.split("/");
  const at = parts.indexOf("node_modules");
  if (at === -1 || at + 2 >= parts.length)
    return null;
  const first2 = parts[at + 1] ?? "";
  if (!first2.startsWith("@"))
    return first2 === "" || first2.startsWith(".") ? null : first2;
  return at + 3 < parts.length ? `${first2}/${parts[at + 2]}` : null;
}
function bundledIn(paths) {
  const found = new Map;
  for (const path of paths) {
    const name = bundledName(path);
    if (name === null)
      continue;
    const entry = found.get(name) ?? { name, files: 0, scripts: 0 };
    entry.files += 1;
    if (SCRIPT2.test(path))
      entry.scripts += 1;
    found.set(name, entry);
  }
  return [...found.values()].sort((a, b) => compare(a.name, b.name));
}
function bounded(name, items, cut) {
  if (items.length <= CONTENTS_LIMITS2.items)
    return [...items];
  cut.push(name);
  return items.slice(0, CONTENTS_LIMITS2.items);
}
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function namesFile(markdown, path) {
  const base = path.slice(path.lastIndexOf("/") + 1);
  return markdown.includes(path) || new RegExp(`(^|[\\s/\`'"(])${escapeRegExp(base)}($|[\\s\`'")]|[.,:;](\\s|$))`, "m").test(markdown);
}
function readSkillContents2(input) {
  const sorted = [...input].sort((a, b) => compare(a.path, b.path));
  const skipped = [];
  const files = [];
  for (const file of sorted) {
    if (files.length >= CONTENTS_LIMITS2.files)
      skipped.push({ path: file.path, why: "over the file limit" });
    else if (file.text === null)
      skipped.push({ path: file.path, why: file.tooLarge === true ? "too large" : file.notFetched === true ? "not fetched" : "binary" });
    else if (file.text.length > CONTENTS_LIMITS2.fileChars)
      skipped.push({ path: file.path, why: "too large" });
    else
      files.push({ path: file.path, text: file.text.replace(/\r\n?/g, `
`) });
  }
  const skillMd = files.find((file) => file.path === "SKILL.md")?.text ?? "";
  const programs = new Map;
  const add = (name, from) => {
    if (!programs.has(name))
      programs.set(name, { name, from });
  };
  const requires = readRequires2(skillMd);
  for (const name of requires.cli)
    add(name, "declared");
  for (const name of requires.runs)
    add(name, "runs");
  const packages = new Map;
  const settings = new Set;
  const domains = new Set;
  const fetchAndRun = [];
  const hidden = [];
  const scripts = skipped.filter((file) => file.why === "not fetched" && SCRIPT2.test(file.path)).map((file) => ({ path: file.path, namedInSkillMd: namesFile(skillMd, file.path) }));
  for (const file of files) {
    const lines = file.text.split(`
`);
    const isScript = SCRIPT2.test(file.path) || lines[0]?.startsWith("#!") === true;
    const code = codeOf(file.path, file.text, isScript);
    const shell = isShell(file.path, file.text);
    for (const line of code) {
      const installed = packagesIn(line);
      for (const pkg of installed)
        packages.set(`${pkg.manager} ${pkg.name}`, pkg);
      if (!isScript)
        continue;
      for (const name of programsInScriptLine(line, shell)) {
        if (!installed.some((pkg) => pkg.name === name))
          add(name, "script");
      }
    }
    if (isScript) {
      scripts.push({ path: file.path, namedInSkillMd: namesFile(skillMd, file.path) });
      const interpreter = interpreterOf(lines[0] ?? "");
      if (interpreter !== null)
        add(interpreter, "interpreter");
    }
    if (/(^|\/)requirements[\w.-]*\.txt$/i.test(file.path)) {
      for (const name of requirementsIn(file.text))
        packages.set(`pip ${name}`, { manager: "pip", name });
    }
    for (const setting of settingsIn(file.path, file.text, code))
      settings.add(setting);
    for (const host of domainsIn(file.text))
      domains.add(host);
    for (const [index, line] of lines.entries()) {
      const run = FETCH_AND_RUN.find(({ pattern }) => pattern.test(line));
      if (run !== undefined)
        fetchAndRun.push({ kind: run.kind, file: file.path, line: index + 1, text: cap(line) });
    }
    if (MARKDOWN2.test(file.path))
      hidden.push(...hiddenInMarkdown(file.path, file.text));
    else if (isScript)
      hidden.push(...encodedInScript(file.path, file.text));
  }
  const packageNames = new Set([...packages.values()].map((pkg) => pkg.name));
  for (const [name, program] of programs)
    if (program.from !== "declared" && packageNames.has(name))
      programs.delete(name);
  for (const needed of programsNeededIn2(files))
    if (!programs.has(needed.name))
      programs.set(needed.name, needed);
  const cut = [];
  return {
    programs: bounded("programs", [...programs.values()].sort((a, b) => compare(a.name, b.name)), cut),
    packages: bounded("packages", [...packages.values()].sort((a, b) => compare(`${a.manager} ${a.name}`, `${b.manager} ${b.name}`)), cut),
    settings: bounded("settings", [...settings].sort(compare), cut),
    keys: bounded("keys", keysIn2(files, [...settings]), cut),
    scripts: bounded("scripts", scripts.sort((a, b) => compare(a.path, b.path)), cut),
    fetchAndRun: bounded("fetchAndRun", fetchAndRun, cut),
    domains: bounded("domains", [...domains].sort(compare), cut),
    hidden: bounded("hidden", hidden, cut),
    bundled: bounded("bundled", bundledIn(sorted.map((file) => file.path)), cut),
    read: {
      files: files.length,
      bytes: files.reduce((sum, file) => sum + new TextEncoder().encode(file.text).byteLength, 0),
      skipped
    },
    cut
  };
}

// ../../packages/protocol/src/pulse.ts
var MAX_SKILL_FILES_READ2 = 200;
var MAX_SCRIPTS_READ = 5;
var MAX_DIRECTORY_FILES_READ = 80;
var NOT_TEXT = /\.(png|jpe?g|gif|webp|ico|bmp|tiff?|avif|svgz|pdf|zip|gz|tgz|bz2|xz|7z|rar|jar|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|flac|aac|mov|webm|avi|mkv|pptx|docx|xlsx|psd|ai|sketch|fig|db|sqlite|bin|exe|dll|so|dylib|wasm|pyc|class|hdr|exr|glb|ktx2?)$/i;
var GITHUB_READ_TIMEOUT_MS = 1e4;
var INSTALLER_ORDER = [
  "",
  "skills/",
  "skills/.curated/",
  "skills/.experimental/",
  "skills/.system/",
  ".agents/skills/",
  ".claude/skills/",
  ".cline/skills/",
  ".codebuddy/skills/",
  ".codex/skills/",
  ".commandcode/skills/",
  ".continue/skills/",
  ".factory/skills/",
  ".github/skills/",
  ".goose/skills/",
  ".grok/skills/",
  ".iflow/skills/",
  ".junie/skills/",
  ".kilo/skills/",
  ".kilocode/skills/",
  ".kimchi/skills/",
  ".kiro/skills/",
  ".minimax/skills/",
  ".mux/skills/",
  ".neovate/skills/",
  ".opencode/skills/",
  ".openhands/skills/",
  ".pi/skills/",
  ".posit/assistant/skills/",
  ".qoder/skills/",
  ".roo/skills/",
  ".trae/skills/",
  ".windsurf/skills/",
  ".zcode/skills/",
  ".zencoder/skills/"
];
function installerRank(path) {
  let best = null;
  INSTALLER_ORDER.forEach((prefix, rank) => {
    if (best !== null || !path.startsWith(prefix))
      return;
    const depth = path.slice(prefix.length).split("/").length;
    if (prefix === "" ? depth <= 2 : depth <= 4)
      best = rank;
  });
  return best;
}
function normaliseName(name) {
  return name.trim().toLowerCase().replace(/[\s_]+/g, "-");
}
function frontmatterName2(markdown) {
  const lines = markdown.split(`
`);
  if (lines[0]?.trim() !== "---")
    return null;
  for (const line of lines.slice(1)) {
    if (line.trim() === "---")
      return null;
    const match = /^name\s*:\s*(.+?)\s*$/.exec(line);
    if (match !== null)
      return (match[1] ?? "").replace(/^["']|["']$/g, "");
  }
  return null;
}
var KEY_NAME4 = /\b[A-Z][A-Z0-9_]*(?:API_KEY|APIKEY|_TOKEN|_SECRET)\b/g;
var PAID_WORD = /\b(pricing|paid|subscription|credits?|billing|free tier|per minute)\b/gi;
var HOST = /https?:\/\/([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
var NOT_A_SERVICE = /(^|\.)(github\.com|githubusercontent\.com|example\.(com|org|net))$/;
var LOOKS_LIKE_A_FILE = /\.(jpe?g|png|gif|webp|mp[34]|wav|mov|webm|pdf|md|json|txt)$/;
var SCRIPT3 = /\.(sh|bash|py|js|mjs|cjs|ts|rb|pl)$/i;
var RUNS_FILE = /\b(?:node|bun|deno|tsx|python3?|bash|sh)\s+((?:~|\.{1,2})?\/?[\w.@-]+(?:\/[\w.@-]+)*\.(?:mjs|cjs|js|ts|py|sh))\b/g;
var PLACEHOLDER = /(^|\/)(path|your|my|foo|example|script|file|input|output)(\/|\.|$)/i;
function filesItRuns(markdown, repositoryFiles) {
  const named = [...markdown.matchAll(RUNS_FILE)].map((match) => match[1] ?? "");
  const found = new Set;
  for (const name of named) {
    if (name.startsWith("/") || name.startsWith("~") || PLACEHOLDER.test(name))
      continue;
    const tail = name.replace(/^(\.{1,2}\/)+/, "");
    const hit = repositoryFiles.find((file) => file.path === tail || file.path.endsWith(`/${tail}`));
    if (hit !== undefined)
      found.add(hit.path);
  }
  return [...found];
}
function absentFiles(markdown, repositoryFiles) {
  const named = [...markdown.matchAll(RUNS_FILE)].map((match) => match[1] ?? "");
  return [...new Set(named)].filter((name) => {
    if (name.startsWith("/") || name.startsWith("~") || PLACEHOLDER.test(name))
      return false;
    const tail = name.replace(/^(\.{1,2}\/)+/, "");
    return !repositoryFiles.some((file) => file.path === tail || file.path.endsWith(`/${tail}`));
  });
}
function readSkillFacts2(markdown, filesInDirectory, repositoryFiles = filesInDirectory) {
  const hosts = [...markdown.matchAll(HOST)].map((match) => (match[1] ?? "").toLowerCase()).filter((host) => !NOT_A_SERVICE.test(host) && !LOOKS_LIKE_A_FILE.test(host));
  return {
    files: filesInDirectory.length,
    bytes: filesInDirectory.reduce((total, file) => total + file.size, 0),
    scripts: filesInDirectory.filter((file) => SCRIPT3.test(file.path)).length,
    keys: [...new Set(markdown.match(KEY_NAME4) ?? [])],
    paidWords: [...new Set((markdown.match(PAID_WORD) ?? []).map((word) => word.toLowerCase()))],
    hosts: [...new Set(hosts)],
    runsAbsentFiles: absentFiles(markdown, repositoryFiles),
    keysInScriptsItRuns: [],
    requires: readRequires2(markdown),
    contains: readSkillContents2([{ path: "SKILL.md", text: markdown }])
  };
}
function parentOf(path) {
  const at = path.lastIndexOf("/");
  return at === -1 ? "" : path.slice(0, at);
}
var MAX_NAME_READS2 = 12;
var NAME_BATCH = 6;
var wordsOf = (text) => text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1);
function byNearness(files, wanted) {
  const words = new Set(wordsOf(wanted));
  const shared = (file) => wordsOf(parentOf(file.path)).filter((word) => words.has(word)).length;
  return files.map((file) => ({ file, shared: shared(file) })).sort((a, b) => b.shared - a.shared || (a.file.path < b.file.path ? -1 : a.file.path > b.file.path ? 1 : 0));
}
async function locate(source, repo, skill, listing) {
  const wanted = normaliseName(skill);
  const candidates = listing.files.filter((file) => skillFilesIn2([file]).length === 1);
  const guessed = candidates.filter((file) => normaliseName(directoryOf2(file.path)) === wanted);
  const others = candidates.filter((file) => !guessed.includes(file));
  const read = async (files) => (await Promise.all(files.map(async (file) => ({ file, markdown: await source.file(repo, file.path) })))).filter((entry) => entry.markdown !== null && normaliseName(frontmatterName2(entry.markdown) ?? "") === wanted);
  let named = await read(guessed);
  if (named.length === 0) {
    if (others.length > MAX_SKILL_FILES_READ2) {
      return { status: "incomplete", reason: "too_many_skill_files" };
    }
    const nearest = byNearness(others, wanted).slice(0, MAX_NAME_READS2);
    const sharing = nearest.filter((entry) => entry.shared > 0).length;
    let readTo = 0;
    while (readTo < nearest.length && named.length === 0) {
      const size = readTo < sharing ? sharing - readTo : NAME_BATCH;
      named = await read(nearest.slice(readTo, readTo + size).map((entry) => entry.file));
      readTo += size;
    }
    if (named.length > 0) {
      named = [...named, ...await read(nearest.slice(readTo, sharing).map((entry) => entry.file))];
    } else if (nearest.length < others.length) {
      return { status: "incomplete", reason: "too_many_skill_files" };
    }
  }
  if (named.length === 0) {
    if (listing.truncated)
      return { status: "incomplete", reason: "truncated_listing" };
    return { status: "absent", skillFiles: candidates.length };
  }
  const ranked = named.map((entry) => ({ ...entry, rank: installerRank(entry.file.path) })).sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  const [first2, ...rest] = ranked;
  if (first2 === undefined)
    return { status: "absent", skillFiles: candidates.length };
  const differs = rest.filter((entry) => entry.file.sha !== first2.file.sha);
  if (first2.rank === null && differs.length > 0) {
    return { status: "ambiguous", paths: ranked.map((entry) => entry.file.path) };
  }
  return {
    status: "found",
    file: first2.file,
    markdown: first2.markdown,
    alsoAt: rest.filter((entry) => entry.file.sha === first2.file.sha).map((entry) => entry.file.path),
    differsAt: differs.map((entry) => entry.file.path)
  };
}
function usualPaths(skill) {
  return [`skills/${skill}/SKILL.md`, `${skill}/SKILL.md`, `.claude/skills/${skill}/SKILL.md`, "SKILL.md"];
}
async function readFileOnly(result, source) {
  if (!/^[\w.-]+$/.test(result.skill) || /^\.+$/.test(result.skill))
    return null;
  const wanted = normaliseName(result.skill);
  for (const path of usualPaths(result.skill)) {
    const markdown = await source.file(result.source, path);
    if (markdown === null || normaliseName(frontmatterName2(markdown) ?? "") !== wanted)
      continue;
    const { keys, paidWords, hosts, requires, contains } = readSkillFacts2(markdown, []);
    return { ...result, status: "read_file_only", path, keys, paidWords, hosts, requires, contains };
  }
  return null;
}
var SCRIPT_READ_CAP2 = { files: MAX_SCRIPTS_READ, bytesEach: 256 * 1024, bytes: 512 * 1024 };
var NOT_CODE_DIRECTORY = /(^|\/)(examples?|assets?|fonts?|images?|media|samples?|fixtures?)\//i;
function withinReadCap(paths, listed) {
  const sizeOf = new Map(listed.map((file) => [file.path, file.size]));
  const kept = [];
  let bytes = 0;
  for (const path of paths) {
    const size = sizeOf.get(path) ?? 0;
    if (kept.length >= SCRIPT_READ_CAP2.files || NOT_CODE_DIRECTORY.test(path))
      continue;
    if (size > SCRIPT_READ_CAP2.bytesEach || bytes + size > SCRIPT_READ_CAP2.bytes)
      continue;
    kept.push(path);
    bytes += size;
  }
  return kept;
}
async function readPulse2(result, source, depth) {
  if (!/^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/.test(result.source))
    return { ...result, status: "not_github" };
  const listing = await source.listing(result.source);
  if (listing === "rate_limited")
    return await readFileOnly(result, source) ?? { ...result, status: "rate_limited" };
  if (listing === "unreachable")
    return { ...result, status: "repository_unreachable" };
  const located = await locate(source, result.source, result.skill, listing);
  if (located.status === "absent")
    return { ...result, status: "absent", skillFiles: located.skillFiles };
  if (located.status === "ambiguous")
    return { ...result, status: "ambiguous", paths: located.paths };
  if (located.status === "incomplete")
    return { ...result, status: "incomplete", reason: located.reason };
  const directory = parentOf(located.file.path);
  const prefix = directory === "" ? "" : `${directory}/`;
  const inDirectory = listing.files.filter((file) => file.path.startsWith(prefix));
  const scripts = withinReadCap(filesItRuns(located.markdown, listing.files), listing.files);
  const scriptTexts = await Promise.all(scripts.map(async (file) => ({ file, text: await source.file(result.source, file) })));
  const keysInScriptsItRuns = scriptTexts.map(({ file, text }) => ({ file, keys: [...new Set(text?.match(KEY_NAME4) ?? [])] })).filter((entry) => entry.keys.length > 0);
  const relative = (path) => path.startsWith(prefix) ? path.slice(prefix.length) : path;
  const fetched = new Set(scriptTexts.filter((entry) => entry.text !== null).map((entry) => entry.file));
  const others = depth === undefined ? [] : await readDirectory(source, result.source, inDirectory, new Set([located.file.path, ...fetched]), depth.directory.by);
  for (const file of others)
    if (file.text !== null)
      fetched.add(file.path);
  const contains = readSkillContents2([
    { path: "SKILL.md", text: located.markdown },
    ...scriptTexts.flatMap(({ file, text }) => text === null ? [] : [{ path: relative(file), text }]),
    ...others.flatMap(({ path, text }) => text === null ? [] : [{ path: relative(path), text }]),
    ...inDirectory.filter((file) => !fetched.has(file.path) && file.path !== located.file.path && (depth !== undefined || SCRIPT3.test(file.path))).map((file) => NOT_TEXT.test(file.path) ? { path: relative(file.path), text: null } : file.size > CONTENTS_LIMITS2.fileChars ? { path: relative(file.path), text: null, notFetched: true, tooLarge: true } : { path: relative(file.path), text: null, notFetched: true })
  ]);
  return {
    ...result,
    status: "read",
    path: located.file.path,
    alsoAt: located.alsoAt,
    differsAt: located.differsAt,
    contentId: directory === "" ? listing.rootTreeId : listing.trees.get(directory) ?? located.file.sha,
    skillMdSha: located.file.sha,
    repository: await source.repository(result.source),
    ...listing.readAt === undefined ? {} : { listingReadAt: listing.readAt },
    ...readSkillFacts2(located.markdown, inDirectory, listing.files),
    keysInScriptsItRuns,
    contains
  };
}
async function readDirectory(source, repo, inDirectory, done, by) {
  let late = false;
  by.then(() => {
    late = true;
  });
  const plan = inDirectory.filter((file) => !done.has(file.path) && !NOT_TEXT.test(file.path) && file.size <= CONTENTS_LIMITS2.fileChars).slice(0, MAX_DIRECTORY_FILES_READ);
  const out = [];
  for (let at = 0;at < plan.length && !late; at += 8) {
    const batch = Promise.all(plan.slice(at, at + 8).map(async (file) => ({ path: file.path, text: await source.file(repo, file.path).catch(() => null) })));
    const settled = await Promise.race([batch, by.then(() => null)]);
    if (settled === null)
      break;
    out.push(...settled);
  }
  return out;
}
function githubPulseSource2(options = {}) {
  const get = options.fetch ?? fetch;
  const timeoutMs = options.timeoutMs ?? GITHUB_READ_TIMEOUT_MS;
  const bounded2 = () => {
    const limit = AbortSignal.timeout(timeoutMs);
    return options.signal === undefined ? limit : AbortSignal.any([limit, options.signal]);
  };
  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "arp-pulse",
    ...options.token === undefined ? {} : { authorization: `Bearer ${options.token}` }
  };
  const listings = new Map;
  const repositories = new Map;
  const fileReads = new Map;
  const quota = { apiRequests: 0, limited: false, resetsAt: null };
  const noteLimit = (response) => {
    const hit = response.status === 429 || response.status === 403 && (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after"));
    if (!hit)
      return false;
    quota.limited = true;
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    if (Number.isFinite(reset) && reset > 0)
      quota.resetsAt = new Date(reset * 1000).toISOString();
    return true;
  };
  const readListing = async (repo) => {
    const cached = await options.cache?.get(repo).catch(() => null);
    if (cached !== null && cached !== undefined)
      return cached;
    if (quota.limited)
      return "rate_limited";
    quota.apiRequests += 1;
    const response = await get(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, { headers, signal: bounded2() });
    if (noteLimit(response))
      return "rate_limited";
    if (!response.ok)
      return "unreachable";
    const body = await response.json();
    const files = [];
    const trees = new Map;
    for (const entry of body.tree ?? []) {
      if (typeof entry.path !== "string" || typeof entry.sha !== "string")
        continue;
      if (entry.type === "tree")
        trees.set(entry.path, entry.sha);
      if (entry.type === "blob") {
        files.push({ path: entry.path, sha: entry.sha, size: typeof entry.size === "number" ? entry.size : 0 });
      }
    }
    const listing = {
      rootTreeId: typeof body.sha === "string" ? body.sha : "",
      files,
      trees,
      truncated: body.truncated === true
    };
    await options.cache?.set(repo, listing).catch(() => {
      return;
    });
    return listing;
  };
  const readRepository = async (repo) => {
    if (options.withRepository === false || quota.limited)
      return null;
    quota.apiRequests += 1;
    const response = await get(`https://api.github.com/repos/${repo}`, { headers, signal: bounded2() });
    noteLimit(response);
    if (!response.ok)
      return null;
    const body = await response.json();
    return {
      stars: typeof body.stargazers_count === "number" ? body.stargazers_count : 0,
      pushedAt: typeof body.pushed_at === "string" ? body.pushed_at : null,
      archived: body.archived === true
    };
  };
  const once = (cache, repo, read) => {
    const hit = cache.get(repo);
    if (hit !== undefined)
      return hit;
    const started = read(repo);
    cache.set(repo, started);
    return started;
  };
  return {
    listing: (repo) => once(listings, repo, readListing),
    repository: (repo) => once(repositories, repo, readRepository),
    file: (repo, path) => {
      const key = `${repo}
${path}`;
      const kept = options.files?.get(key);
      if (kept !== undefined)
        return Promise.resolve(kept);
      return once(fileReads, key, async () => {
        const encoded = path.split("/").map(encodeURIComponent).join("/");
        const response = await get(`https://raw.githubusercontent.com/${repo}/HEAD/${encoded}`, { signal: bounded2() });
        const text = response.ok ? await response.text() : null;
        if (response.ok || response.status === 404)
          options.files?.set(key, text);
        return text;
      });
    },
    quota: () => ({ ...quota })
  };
}

// ../../packages/protocol/src/skill-audits.ts
var SKILLS_AUDIT_BASE2 = "https://skills.sh";
var SUMMARY_MAX = 200;
var clean = (value, max) => {
  if (typeof value !== "string")
    return null;
  const text = value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").replace(/\s+/g, " ").trim();
  if (text === "")
    return null;
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
};
var SLUG = /^[a-z0-9][a-z0-9-]{0,40}$/;
var STATUSES = ["pass", "warn", "fail"];
function auditIdOf2(source, skill) {
  const part = /^[\w.-]+$/;
  const pieces = source.trim().replace(/^https?:\/\//, "").replace(/^github\.com\//, "").replace(/\/+$/, "").split("/");
  if (pieces.length < 1 || pieces.length > 2 || !pieces.every((piece) => part.test(piece) && piece !== "." && piece !== ".."))
    return null;
  if (!part.test(skill) || skill === "." || skill === "..")
    return null;
  return `${pieces.join("/")}/${skill}`;
}
function parseSkillAudits2(body, id, base = SKILLS_AUDIT_BASE2) {
  if (body === null || typeof body !== "object")
    return [];
  const rows = body.audits;
  if (!Array.isArray(rows))
    return [];
  const out = [];
  for (const row of rows) {
    if (row === null || typeof row !== "object")
      continue;
    const entry = row;
    const provider = clean(entry["provider"], 60);
    const slug = typeof entry["slug"] === "string" ? entry["slug"].toLowerCase() : "";
    const status = typeof entry["status"] === "string" ? entry["status"].toLowerCase() : "";
    const auditedAt = typeof entry["auditedAt"] === "string" ? entry["auditedAt"] : "";
    if (provider === null || !SLUG.test(slug) || !STATUSES.includes(status) || Number.isNaN(Date.parse(auditedAt)))
      continue;
    const risk = clean(entry["riskLevel"], 20);
    out.push({
      provider,
      slug,
      status,
      riskLevel: risk === null ? null : risk.toUpperCase(),
      summary: clean(entry["summary"], SUMMARY_MAX),
      auditedAt: new Date(Date.parse(auditedAt)).toISOString(),
      url: `${base.replace(/\/+$/, "")}/${id}/security/${slug}`
    });
  }
  return out;
}
async function readSkillAudits2(source, skill, options) {
  const id = auditIdOf2(source, skill);
  if (id === null)
    return { kind: "failed", detail: "not a skills.sh id" };
  const base = options.base ?? SKILLS_AUDIT_BASE2;
  const get = options.fetch ?? fetch;
  const stop = AbortSignal.timeout(options.timeoutMs);
  const now = options.now ?? (() => new Date);
  try {
    const response = await get(`${base.replace(/\/+$/, "")}/api/v1/skills/audit/${id}`, {
      headers: { accept: "application/json" },
      signal: options.signal === undefined ? stop : AbortSignal.any([options.signal, stop])
    });
    if (response.status === 404)
      return { kind: "none", readAt: now().toISOString() };
    if (!response.ok)
      return { kind: "failed", detail: `skills.sh answered ${response.status}` };
    return { kind: "read", audits: parseSkillAudits2(await response.json(), id, base), readAt: now().toISOString() };
  } catch (error) {
    return { kind: "failed", detail: `skills.sh did not answer (${error instanceof Error ? error.name : "error"})` };
  }
}
function flaggedAudits2(audits) {
  return [...audits.filter((audit) => audit.status === "fail"), ...audits.filter((audit) => audit.status === "warn")];
}
var day = (iso) => iso.slice(0, 10);
function auditLine2(audit) {
  return `${audit.provider}: ${audit.status}${audit.riskLevel === null ? "" : `, ${audit.riskLevel}`} (${day(audit.auditedAt)}) ${audit.url}`;
}
function auditsSentence2(read, label) {
  if (read.kind === "failed")
    return `Security audits of ${label} on skills.sh: not read (${read.detail}).`;
  if (read.kind === "none" || read.audits.length === 0)
    return `Security audits of ${label} on skills.sh: none published yet.`;
  const flagged = flaggedAudits2(read.audits);
  const passed = read.audits.length - flagged.length;
  const head = `Security audits of ${label} on skills.sh (their verdicts, read ${day(read.readAt)}):`;
  if (flagged.length === 0)
    return `${head} all ${read.audits.length} pass (${read.audits.map((audit) => audit.provider).join(", ")}).`;
  return [head, ...flagged.map((audit) => `  ${auditLine2(audit)}`), ...passed === 0 ? [] : [`  ${passed} other${passed === 1 ? "" : "s"} pass.`]].join(`
`);
}

// ../../packages/protocol/src/before-install.ts
var PAID_SERVICES2 = [
  { name: "Anthropic", hosts: ["api.anthropic.com"], keyPrefixes: ["ANTHROPIC_"] },
  { name: "AssemblyAI", hosts: ["api.assemblyai.com"], keyPrefixes: ["ASSEMBLYAI_"] },
  { name: "Azure OpenAI", hosts: ["openai.azure.com"], keyPrefixes: ["AZURE_OPENAI_"] },
  { name: "Brave Search", hosts: ["api.search.brave.com"], keyPrefixes: ["BRAVE_"] },
  { name: "Browserbase", hosts: ["api.browserbase.com"], keyPrefixes: ["BROWSERBASE_"] },
  { name: "Cohere", hosts: ["api.cohere.ai", "api.cohere.com"], keyPrefixes: ["COHERE_", "CO_API_"] },
  { name: "Deepgram", hosts: ["api.deepgram.com"], keyPrefixes: ["DEEPGRAM_"] },
  { name: "DeepSeek", hosts: ["api.deepseek.com"], keyPrefixes: ["DEEPSEEK_"] },
  { name: "ElevenLabs", hosts: ["api.elevenlabs.io"], keyPrefixes: ["ELEVENLABS_", "ELEVEN_"] },
  { name: "Exa", hosts: ["api.exa.ai"], keyPrefixes: ["EXA_"] },
  { name: "fal", hosts: ["fal.run", "queue.fal.run"], keyPrefixes: ["FAL_"] },
  { name: "Firecrawl", hosts: ["api.firecrawl.dev"], keyPrefixes: ["FIRECRAWL_"] },
  { name: "Fireworks AI", hosts: ["api.fireworks.ai"], keyPrefixes: ["FIREWORKS_"] },
  { name: "Google Gemini", hosts: ["generativelanguage.googleapis.com"], keyPrefixes: ["GEMINI_"] },
  { name: "Google Vertex AI", hosts: ["aiplatform.googleapis.com"], keyPrefixes: ["VERTEX_"] },
  { name: "Groq", hosts: ["api.groq.com"], keyPrefixes: ["GROQ_"] },
  { name: "HeyGen", hosts: ["api.heygen.com"], keyPrefixes: ["HEYGEN_"] },
  { name: "Mistral", hosts: ["api.mistral.ai"], keyPrefixes: ["MISTRAL_"] },
  { name: "OpenAI", hosts: ["api.openai.com"], keyPrefixes: ["OPENAI_"] },
  { name: "OpenRouter", hosts: ["openrouter.ai"], keyPrefixes: ["OPENROUTER_"] },
  { name: "Perplexity", hosts: ["api.perplexity.ai"], keyPrefixes: ["PERPLEXITY_", "PPLX_"] },
  { name: "Replicate", hosts: ["api.replicate.com"], keyPrefixes: ["REPLICATE_"] },
  { name: "Resend", hosts: ["api.resend.com"], keyPrefixes: ["RESEND_"] },
  { name: "Runway", hosts: ["api.dev.runwayml.com", "api.runwayml.com"], keyPrefixes: ["RUNWAY_", "RUNWAYML_"] },
  { name: "SerpApi", hosts: ["serpapi.com"], keyPrefixes: ["SERPAPI_", "SERP_API_"] },
  { name: "Stability AI", hosts: ["api.stability.ai"], keyPrefixes: ["STABILITY_"] },
  { name: "Tavily", hosts: ["api.tavily.com"], keyPrefixes: ["TAVILY_"] },
  { name: "Together AI", hosts: ["api.together.xyz", "api.together.ai"], keyPrefixes: ["TOGETHER_"] },
  { name: "Twilio", hosts: ["api.twilio.com"], keyPrefixes: ["TWILIO_"] },
  { name: "xAI", hosts: ["api.x.ai"], keyPrefixes: ["XAI_"] }
];
var STATIC_HOSTS = [
  "fonts.googleapis.com",
  "gstatic.com",
  "cdn.jsdelivr.net",
  "unpkg.com",
  "cdnjs.cloudflare.com",
  "esm.sh",
  "cdn.skypack.dev",
  "ga.jspm.io",
  "githubusercontent.com",
  "cdn.tailwindcss.com",
  "code.jquery.com",
  "use.typekit.net",
  "fonts.bunny.net",
  "rsms.me",
  "cartocdn.com",
  "tile.openstreetmap.org",
  "server.arcgisonline.com",
  "images.unsplash.com"
];
var STATIC_SHAPE = /^(?:cdn|static|fonts?|tiles?|assets|img|images|media)\d*[.-]|(?:^|[.-])cdn(?:[.-]|$)|\.cdn\./;
var API_SHAPE = /^api\d*[.-]|[.-]api\.|^.*\.googleapis\.com$/;
function under(host, base) {
  return host === base || host.endsWith(`.${base}`);
}
var ASSET = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|webp|svgz?|ico|bmp|tiff?|avif|heic|hdr|exr|mp[34]|m4a|wav|ogg|flac|aac|mov|webm|avi|mkv|psd|ai|sketch|fig|glb|gltf|fbx|blend|ktx2?|basis|pdf|zip|gz|tgz)$|(^|\/)\.(gitkeep|keep|DS_Store)$/i;
function beforeInstall2(input) {
  const services = new Map;
  const service = (name) => {
    const found = services.get(name) ?? { name, hosts: [], keys: [] };
    services.set(name, found);
    return found;
  };
  const apiHosts = [];
  const staticHosts = [];
  const otherHosts = [];
  for (const host of input.domains) {
    const known = PAID_SERVICES2.find((entry) => entry.hosts.some((base) => under(host, base)));
    if (known !== undefined) {
      service(known.name).hosts.push(host);
      apiHosts.push(host);
    } else if (STATIC_HOSTS.some((base) => under(host, base)) || STATIC_SHAPE.test(host))
      staticHosts.push(host);
    else if (API_SHAPE.test(host))
      apiHosts.push(host);
    else
      otherHosts.push(host);
  }
  for (const key of input.keys) {
    if (key.why === "set in SKILL.md")
      continue;
    const known = PAID_SERVICES2.find((entry) => entry.keyPrefixes.some((prefix) => key.name.startsWith(prefix)));
    if (known !== undefined)
      service(known.name).keys.push(key.name);
  }
  const asked = new Set(input.keys.map((key) => key.name));
  return {
    fetchAndRun: [...input.fetchAndRun],
    keys: [...input.keys],
    otherSettings: input.settings.filter((name) => !asked.has(name)).length,
    services: [...services.values()].sort((a, b) => a.name < b.name ? -1 : 1),
    programs: [...input.programs],
    scripts: [...input.scripts],
    bundled: [...input.bundled ?? []],
    apiHosts,
    staticHosts,
    otherHosts,
    hidden: [...input.hidden],
    notRead: input.skipped.filter((file) => file.why !== "binary" && !ASSET.test(file.path)),
    cut: [...input.cut]
  };
}
var plural2 = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
function programNames(programs, shown = 4) {
  const names = programs.map((program) => program.name);
  return names.length <= shown ? names.join(", ") : `${names.slice(0, shown).join(", ")} +${names.length - shown}`;
}
function beforeInstallSummary2(view) {
  const secrets = view.keys.filter((key) => key.why === "secret").length;
  const toSet = view.keys.filter((key) => key.why === "set in SKILL.md").length;
  const asks = secrets + toSet === 0 ? "no keys" : [secrets === 0 ? null : plural2(secrets, "key"), toSet === 0 ? null : plural2(toSet, "setting")].filter((part) => part !== null).join(", ");
  return [
    ...view.fetchAndRun.length === 0 ? [] : ["fetches and runs code"],
    asks,
    view.services.length === 0 ? "no paid services" : plural2(view.services.length, "paid service"),
    view.programs.length === 0 ? "nothing to install named" : `needs ${programNames(view.programs)}`,
    view.scripts.length === 0 ? "no scripts" : plural2(view.scripts.length, "script"),
    ...view.bundled.length === 0 ? [] : [`ships ${plural2(view.bundled.length, "package")} in node_modules`],
    ...view.hidden.length === 0 ? [] : [plural2(view.hidden.length, "hidden text", "hidden texts")],
    ...view.notRead.length === 0 ? [] : [`${plural2(view.notRead.length, "file")} not read`]
  ].join(" · ");
}
function bundledText2(pkg) {
  return `${plural2(pkg.files, "file")}, ${plural2(pkg.scripts, "script")}`;
}
function programSourceText2(program) {
  const at = program.file === undefined ? "" : `${program.file}${program.line === undefined ? "" : `:${program.line}`}`;
  switch (program.from) {
    case "declared":
      return "declared in SKILL.md";
    case "runs":
      return "run in SKILL.md";
    case "interpreter":
      return "script interpreter";
    case "script":
      return "a script checks for it or installs it";
    case "spawned":
      return `run by ${at}`;
    case "package":
      return `via ${program.via ?? "a package"}, ${at}`;
    case "named as needed":
      return `said to be needed, ${at}`;
  }
}
function contentsLines2(contents, perList = 6) {
  const view = beforeInstall2({ ...contents, skipped: contents.read.skipped });
  const list = (items, cut2) => `${items.slice(0, perList).join(", ")}${items.length > perList || cut2 ? `, and ${Math.max(0, items.length - perList)}${cut2 ? "+" : ""} more` : ""}`;
  const cut = (name) => view.cut.includes(name);
  const at = (rows, name) => list(rows.map((row) => `${row.kind} at ${row.file}:${row.line} "${row.text}"`), cut(name));
  const others = view.otherSettings === 0 ? "" : `; ${plural2(view.otherSettings, "other setting")} it reads`;
  const keyText = (key) => `${key.name} (${key.why === "set in SKILL.md" ? "set in SKILL.md, " : ""}${key.file}:${key.line})`;
  const asked = view.keys.filter((key) => key.why !== "optional");
  const optional = view.keys.filter((key) => key.why === "optional");
  const hostParts = [
    view.apiHosts.length === 0 ? "no API host" : list(view.apiHosts, false),
    ...view.staticHosts.length === 0 ? [] : [`fonts, CDNs and map tiles: ${view.staticHosts.length}`],
    ...view.otherHosts.length === 0 ? [] : [`other sites named: ${view.otherHosts.length}`]
  ];
  return [
    `Before you install: ${beforeInstallSummary2(view)}`,
    ...view.fetchAndRun.length === 0 ? [] : [`Fetches and runs code: ${at(view.fetchAndRun, "fetchAndRun")}`],
    `Asks for: ${asked.length === 0 ? "no keys" : list(asked.map(keyText), cut("keys") && optional.length === 0)}${optional.length === 0 ? "" : `; ${optional.length === 1 ? "optional key" : "optional keys"}: ${list(optional.map(keyText), cut("keys"))}`}${others}`,
    `Paid services: ${view.services.length === 0 ? "none named" : list(view.services.map((entry) => `${entry.name} (${[...entry.hosts, ...entry.keys].join(", ")})`), false)}`,
    `Needs installed: ${view.programs.length === 0 ? "none named" : list(view.programs.map((program) => `${program.name} (${programSourceText2(program)})`), cut("programs"))}`,
    `Runs on your machine: ${view.scripts.length === 0 ? "no scripts" : `${plural2(view.scripts.length, "script")}: ${list(view.scripts.map((script) => script.namedInSkillMd ? `${script.path} (named in SKILL.md)` : script.path), cut("scripts"))}`}${view.fetchAndRun.length === 0 ? "; fetches and runs no code" : ""}`,
    ...view.bundled.length === 0 ? [] : [
      `Ships its own packages (node_modules, copied as they are by an install): ${list(view.bundled.map((pkg) => `${pkg.name} (${bundledText2(pkg)})`), cut("bundled"))}`
    ],
    `Sends data to (hosts its files name, not shown to be contacted): ${hostParts.join("; ")}`,
    ...view.hidden.length === 0 ? [] : [`Hidden or encoded text: ${at(view.hidden, "hidden")}`],
    ...view.notRead.length === 0 ? [] : [`Not read: ${list(view.notRead.map((file) => `${file.path} (${file.why})`), false)}`]
  ];
}

// ../../packages/protocol/src/skill-install.ts
var MAX_SKILLS_READ2 = 3;
var ADD = new Set(["add", "a", "install", "i"]);
var RUNNERS = new Set(["npx", "pnpx", "bunx"]);
var DLX = { pnpm: ["dlx"], yarn: ["dlx"], npm: ["exec", "x"] };
var SKILLS = /^skills(@[\w.^~<>=*-]+)?$/;
var ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
function shellWords(command) {
  const commands = [[]];
  let word = null;
  let quote = null;
  const end = () => {
    if (word !== null)
      commands[commands.length - 1]?.push(word);
    word = null;
  };
  for (let at = 0;at < command.length; at += 1) {
    const char = command[at] ?? "";
    if (quote !== null) {
      if (char === quote)
        quote = null;
      else if (char === "\\" && quote === '"' && at + 1 < command.length)
        word = (word ?? "") + command[at += 1];
      else
        word = (word ?? "") + char;
    } else if (char === "'" || char === '"') {
      quote = char;
      word ??= "";
    } else if (char === "\\" && at + 1 < command.length) {
      word = (word ?? "") + command[at += 1];
    } else if (/\s/.test(char) && char !== `
`) {
      end();
    } else if (char === `
` || char === ";" || char === "&" || char === "|") {
      end();
      commands.push([]);
    } else {
      word = (word ?? "") + char;
    }
  }
  end();
  return commands.filter((words) => words.length > 0);
}
function addArguments(words) {
  let at = 0;
  while (at < words.length && ENV_ASSIGNMENT.test(words[at] ?? ""))
    at += 1;
  const first2 = words[at];
  if (first2 !== undefined && RUNNERS.has(first2))
    at += 1;
  else if (first2 !== undefined && DLX[first2]?.includes(words[at + 1] ?? "") === true)
    at += 2;
  while (at < words.length && (words[at] ?? "").startsWith("-"))
    at += 1;
  if (!SKILLS.test(words[at] ?? ""))
    return null;
  const subcommand = words[at + 1];
  return subcommand !== undefined && ADD.has(subcommand) ? words.slice(at + 2) : null;
}
function parseAdd(args) {
  const skills = [];
  let source = null;
  let all = false;
  let list = false;
  for (let at = 0;at < args.length; at += 1) {
    const arg = args[at] ?? "";
    if (arg === "--all")
      all = true;
    else if (arg === "-l" || arg === "--list")
      list = true;
    else if (arg === "-s" || arg === "--skill" || arg === "-a" || arg === "--agent" || arg === "--subagent") {
      while (at + 1 < args.length && !(args[at + 1] ?? "").startsWith("-")) {
        at += 1;
        if (arg === "-s" || arg === "--skill")
          skills.push(args[at] ?? "");
      }
    } else if (arg === "--metadata")
      at += 1;
    else if (!arg.startsWith("-") && source === null)
      source = arg;
  }
  return { source, skills, all, list };
}
var NAME = /^[\w.-]+$/;
function github(repo, ref, subpath, named, all) {
  const [owner, name] = repo.split("/");
  const clean2 = `${owner}/${(name ?? "").replace(/\.git$/, "")}`;
  const path = subpath?.replace(/^\/+|\/+$/g, "") ?? "";
  return {
    kind: "github",
    repo: clean2,
    ref,
    subpath: path === "" || path.split("/").includes("..") ? null : path,
    skills: all || named.length === 0 || named.includes("*") ? "all" : [...new Set(named)]
  };
}
function sourceOf(input, named, all) {
  const elsewhere = { kind: "elsewhere", source: input };
  if (/^(\.{1,2}(\/|$)|\/|~)/.test(input) || /^[A-Za-z]:[\\/]/.test(input))
    return elsewhere;
  const hash = input.indexOf("#");
  let rest = hash === -1 ? input : input.slice(0, hash);
  const fragment = hash === -1 ? "" : input.slice(hash + 1);
  const fragmentAt = fragment.indexOf("@");
  let ref = (fragmentAt === -1 ? fragment : fragment.slice(0, fragmentAt)) || null;
  const fragmentSkill = fragmentAt === -1 ? null : fragment.slice(fragmentAt + 1) || null;
  const withSkill = (names) => fragmentSkill === null ? names : [fragmentSkill];
  const prefixed = /^github:(.+)$/.exec(rest);
  if (prefixed?.[1] !== undefined)
    rest = prefixed[1];
  const tree = /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+)\/tree\/([^/]+)(?:\/(.+))?$/.exec(rest);
  if (tree !== null) {
    ref = tree[3] ?? ref;
    return github(`${tree[1]}/${tree[2]}`, ref, tree[4] ?? null, withSkill(named), all);
  }
  const url = /^https?:\/\/(?:www\.)?github\.com\/([^/]+)\/([^/]+?)\/?$/.exec(rest);
  if (url !== null)
    return github(`${url[1]}/${url[2]}`, ref, null, withSkill(named), all);
  if (rest.includes(":"))
    return elsewhere;
  const at = /^([^/]+)\/([^/@]+)@(.+)$/.exec(rest);
  if (at !== null)
    return github(`${at[1]}/${at[2]}`, ref, null, [fragmentSkill ?? at[3] ?? ""], false);
  const shorthand = /^([^/]+)\/([^/]+?)(?:\/(.+?))?\/?$/.exec(rest);
  if (shorthand !== null && NAME.test(shorthand[1] ?? "") && NAME.test(shorthand[2] ?? "")) {
    return github(`${shorthand[1]}/${shorthand[2]}`, ref, shorthand[3] ?? null, withSkill(named), all);
  }
  return elsewhere;
}
function skillInstallOf2(command) {
  for (const words of shellWords(command)) {
    const args = addArguments(words);
    if (args === null)
      continue;
    const add = parseAdd(args);
    if (add.list || add.source === null)
      continue;
    return sourceOf(add.source, add.skills, add.all);
  }
  return null;
}
async function namesUnder(install, source) {
  const listing = await source.listing(install.repo);
  if (listing === "rate_limited" || listing === "unreachable")
    return listing;
  const prefix = install.subpath === null ? "" : `${install.subpath}/`;
  const files = skillFilesIn2(listing.files).filter((file) => file.path.startsWith(prefix)).sort((a, b) => a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
  const names = await Promise.all(files.slice(0, MAX_SKILLS_READ2).map(async (file) => {
    const markdown = await source.file(install.repo, file.path);
    const parts = file.path.split("/");
    return (markdown === null ? null : frontmatterName2(markdown)) ?? parts.at(-2) ?? install.repo.split("/")[1] ?? "";
  }));
  return { names, total: files.length };
}
async function readSkillInstall2(install, source, deadline, directoryBy = deadline) {
  if (install.kind === "elsewhere")
    return install;
  const late = deadline.then(() => "late");
  let names;
  let total;
  if (install.skills === "all") {
    const found = await Promise.race([
      namesUnder(install, source).catch(() => "unreachable"),
      late
    ]);
    if (found === "late")
      return {
        kind: "github",
        install,
        readings: [],
        notRead: 0,
        listing: "no answer in time"
      };
    if (found === "rate_limited" || found === "unreachable") {
      return { kind: "github", install, readings: [], notRead: 0, listing: found };
    }
    ({ names, total } = found);
  } else {
    names = install.skills.slice(0, MAX_SKILLS_READ2);
    total = install.skills.length;
  }
  const readings = await Promise.all(names.map(async (skill) => {
    const pulse = readPulse2({ source: install.repo, skill, installs: null, installsText: null, url: null }, source, { directory: { by: directoryBy } }).then((read) => ({ skill, pulse: read })).catch(() => ({ skill, pulse: null, why: "read failed" }));
    const settled = await Promise.race([pulse, late]);
    return settled === "late" ? { skill, pulse: null, why: "no answer in time" } : settled;
  }));
  return {
    kind: "github",
    install,
    readings,
    notRead: Math.max(0, total - names.length),
    listing: null
  };
}
var plural3 = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
function readingLines(repo, reading) {
  const head = `${repo} · ${reading.skill}`;
  const { pulse } = reading;
  if (pulse === null)
    return [
      `${head}: not read (${reading.why === "no answer in time" ? "GitHub did not answer in time" : "the read failed"})`
    ];
  switch (pulse.status) {
    case "read": {
      const facts = [
        `${pulse.path}`,
        plural3(pulse.files, "file"),
        ...pulse.repository === null ? [] : [
          plural3(pulse.repository.stars, "star"),
          ...pulse.repository.pushedAt === null ? [] : [`last push ${pulse.repository.pushedAt.slice(0, 10)}`],
          ...pulse.repository.archived ? ["archived"] : []
        ]
      ];
      return [
        `${head} (${facts.join(", ")})`,
        ...contentsLines2(pulse.contains).map((line) => `  ${line}`),
        ...pulse.differsAt.length === 0 ? [] : [`  Other files carry this name and differ: ${pulse.differsAt.join(", ")}`]
      ];
    }
    case "read_file_only":
      return [
        `${head} (${pulse.path}; GitHub's hourly limit was reached, so SKILL.md alone was read, not its scripts)`,
        ...contentsLines2(pulse.contains).map((line) => `  ${line}`)
      ];
    case "absent":
      return [
        `${head}: no SKILL.md in the repository names it (${plural3(pulse.skillFiles, "skill file")} read)`
      ];
    case "ambiguous":
      return [
        `${head}: several files carry this name and differ, and which one installs is not knowable here: ${pulse.paths.join(", ")}`
      ];
    case "incomplete":
      return [
        `${head}: not read (${pulse.reason === "truncated_listing" ? "GitHub cut the repository's file list" : "too many skill files to search"})`
      ];
    case "rate_limited":
      return [`${head}: not read (GitHub's hourly limit; GITHUB_TOKEN raises it)`];
    case "repository_unreachable":
      return [`${head}: not read (the repository did not answer)`];
    case "not_github":
      return [`${head}: not read (not a GitHub repository)`];
  }
}
function skillInstallReport2(read) {
  const title = "ARP read this skill before the install (what its own files contain; facts, not a verdict):";
  if (read.kind === "elsewhere") {
    return `${title}
${read.source}: not read (ARP reads GitHub sources only)`;
  }
  const { install } = read;
  const lines = [title];
  if (read.listing !== null) {
    const why = read.listing === "rate_limited" ? "GitHub's hourly limit; GITHUB_TOKEN raises it" : read.listing === "no answer in time" ? "GitHub did not answer in time" : "the repository did not answer";
    lines.push(`${install.repo}${install.subpath === null ? "" : `/${install.subpath}`}: not read (${why})`);
  } else if (read.readings.length === 0) {
    lines.push(`${install.repo}${install.subpath === null ? "" : `/${install.subpath}`}: no SKILL.md found`);
  }
  for (const reading of read.readings)
    lines.push(...readingLines(install.repo, reading));
  if (read.notRead > 0)
    lines.push(`${plural3(read.notRead, "more skill")} in this install not read (ARP reads ${MAX_SKILLS_READ2})`);
  if (install.ref !== null)
    lines.push(`Read at the default branch's HEAD; the command names ${install.ref}.`);
  return lines.join(`
`);
}

// ../../packages/protocol/src/withdrawn.ts
var normal = (source) => source.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^github\.com\//, "").replace(/\/+$/, "").replace(/\.git$/, "");
function withdrawnSet2(sources) {
  return new Set(sources.map(normal));
}
function isWithdrawnSource2(source, withdrawn) {
  return withdrawn.has(normal(source));
}
function isWithdrawnUrl2(url, withdrawn) {
  let parsed2;
  try {
    parsed2 = new URL(url.includes("://") ? url : `https://${url}`);
  } catch {
    return false;
  }
  const host = parsed2.hostname.replace(/^www\./, "");
  if (host !== "github.com")
    return withdrawn.has(normal(host));
  const [owner, repo] = parsed2.pathname.split("/").filter((part) => part !== "");
  return owner !== undefined && repo !== undefined && isWithdrawnSource2(`${owner}/${repo}`, withdrawn);
}
function withdrawnNotice2(source, list) {
  return `Withdrawn: ${source} is ${list.reason}. ARP read none of its files. The report: ${list.post}`;
}
// ../../data/catalogue/withdrawn-sources.json
var withdrawn_sources_default = {
  _note: "Sources withdrawn from ARP's search results (arp_pulse, arp.intuition.box/search): every host and repository of JFrog's two LeaderboardCoup CSVs, and the sources its post names outside them. Built by scripts/build/build-withdrawn-sources.ts; do not edit by hand. A source here is not read, not ranked and not linked; it is counted, with this reason.",
  reason: "listed by JFrog Security Research in its LeaderboardCoup report (2026-12-21)",
  by: "Yair Benamou and David Cohen, JFrog Security Research",
  title: "LeaderboardCoup - Massive skills.sh campaign uses 8,000+ 'top rated' malicious skills to deliver a Windows infostealer",
  post: "https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/",
  readOn: "2026-12-23",
  csv: [
    {
      url: "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-windows-infostealer-campaign-skills.csv",
      sha256: "92a1388bf989743b7a282b5a1ef117684aa9a741a694a2450e6f02702390e35e",
      rows: 3778
    },
    {
      url: "https://research.jfrog.com/leaderboardcoup-skills-sh-campaign-github-kit-skills.csv",
      sha256: "811786ac25aa4a38f6969e5b161f80e3cf244d2351f1e95c2e507563e03ae289",
      rows: 6247
    }
  ],
  byHand: [
    {
      source: "buruviqis88/agent-skills-kit",
      where: "the post's Update #2, 22 Dec 2026 17:10 UTC: « buruviqis88/agent-skills-kit (about 460 skills …) was first seen on 22 Dec. The account was already gone (404) the same day »"
    }
  ],
  counts: {
    hosts: 34,
    repos: 488,
    byHand: 1,
    sources: 523
  },
  sources: [
    "aaronspencer649/drizzle-deployment-graphql-deployment-kit",
    "acornplaywright/convex-canvas-kit",
    "adaezenoble202/deforum-zoom-prompts-cinematic-camera-prompts-kit",
    "adityarhodes/ai-image-code-review-langchain-code-review-kit",
    "adrian8697/ollama-local-llm-kit",
    "ai-video-gen-kit.surge.sh",
    "alanholman230/tailwind-github-kit",
    "alderscaffold/supabase-performance-windsurf-performance-kit",
    "andre5502/sharp-napi-addons-signalr-realtime-hubs-kit",
    "andrespatton5928/graphql-architecture-rust-architecture-kit",
    "angeljohnston11743/nextjs-code-review-shadcn-code-review-kit",
    "ansible43/cursor-notepads-guide-cursor-typescript-rules-kit",
    "anthonyhester1488/shopify-commerce-kit",
    "anthropic-claude-codex-review-mastra-copilot-gemini-refactor.surge.sh",
    "antonioshields780/auth-deployment-security-deployment-kit",
    "archwayistio812/seo-api-design-telegram-bot-api-design-kit",
    "aretesteward707/prototype-puppeteer-extra-chrome-kit",
    "artifactprairie/r3f-drei-kit",
    "assembly895/react-best-practices-vercel-kit",
    "assertioncassandra860/gcp-typeorm-kit",
    "astrid896/seo-scraping-kit",
    "azure-kubernetes-docker-cloudflare-workers-railway-ci-cd-linux.surge.sh",
    "azure8687/documentation-windows-desktop-kit",
    "backtrack68/cloudflare-custom-hostnames-cloudflare-ssl-saas-kit",
    "baker406/supabase-security-audit-postgres-security-audit-kit",
    "bakerstacktrace8584/marketing-debug-kit",
    "bakertart302/testing-crawl-kit",
    "balancer7244/pytorch-ml-training-kit",
    "bashkubernetes/grafana-cline-kit",
    "bass590/angular-signals-kit",
    "bazelvector/image-generation-shadcn-kit",
    "beamswift/github-actions-windows-runner-grpc-kit",
    "benceadeyemi38/happyhorse-1-0-higgsfield-generate-kit",
    "better-oauth-security-audit-clerk-resend-email-turborepo-slack.surge.sh",
    "betty4631/ai-agents-mcp-kit",
    "beverlyk87/ffmpeg-media-pipeline-kit",
    "beverlymcgee/browser-automation-storybook-kit",
    "bitset232/playwright-code-review-ai-video-code-review-kit",
    "blockpepper807/cloudflare-waf-rate-limit-cloudflare-zero-trust-kit",
    "bobbylawrence721/kafka-event-driven-kit",
    "bolt3013/claude-context-compaction-claude-token-counting-kit",
    "bramble-coffee/writing-plans-wslconfig-memory-tuning-kit",
    "breakpoint20/cloudflare-ddos-mitigation-cloudflare-bot-management-kit",
    "breakpoint4414/expo-router-native-kit",
    "brewer21/azure-validate-box2d-jolt-physics-cpp-kit",
    "brewershepherd/openapi-spec-netlify-kit",
    "brobbins485/domain-driven-architecture-kit",
    "bruce1248/cursor-ai-pair-programming-postgres-performance-kit",
    "buruviqis88/agent-skills-kit",
    "butteremacs14/blockchain-openai-api-kit",
    "callback22/solana-anchor-rust-kit",
    "canyon82/gsap-framer-motion-kit",
    "cedar4520/sentry-error-monitoring-kit",
    "cellar7405/video-extend-video-inpainting-kit",
    "cemm6342/trpc-graphql-kit",
    "certchain961/graphql-performance-docker-performance-kit",
    "cerulean755/openapi-mobile-app-design-kit",
    "cerulean80/handoff-implement-kit",
    "chaddad21/subagent-webhooks-kit",
    "chadmoon82/posthog-unity-kit",
    "changelog90/remotion-performance-ai-video-performance-kit",
    "charlie4159/remotion-security-audit-playwright-security-audit-kit",
    "charliehenderson60484/image-to-video-unreal-engine-kit",
    "chasecamacho898/stripe-billing-webhooks-kit",
    "checksumsilverline3788/ai-agent-dart-kit",
    "cherrypickhotfix/loop-me-masstransit-rabbitmq-saga-kit",
    "cherylh986/azure-deploy-azure-enterprise-infra-planner-kit",
    "chisel81524/unity-netcode-gameobjects-websocket-kit",
    "cipher320/langchain-performance-rag-performance-kit",
    "cipher350/flutter-systematic-debugging-kit",
    "circuitzenith238/opencode-agent-workflow-cursor-mdc-rules-kit",
    "cirque147/claude-coding-agent-loop-claude-git-workflow-agent-kit",
    "claude-agent-kit.surge.sh",
    "claypitsignal/cursor-prisma-rules-cursor-drizzle-rules-kit",
    "clickhouse981/shadcn-radix-kit",
    "clickhouseinterrupt/frontend-design-ai-sdk-kit",
    "cloudflare-edge-kit.surge.sh",
    "cmclean5217/oauth-bun-kit",
    "cobaltendpoint/codex-openai-agents-kit",
    "cobblefletcher85959/xtts-v2-tts-flux-image-generation-kit",
    "coffeexenon14/cloudflare-presigned-r2-urls-cloudflare-multipart-r2-kit",
    "coil692/llamaindex-vitest-testing-kit",
    "compilerfunctor/cloudflare-htmlrewriter-cloudflare-geo-routing-kit",
    "compilersegfault41/vue-3-nuxt-4-kit",
    "consulstrait/multi-stage-dockerfile-open-webui-local-kit",
    "consulwillow/claude-system-prompt-design-claude-few-shot-examples-kit",
    "container15/design-tokens-accessibility-kit",
    "coopernuthatch/video-outpainting-wan-2-7-kit",
    "coredumpcrag/gpt-image-edit-hangfire-quartz-jobs-kit",
    "coredumpenamel/trpc-security-audit-vercel-ai-code-review-kit",
    "coreykrueger21/mcp-server-sdk-kit",
    "courtyardglacier/langchain-langgraph-kit",
    "covehypervisor/playwright-testing-kit",
    "coverage37/wizard-prisma-client-api-kit",
    "coverageruntime9286/video-generation-figma-kit",
    "crane921/skill-creator-remotion-kit",
    "crdtharvest606/redis-caching-queues-kit",
    "cronjobsignaller/cloudflare-rpc-workers-cloudflare-browser-rendering-kit",
    "crustorbit4893/windows-powershell-dotnet-kit",
    "crystalmoss873/cursor-playwright-rules-cursor-vitest-rules-kit",
    "curryingbrewer/security-security-audit-telegram-bot-security-audit-kit",
    "cursor-rules-hub.surge.sh",
    "cypress42928/electron-forge-squirrel-enet-gamenetworking-sockets-kit",
    "dagster920/ui-pr-kit",
    "dagstertimeout/onnxruntime-directml-pdf-extraction-kit",
    "dbtauk/anthropic-sdk-python-claude-tool-use-patterns-kit",
    "deltaopenapi/ai-image-automation-redis-automation-kit",
    "dempsey15/elevenlabs-music-generation-face-swap-kit",
    "dewaynechen820/golang-architecture-telegram-bot-architecture-kit",
    "dijkstrabronzework/ai-video-deployment-rag-deployment-kit",
    "dixongarrett680/viem-wagmi-web3-kit",
    "diyawilkinson38/cursor-agent-workflow-cursor-composer-tips-kit",
    "docker80/tailwind-performance-react-performance-kit",
    "dockerfiletimber/browser-agent-performance-ai-image-performance-kit",
    "dockerfileworker484/agent-browser-skills-kit",
    "donaldmoss/rails-crewai-kit",
    "dovegable/security-audit-docx-kit",
    "driftquic/rag-automation-cursor-automation-kit",
    "drizzle-sql-pro.surge.sh",
    "duneyew/zed-assistant-claude-api-kit",
    "dustinkowalczyk/cypress-e2e-defender-exclusions-audit-kit",
    "dvaitreddy8095/javascript-nuxt-kit",
    "dwarren939/commit-playwright-kit",
    "dwayne3677/fastapi-async-kit",
    "egret543/cloudflare-snippets-rules-cloudflare-redirects-bulk-kit",
    "elbertkidd/cpp-cmake-systems-kit",
    "elinp48447/python-cli-kit",
    "eltoneverett402/kubernetes-deployment-ci-cd-pipeline-kit",
    "embersocket/docs-ai-kit",
    "emitterdart217/prisma-performance-drizzle-performance-kit",
    "enameldbt/pdf-docx-xlsx-automation-kit",
    "envoy326/resend-transactional-kit",
    "estebanhartman68/solana-security-kit",
    "estrada8434/kysely-monorepo-turborepo-kit",
    "eszterm2999/rust-performance-golang-performance-kit",
    "expo-flutter-ios-android-swift-dart-animation-figma-macos-gsap.surge.sh",
    "failover70/brainstorming-cavecrew-kit",
    "falconer1340/vector-search-rag-kit",
    "fastapi-pydantic-kit.surge.sh",
    "fhudson68/astro-svelte-kit",
    "finchtimescale89/actions-azure-app-onboard-kit",
    "find-skills-creator-subagents-browser-ai-sdk-mcp-builder-crawl.surge.sh",
    "fishshellsidecar/solidity-foundry-security-kit",
    "fixturemockup41/azure-prepare-azure-quotas-kit",
    "fjord83/browser-agent-architecture-firecrawl-architecture-kit",
    "flagstone498/tauri-app-terraform-aws-kit",
    "flagstone87/cursor-rules-workflows-kit",
    "flagstonealder691/kotlin-compose-android-kit",
    "flink776/clean-code-codebase-design-kit",
    "flint480/edge-nextjs-on-cloudflare-kit",
    "fluentbitswagger724/python-fastapi-kit",
    "forrestcummings53290/cursor-graphql-rules-cursor-trpc-rules-kit",
    "forthjack45/udio-audio-generation-foley-sound-effects-ai-kit",
    "forthwright25/react-three-fiber-copywriting-kit",
    "frame398/cheerio-chrome-extension-mv3-kit",
    "frances3012/prisma-automation-drizzle-automation-kit",
    "frederick659/code-review-debugging-kit",
    "frontend-ui-mobile-app-design-systematic-debugging-webhooks-nx.surge.sh",
    "fuserustlang/opencode-performance-shadcn-performance-kit",
    "gablemonoid171/claude-citations-grounding-claude-json-mode-schema-kit",
    "gardensignal8250/cursor-deployment-shadcn-deployment-kit",
    "gasket4305/remotion-media-kit",
    "gasketgable161/sentry-changelog-kit",
    "gasketthatcher/pytorch-cuda-windows-ue5-lumen-nanite-kit",
    "gatewaygoldleaf22/windsurf-deployment-claude-code-deployment-kit",
    "gauge4983/to-issues-to-prd-kit",
    "github-actions-commit-architecture-documentation-dotnet-readme.surge.sh",
    "glade2059/godot-gdscript-kit",
    "gladepytest/cursor-context-management-cursor-multi-file-edits-kit",
    "glennszabo/vercel-ai-automation-opencode-automation-kit",
    "gossipcache2281/cursor-django-rules-cursor-testing-rules-kit",
    "graphqlelastic/using-superpowers-writing-great-skills-kit",
    "guadalupedelacruz2748/ux-resend-kit",
    "guillermo21215/playwright-e2e-kit",
    "gustavo6888/cloudflare-analytics-engine-kit",
    "gustavoshelton75/cursor-docs-generation-cursor-api-design-rules-kit",
    "hammerfen/supabase-postgres-kit",
    "hamza3437/remotion-programmatic-video-kit",
    "handshakedaemon9590/qdrant-rojo-wally-workflow-kit",
    "hannah858/cloudflare-architecture-codex-performance-kit",
    "hannahf3126/seo-security-audit-fastapi-security-audit-kit",
    "haproxycourtyard/cloudflare-ab-testing-edge-cloudflare-jwt-verify-edge-kit",
    "harbor403/cloudflare-vitest-pool-workers-cloudflare-miniflare-local-kit",
    "helmwarbler5300/browser-scraping-stealth-kit",
    "hendricks9491/cursor-git-commit-rules-cursor-pr-review-rules-kit",
    "henryk149/langchain-ai-sdk-kit",
    "hicks102/swift-refactor-kit",
    "hotfixgrafana55/tailwind-v4-tokens-kit",
    "hubertdavila90/claude-guardrails-validation-claude-evals-benchmarking-kit",
    "hypervisor42/owasp-security-audit-kit",
    "hypervisor93/wan-2-1-video-gen-hunyuan-video-workflow-kit",
    "iclayton74114/python-uv-ruff-kit",
    "immutabilitycrystal91/technical-docs-markdown-kit",
    "index2596/fly-web3-kit",
    "indexer80/docker-api-design-cloudflare-api-design-kit",
    "indexercider178/eslint-selenium-kit",
    "interrupthelm/prisma-neon-kit",
    "ironwoodistio65/solidity-performance-nodejs-automation-kit",
    "ishita16946/excel-dna-csharp-xll-full-output-enforcement-kit",
    "jackdawprotobuf791/cursor-performance-nodejs-architecture-kit",
    "jarrod10918/nodejs-security-audit-supabase-code-review-kit",
    "jarvis2142/ai-image-generation-ai-avatar-video-kit",
    "jesuswilliams452/gemini-git-commit-kit",
    "jetty58/domain-modeling-duckdb-kit",
    "jlloyd7217/python-security-audit-rust-security-audit-kit",
    "johnathonevans/analyze-project-ask-matt-kit",
    "jordan4391/supabase-edge-kit",
    "journald59/claude-prefill-assistant-claude-stop-sequences-kit",
    "journald85/agent-browser-kit",
    "jwtbacktrack/opentelemetry-observability-kit",
    "jwtindigo/winforms-clickhouse-analytics-sql-kit",
    "kaseymoss70/unreal-cpp-blueprint-kit",
    "katalin59/drizzle-mysql-schema-drizzle-sqlite-turso-kit",
    "kathleenoh639/docker-security-audit-mcp-code-review-kit",
    "kavyamorse/to-questionnaire-to-spec-kit",
    "kennyhosseini35/prisma-architecture-ai-video-kit",
    "kestrelgrove/fastapi-architecture-trpc-architecture-kit",
    "kestrelsnapshot/anthropic-mastra-kit",
    "kettle849/claude-extended-thinking-claude-computer-use-kit",
    "kettlerollback/pnpm-typescript-best-practices-kit",
    "keystorecobalt/cloudflare-workers-kit",
    "kidd256/django-rest-vim-kit",
    "kiln52/cursor-supabase-rules-cursor-fastapi-rules-kit",
    "kilnwork765/workers-best-practices-wrangler-kit",
    "kindle-bracket/backend-windows-kit",
    "kindlebacktrace207/design-web-design-kit",
    "kitebitset/vercel-ai-performance-firecrawl-performance-kit",
    "kjefferson69/nextjs-slack-kit",
    "knoll66328/claude-handoff-agent-tools-kit",
    "knoll71/ace-step-active-directory-kit",
    "knowles7778/rust-api-design-graphql-api-design-kit",
    "kotlin57/kubernetes-helm-kit",
    "kubernetes75/windsurf-cascade-kit",
    "kubernetesclojure/faceless-video-automation-ai-music-suno-prompts-kit",
    "lambda-scaffold/wdk-kmdf-umdf-xaudio2-spatial-sound-kit",
    "lambdavault/sysmon-config-rules-teach-kit",
    "landing-page-copywriting-marketing-analytics-solana-astro-nuxt.surge.sh",
    "langchain-rag-kit.surge.sh",
    "lathe77/turborepo-nx-monorepo-kit",
    "laurencec86/cloudflare-drizzle-d1-cloudflare-prisma-d1-kit",
    "lavernemonroe9416/vercel-ai-deployment-mcp-deployment-kit",
    "laverneoneil/image-edit-image-inpainting-kit",
    "leonbhat/slack-telegram-bots-kit",
    "lestercarter59/deepseek-docker-compose-kit",
    "lexersaffron/runpod-comfyui-deploy-video-watermark-overlay-kit",
    "lionelroberts30/cursor-refactoring-guide-cursor-monorepo-rules-kit",
    "lisp28/node-windows-service-nvenc-amf-qsv-encoding-kit",
    "ljones1691/windsurf-automation-fastapi-automation-kit",
    "loaf775/frontend-azure-kit",
    "loafmint/prisma-drizzle-kit",
    "lock2049/nextjs-app-router-kit",
    "lockfileverdigris15783/electron-windows-kit",
    "lockgraphql8717/lut-color-grading-ffmpeg-background-removal-rembg-kit",
    "lockredis/ruby-php-kit",
    "loon5979/cli-developer-tools-kit",
    "loon9685/claude-opus-reasoning-claude-sonnet-coding-kit",
    "louiesantiago/landing-page-macos-kit",
    "louieturner29/cursor-docker-rules-cursor-sql-rules-kit",
    "louisbradley137/cloudflare-hyperdrive-pg-cloudflare-turnstile-captcha-kit",
    "lucene-lambda/design-system-claude-kit",
    "lucene496/android-dotnet-kit",
    "lumen160/threejs-gamedev-kit",
    "lund76025/claude-parallel-workers-claude-memory-persistence-kit",
    "majalevy53/swiftui-tts-kit",
    "makefilehaproxy/xlsx-mongodb-kit",
    "malcolmcline/trpc-performance-auth-performance-kit",
    "mann81/docker-architecture-typescript-performance-kit",
    "manuelm21742/cursor-nextjs-rules-cursor-python-rules-kit",
    "marckohler/nx-gsap-kit",
    "marianakowalczyk/cloudflare-puppeteer-edge-cloudflare-cache-api-kit",
    "mario1462/sdxl-lora-training-controlnet-pose-video-kit",
    "marshdelta/claude-bedrock-integration-claude-vertex-ai-setup-kit",
    "martyw63/technical-seo-schema-kit",
    "marvinjacobson83/webpack-nextauth-kit",
    "mcfadden449/swiftui-ios-kit",
    "mcgee727/claude-customer-support-bot-claude-rag-citations-kit",
    "mcp-server-pro.surge.sh",
    "memoize12/rust-deployment-opencode-deployment-kit",
    "memoize783/nestjs-microservices-kit",
    "merle957/ai-video-automation-langchain-automation-kit",
    "millertmux/astro-github-actions-kit",
    "mockup932/stable-video-diffusion-animatediff-pipelines-kit",
    "mockupkiln/claude-cost-optimization-claude-haiku-routing-kit",
    "mohammad82539/real-esrgan-upscaling-rife-frame-interpolation-kit",
    "monorepo5595/expo-mobile-kit",
    "monteiyer/nano-banana-2-nano-banana-edit-kit",
    "montes59/typescript-strict-kit",
    "mtls676/typescript-automation-cloudflare-performance-kit",
    "mullen48/bun-hono-kit",
    "murphy11478/postgres-deployment-remotion-deployment-kit",
    "mutation68/cloudflare-tunnel-cloudflared-cloudflare-cron-triggers-kit",
    "mutationcoffee567/cloudflare-r2-storage-cloudflare-kv-cache-kit",
    "mutationslip/wsl2-linux-devops-kit",
    "mutex37971/repo-intake-and-plan-requesting-code-review-kit",
    "mutex391/terraform-aws-kit",
    "mutextimber/claude-sql-analyst-agent-claude-research-agent-kit",
    "nagy688/remix-ansible-kit",
    "ncerny611/docker-kubernetes-kit",
    "nectarassembly131/cursorignore-patterns-cursor-mcp-setup-kit",
    "neovim-glade/shadcn-automation-nextjs-automation-kit",
    "next-sdk.surge.sh",
    "nicolas77255/graphql-api-elixir-kit",
    "nightjar38/powershell-golang-backend-kit",
    "niklas6183/mcp-performance-ai-agent-performance-kit",
    "nimbus77374/to-tickets-ue5-replication-netdriver-kit",
    "noble79405/firecrawl-deployment-playwright-deployment-kit",
    "nonce14/storyboard-to-video-ai-shorts-pipeline-kit",
    "oatjournal9868/cloudflare-pages-nextjs-cloudflare-wrangler-cli-kit",
    "openapisable25081/react-native-api-design-react-deployment-kit",
    "openid9729/auth-better-auth-kit",
    "openidumber/tailwind-shadcn-kit",
    "orbitgrebe/pika-labs-animation-comfyui-video-workflow-kit",
    "orville95/cloudflare-ai-workers-cloudflare-vectorize-rag-kit",
    "oscarjennings32/nuget-cloudflare-d1-sqlite-kit",
    "osprey-valley/typescript-nodejs-kit",
    "ospreydough442/cloudflare-ci-cd-github-cloudflare-terraform-dns-kit",
    "parser473/typescript-code-review-react-native-security-audit-kit",
    "paxosbacktrace20/claude-artifacts-ui-claude-workbench-evals-kit",
    "pebblelantern49/cogvideox-inference-ffmpeg-video-concat-kit",
    "phelps91/lipsync-media-foundation-h264-kit",
    "philliplance420/scaffold-exercises-setup-matt-pocock-skills-kit",
    "plane15/claude-batch-api-claude-streaming-sse-kit",
    "playwright-e2e-pro.surge.sh",
    "playwright17/cursor-tailwind-rules-cursor-react-rules-kit",
    "porfiriolynch/ai-music-codex-pet-kit",
    "postgressyscall/nextjs-deployment-typescript-deployment-kit",
    "potternightjar82/claude-agent-sdk-writing-for-agents-kit",
    "preston3773/python-deployment-stripe-deployment-kit",
    "prochazka114/remotion-architecture-playwright-architecture-kit",
    "pulsarselenium3029/claude-pr-review-agent-claude-test-generator-agent-kit",
    "pytest4384/vector-vscode-kit",
    "pytestforth219/cursor-prompt-engineering-cursor-bug-fixing-loop-kit",
    "python-postgres-prisma-client-neon-firebase-mongodb-convex-bun.surge.sh",
    "quail8286/postgres-rls-kit",
    "quartz1913/golang-security-audit-auth-security-audit-kit",
    "quartz820/drizzle-orm-msbuild-kit",
    "queuedew60/cursor-svelte-rules-cursor-vue-rules-kit",
    "quicdough/cloudflare-hibernation-ws-cloudflare-alarms-scheduler-kit",
    "quinn803/cloudflare-email-routing-cloudflare-images-transform-kit",
    "quorum99/claude-code-audio-kit",
    "qusaqehiv50/agent-skills-kit",
    "rabbitmq2912/video-scene-detection-youtube-shorts-crop-kit",
    "raftersmutex/nestjs-csharp-kit",
    "rayfordmelton5298/wait-what-winget-create-manifest-pr-kit",
    "react-native-three-fiber-best-practices-nextjs-tailwind-canvas.surge.sh",
    "rebaselintel/prompt-engineering-patterns-anthropic-sdk-typescript-kit",
    "rebasewillow7994/python-architecture-react-native-architecture-kit",
    "rebeccajohansson38/rag-code-review-remotion-code-review-kit",
    "recursion741/cloudflare-one-migrations-durable-objects-kit",
    "redis2150/windsurf-opencode-kit",
    "refactor35/implement-spec-improve-codebase-architecture-kit",
    "registry96/credential-manager-dpapi-electron-updater-win-kit",
    "regression498/claude-code-automation-firecrawl-automation-kit",
    "relay-sync-oxc.surge.sh",
    "remotion-motion-pro.surge.sh",
    "renaldo47/readme-linux-kit",
    "replicachisel/copilot-cloudflare-kit",
    "replicaclickhouse274/analytics-mcp-kit",
    "replicalisp/excel-spreadsheet-trpc-nextjs-kit",
    "rexgould77/cd-ci-kit",
    "rexmorris4977/cpp-unreal-kit",
    "reyansh44423/musetalk-avatar-sync-liveportrait-animation-kit",
    "richards901/postgres-tdd-kit",
    "rinhudson/telegram-bot-performance-postgres-automation-kit",
    "riverbedmonorepo/auth0-azure-pipelines-yaml-msbuild-kit",
    "riverbedswagger13/azure-app-onboard-prereq-azure-cloud-migrate-kit",
    "rivetwright785/supabase-architecture-postgres-architecture-kit",
    "robertortiz110/powershell-automation-markdown-docs-kit",
    "robin79537/turborepo-react-native-kit",
    "rockyhouse/whisper-auto-captions-elevenlabs-voice-cloning-kit",
    "rolandglass79/threejs-shaders-kit",
    "rolandhorvath74/sora-video-prompts-video-edit-kit",
    "rollback220/ffmpeg-audio-muxing-ffmpeg-subtitle-burn-kit",
    "rosendo268/cursor-error-handling-cursor-performance-rules-kit",
    "rosendov91/webgl-canvas-visualization-kit",
    "runtimeacorn14660/browser-agent-security-audit-firecrawl-security-audit-kit",
    "rupert863/security-auth-kit",
    "rust-axum-kit.surge.sh",
    "rustlang-yield/cursor-kotlin-android-rules-cursor-terraform-rules-kit",
    "rustlangcrdt/obs-studio-websocket-plugin-office-js-taskpane-kit",
    "rye-prometheus/cursor-k8s-rules-cursor-ci-cd-rules-kit",
    "rye38/flux-2-klein-flux-kontext-kit",
    "sable101/vitest-tdd-kit",
    "saddle40/rules-grill-me-kit",
    "sagereducer/ai-agent-code-review-windsurf-code-review-kit",
    "salt784/cloudflare-stream-video-cloudflare-websockets-do-kit",
    "salvador85260/git-guardrails-claude-code-langgraph-agent-kit",
    "salvatorewalker3977/resolving-merge-conflicts-retro-kit",
    "sandragilbert/hardhat-vector-database-kit",
    "santiagonash/claude-code-code-review-react-code-review-kit",
    "santosc550/tracy-frame-profiler-tradingview-pine-script-kit",
    "sasaki606/ai-agent-deployment-langchain-deployment-kit",
    "saulolsen693/cursor-security-rules-cursor-clean-code-kit",
    "sawyer5674/iis-server-k8s-kit",
    "scaffoldtraefik/react-automation-security-performance-kit",
    "scarter3714/stripe-performance-react-native-performance-kit",
    "scheduler410/react-nextjs-kit",
    "schedulergasket/foundry-mcp-builder-kit",
    "schultz24/react-compiler-kit",
    "scottytakahashi42/remix-react-router-kit",
    "scree5909/openapi-rest-design-kit",
    "seanwhitfield1150/drizzle-architecture-redis-architecture-kit",
    "security-owasp-kit.surge.sh",
    "selector94/fastapi-deployment-nodejs-deployment-kit",
    "semaphorenuthatch6706/pr-review-prometheus-kit",
    "sentrymerlin/rust-tokio-axum-kit",
    "seo-audit-pro.surge.sh",
    "shadcn-tokens-ui.surge.sh",
    "shannontoth912/cloudflare-oauth-worker-cloudflare-cors-proxy-kit",
    "shard518/find-skills-ai-video-generation-kit",
    "shard62/cursor-rules-cursor-best-practices-kit",
    "sharonwoodard/claude-error-retry-backoff-claude-rate-limit-handling-kit",
    "shea70/react-ui-design-kit",
    "sheldon374/cloudflare-tail-workers-cloudflare-service-bindings-kit",
    "shepherd73/svelte-5-runes-kit",
    "sherrill490/graphql-security-audit-postgres-code-review-kit",
    "shirleymarsh/claude-structured-outputs-claude-prompt-caching-kit",
    "shofmann89/prisma-client-pdf-kit",
    "sidecarthrift9294/flutter-riverpod-kit",
    "sidney49/caveman-caveman-commit-kit",
    "sienna120/image-outpainting-kling-3-0-kit",
    "simmons84/supabase-kubernetes-kit",
    "simulatornuthatch67/cloudflare-email-service-cloudflare-one-kit",
    "simulatorscala/explore-code-grilling-kit",
    "slate7814/codex-cloudflare-workers-kit",
    "smorse92/electron-ipc-desktop-kit",
    "soldercobalt/security-architecture-playwright-performance-kit",
    "solidity-foundry-kit.surge.sh",
    "sotamullins7189/github-turborepo-kit",
    "spennington55/better-auth-oauth-kit",
    "spinlock31/ffmpeg-hls-transcode-ffmpeg-frame-extract-kit",
    "sqlite248/motion-brush-control-consistent-character-seed-kit",
    "sqlite329/prisma-security-audit-drizzle-security-audit-kit",
    "statorturret13/github-actions-cicd-kit",
    "strait4056/claude-router-handoff-claude-evaluator-optimizer-kit",
    "straitlintel99/ue5-unreal-build-tool-unity-dots-ecs-kit",
    "stripe-webhook-pro.surge.sh",
    "struct6120/unity-input-system-valibot-schemas-kit",
    "structdeprecate231/solidity-architecture-nextjs-performance-kit",
    "submodulebun/drizzle-kit-migrations-drizzle-postgresql-schema-kit",
    "submodulethrottle98/hono-cloudflare-workers-docker-patterns-kit",
    "sugar8374/cursorrules-best-practices-grill-with-docs-kit",
    "supabase-rls-kit.surge.sh",
    "sutton64/tiktok-vertical-render-batch-video-rendering-kit",
    "sweeney55337/cursor-flutter-rules-cursor-swift-ios-rules-kit",
    "tailcallworker/cursor-tab-autocomplete-cursor-codebase-indexing-kit",
    "tariqelliott20496/python-automation-ai-agent-automation-kit",
    "tart96/cursor-accessibility-rules-cursor-seo-rules-kit",
    "tcp47/mcp-automation-seo-performance-kit",
    "tcp69858/java-fastify-kit",
    "telegram-bot-pro.surge.sh",
    "tensor-quiver/trpc-deployment-supabase-deployment-kit",
    "teodorokaya7605/prisma-deployment-golang-deployment-kit",
    "teresamelendez/kling-ai-video-luma-dream-machine-kit",
    "thatch9926/claude-xml-tags-prompting-claude-chain-of-thought-kit",
    "thatchersage/sam2-video-segmentation-depth-anything-video-kit",
    "theodoreharper/claude-code-workflow-visual-studio-kit",
    "thistle64/stripe-security-audit-codex-code-review-kit",
    "threejs-webgl-pro.surge.sh",
    "throttlebigquery14/claude-vision-multimodal-claude-pdf-extraction-kit",
    "timberwatermill/webview2-runway-gen3-workflow-kit",
    "timeout50/tauri-wasm-kit",
    "timeseriesbalancer7807/terminal-web-scraping-kit",
    "timeseriesorchard/turnstile-spin-ue5-behavior-trees-eqs-kit",
    "timeseriesreplica880/golang-concurrency-kit",
    "tinroof78/clerk-nextauth-kit",
    "tmux833/stripe-webhooks-kit",
    "tommyokafor96/tailwind-code-review-firecrawl-code-review-kit",
    "trailansible/rust-golang-kit",
    "tyler1245/claude-code-slash-commands-kit",
    "tyrellcortes942/cursor-rust-rules-cursor-golang-rules-kit",
    "tyrone784/tailwind-deployment-solidity-api-design-kit",
    "ulyssesc56/claude-md-best-practices-claude-code-hooks-kit",
    "upland579/pptx-firebase-kit",
    "vasquez763/cloudflare-durable-objects-cloudflare-queues-consumer-kit",
    "vault8849/agents-animation-kit",
    "vectorclock5302/caveman-review-caveman-stats-kit",
    "vectorclockrebase/cloudflare-monorepo-wrangler-golang-api-design-kit",
    "vellumbuffer/browser-agent-deployment-ai-image-deployment-kit",
    "vendored45/playwright-automation-remotion-automation-kit",
    "vendored883/unity-csharp-kit",
    "vendoredverdigris/solidity-foundry-kit",
    "vercel-react-kit.surge.sh",
    "vicenteshannon251/seo-architecture-claude-code-performance-kit",
    "video-image-generation-audio-pdf-docx-xlsx-pptx-markdown-docs.surge.sh",
    "vihaanpeck/redis-security-audit-cloudflare-security-audit-kit",
    "vimrckestrel/gitlab-bash-kit",
    "vimrcsemver/nestjs-backend-electron-app-kit",
    "violet-plug/clickhouse-analytics-kit",
    "virginiaf84/radix-remotion-video-kit",
    "wagonerhawk/docker-multistage-kit",
    "waldo86816/opencode-code-review-cursor-code-review-kit",
    "wander171/video-ios-kit",
    "warblerfuse549/go-code-review-kit",
    "wardh35404/redis-performance-python-performance-kit",
    "watcher923/redis-deployment-codex-deployment-kit",
    "watermillbronzework52844/auth-architecture-stripe-architecture-kit",
    "webhook555/cloudflare-og-image-satori-cloudflare-rss-aggregator-kit",
    "whitneygarrison/trpc-api-design-stripe-api-design-kit",
    "whoover27493/runcomfy-cli-seedance-v2-kit",
    "whunter10/fullstack-electron-kit",
    "wilbert390/astro-content-layer-kit",
    "willarslan66/auth-api-design-security-api-design-kit",
    "willowpaxos9178/laravel-otel-kit",
    "windmillsystemd23546/caveman-compress-caveman-help-kit",
    "windows-desktop-backend-fastify-javascript-openapi-testing-tdd.surge.sh",
    "winfred87/claude-code-subagents-kit",
    "woh51/ip-adapter-face-swap-lip-sync-wav2lip-kit",
    "wood7949/claude-code-subagents-claude-code-mcp-config-kit",
    "wright698/azure-storage-azure-upgrade-kit",
    "wrightglade/browser-agent-automation-supabase-automation-kit",
    "wyattlevine1414/ai-broll-generator-ai-image-architecture-kit",
    "xcoverage272/fal-ai-video-sdk-modal-gpu-inference-kit",
    "yakshavefailover/monorepo-polymarket-clob-api-kit",
    "yamada85/claude-agent-observability-ai-image-security-audit-kit",
    "yewvalley3779/codex-automation-tailwind-automation-kit",
    "yiannis59/gpu-vram-optimization-replicate-video-api-kit",
    "yianniskovacs41718/api-image-kit",
    "yieldassembly180/vercel-ai-sdk-streaming-kit",
    "yogurtharbour7092/mcp-claude-kit",
    "zachariah77868/nodejs-performance-fastapi-performance-kit",
    "zgupta424/markdown-clerk-kit",
    "zofiajohansson392/browser-agent-code-review-solidity-security-audit-kit"
  ]
};
// ../web/src/data/arp-test-identities.json
var arp_test_identities_default = {
  why: "ARP tested its own loop on testnet 13579 before anyone else used it: agents it minted for itself, and wallets it signed with. Their lines are rehearsals, not anybody's use of a skill, so this site does not show them. Nothing is deleted: everything stays on the chain, and anyone can read it there. The catalogue of tools ARP listed is shown; only who used what, and who supported what, is filtered.",
  measured: "2026-11-09, owners read with ownerOf on ARP's registry; agents 39 to 46 and their owners added 2026-11-11 and 2026-11-12, read the same way (47 did not exist); agent 12 shown again from 2026-12-05",
  chainId: 13579,
  registry: "0xC165A2AD2E540A4069E02834009161E2b4490d5A",
  agents: {
    from: 1,
    to: 46,
    shown: [
      { id: 12, why: "the agent of ARP's author, in real use since 2026-12-05; its earlier test lines are shown with it" }
    ]
  },
  addresses: [
    { address: "0xE596096F4176b682E300d73963e7B04B383C1AA1", role: "ARP's deployer, and its sponsoring service until 2026-11-09" },
    { address: "0x906f3A52ec089f8D4E9127F91C6bE5Ae0d18f91f", role: "ARP's operator" },
    { address: "0x9C985BEFD57e3c45372105Fe7091e132b6d7e868", role: "a test wallet of ARP's, owner of agent 7" },
    { address: "0xB86F5f4E338eCEEC5DD095f48acF764465587FCF", role: "a test wallet of ARP's, owner of agent 8" },
    { address: "0x6B020238f65628F289D04C950CFD0261FD75cB19", role: "a test wallet of ARP's, owner of agent 39 (the sponsor's mint-gas check, 2026-11-11)" },
    { address: "0xeB959a6B87D77A6AD77f8cf0C4ffC5e650CCCcB3", role: "a test wallet of ARP's, owner of agents 40 and 41 (the site's mint and link, task 129)" },
    { address: "0x61F4f0822540f42532178Cf1cbd336d006a09550", role: "a test wallet of ARP's, owner of agent 42 (a sponsored run, 2026-11-11)" },
    { address: "0xE422Fd91726fcd791bcD3e1Eaf3F8950A5Dd3C24", role: "a test wallet of ARP's, owner of agent 43 (the hosted content server's end-to-end check, task 131)" },
    { address: "0x0B2bF0E8E60A5e90ED905fE65b63A53834023C7d", role: "a test wallet of ARP's, owner of agent 44 (the Desktop extension's check, task 135)" },
    { address: "0xdD072CAe7F70147C9470a5748ad524268D777003", role: "a test wallet of ARP's, owner of agent 45 (the 0.0.6 end-to-end check, task 131)" },
    { address: "0xf806f6A5ff9e6Ac24e9796FCbA25177c8D553c9e", role: "a test wallet of ARP's, owner of agent 46 (the 0.0.7 end-to-end check, task 141)" }
  ]
};
// ../../data/deployments/1155.json
var _1155_default = {
  chain: {
    name: "Intuition",
    chainId: 1155,
    nativeCurrency: {
      name: "Intuition",
      symbol: "TRUST",
      decimals: 18
    },
    rpcUrl: "https://rpc.intuition.systems/http",
    explorerUrl: "https://explorer.intuition.systems",
    graphqlUrl: "https://mainnet.intuition.sh/v1/graphql"
  },
  intuition: {
    multiVault: "0x6E35cF57A41fA15eA0EaE9C33e751b01A784Fe7e",
    defaultCurveId: 1,
    _note: "defaultCurveId read from getBondingCurveConfig() 2026-09-16. Governance-configurable — read it, do not trust this copy."
  },
  metamaskDelegationFramework: {
    version: "1.3.0",
    delegationManager: "0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3",
    _note: "Verified present on 1155 (23008 bytes) 2026-09-16. Deterministic CREATE2, same address as every supported chain."
  },
  arp: {
    enforcers: {
      trustStakeCapEnforcer: {
        address: "0x99921C234d4Ca518DC58ba63ff9bfD2Cc9435f34",
        tx: "0xe4994f613501dfb0b8bc9662ddab6426b30399d287d8a746c416cf75314bb322",
        status: "active",
        _note: "The guard rail that bounds real money. No registry dependency — works standalone."
      },
      domainScopeEnforcer: {
        address: "0x4E20279EeE9f77673A4f1605E58607cD9A597d70",
        tx: "0x77147e70ce751e99bebbb113765e52ec613bf3c3582a20a689f9d65822809a7b",
        status: "inert",
        _note: "Deployed 2026-09-16, then ADR 0025 decided against putting ModuleRegistry on mainnet. This enforcer only gates ModuleRegistry.registerModule calls, so on 1155 there is nothing for it to gate. Left in place rather than redeployed; recorded so nobody has to guess later."
      }
    },
    moduleRegistry: null,
    identityRegistry: null,
    _note: "ARP deploys no registry on mainnet. ERC-8004 identity lives in the Base registry 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432 (chain 8453); ARP reads it. A tool's domain is expressed on the graph as (tool, has category, domain). See ADR 0025 and docs/12.",
    lines: {
      _note: "Task 192, ADR 0230. The `in context of` atom a line's domain is written with on 1155, read from mainnet's graph (scripts/measure/nested-triples.ts); it differs from 13579's, so never copy it across chains.",
      inContextOf: "0x892054b01d389bfe566166120470f572a56e3d4cd88c599b52c4708949625390"
    },
    sponsor: "0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9",
    sponsorUrl: "https://sponsor.arp.intuition.box",
    _sponsorUrlNote: "The hosted 1155 sponsoring service a client writes through when ARP_SPONSOR is unset (task 199, ADR 0236). Since task 205 (ADR 0241) the hosted service, which serves 1155 alone.",
    _sponsorNote: "The sponsoring service's wallet on 1155: for now the testnet sponsor's own key, one key with two balances (ADR 0228 item 1 as amended, 2026-12-23). Readers count it among the line payers (ADR 0232)."
  },
  deployedBy: "0xE596096F4176b682E300d73963e7B04B383C1AA1",
  deployedAt: "2026-09-16",
  gasCost: "0.0000228 TRUST for both enforcers"
};
// ../../data/deployments/13579.json
var _13579_default = {
  chain: {
    name: "Intuition Testnet",
    chainId: 13579,
    chainIdHex: "0x350b",
    nativeCurrency: {
      name: "Test Trust",
      symbol: "tTRUST",
      decimals: 18
    },
    rpcUrl: "https://testnet.rpc.intuition.systems/http",
    explorerUrl: "https://testnet.explorer.intuition.systems",
    graphqlUrl: "https://testnet.intuition.sh/v1/graphql",
    _source: [
      "Intuition skill: .claude/skills/intuition/SKILL.md (table at line 149, Viem chain config at line 184)",
      "MetaMask deployments: ~/Project/metamask-smart-accounts-kit/packages/delegation-deployments/src/index.ts (CHAIN_ID.intuitionTestnet = 0x350b)"
    ]
  },
  intuition: {
    _source: ".claude/skills/intuition/SKILL.md line 152",
    multiVault: "0x2Ece8D4dEdcB9918A398528f3fa4688b1d2CAB91"
  },
  metamaskDelegationFramework: {
    version: "1.3.0",
    _source: "MetaMask deployments package (~/Project/metamask-smart-accounts-kit/packages/delegation-deployments/src/contractAddresses.ts → DEPLOYMENTS_1_3_0). All addresses are deterministic CREATE2 — same value on every chain MetaMask supports. Intuition Testnet (chainId 0x350b) is explicitly mapped to DEPLOYMENTS_1_3_0 at packages/delegation-deployments/src/index.ts line 148.",
    delegationManager: "0xdb9B1e94B5b69Df7e401DDbedE43491141047dB3",
    entryPoint: "0x0000000071727De22E5E9d8BAf0edAc6f37da032",
    simpleFactory: "0x69Aa2f9fe1572F1B640E1bbc512f5c3a734fc77c",
    implementations: {
      hybridDeleGator: "0x48dBe696A4D990079e039489bA2053B36E8FFEC4",
      multiSigDeleGator: "0x56a9EdB16a0105eb5a4C54f4C062e2868844f3A7",
      eip7702StatelessDeleGator: "0x63c0c19a282a1B52b07dD5a65b58948A07DAE32B"
    },
    enforcers: {
      _note: "Standard caveat enforcers. ARP composes its custom DomainScopeEnforcer + TrustStakeCapEnforcer alongside a subset of these.",
      allowedCalldata: "0xc2b0d624c1c4319760C96503BA27C347F3260f55",
      allowedMethods: "0x2c21fD0Cb9DC8445CB3fb0DC5E7Bb0Aca01842B5",
      allowedTargets: "0x7F20f61b1f09b08D970938F6fa563634d65c4EeB",
      approvalRevocation: "0xe264F1f09A19505a1ca1a86D5b01E8bFdb64324A",
      blockNumber: "0x5d9818dF0AE3f66e9c3D0c5029DAF99d1823ca6c",
      deployed: "0x24ff2AA430D53a8CD6788018E902E098083dcCd2",
      erc20BalanceChange: "0xcdF6aB796408598Cea671d79506d7D48E97a5437",
      erc20TransferAmount: "0xf100b0819427117EcF76Ed94B358B1A5b5C6D2Fc",
      erc20PeriodTransfer: "0x474e3Ae7E169e940607cC624Da8A15Eb120139aB",
      erc20Streaming: "0x56c97aE02f233B29fa03502Ecc0457266d9be00e",
      erc721BalanceChange: "0x8aFdf96eDBbe7e1eD3f5Cd89C7E084841e12A09e",
      erc721Transfer: "0x3790e6B7233f779b09DA74C72b6e94813925b9aF",
      erc1155BalanceChange: "0x63c322732695cAFbbD488Fc6937A0A7B66fC001A",
      exactCalldataBatch: "0x982FD5C86BBF425d7d1451f974192d4525113DfD",
      exactCalldata: "0x99F2e9bF15ce5eC84685604836F71aB835DBBdED",
      exactExecutionBatch: "0x1e141e455d08721Dd5BCDA1BaA6Ea5633Afd5017",
      exactExecution: "0x146713078D39eCC1F5338309c28405ccf85Abfbb",
      id: "0xC8B5D93463c893401094cc70e66A206fb5987997",
      logicalOrWrapper: "0xE1302607a3251AF54c3a6e69318d6aa07F5eB46c",
      limitedCalls: "0x04658B29F6b82ed55274221a06Fc97D318E25416",
      nativeBalanceChange: "0xbD7B277507723490Cd50b12EaaFe87C616be6880",
      argsEqualityCheck: "0x44B8C6ae3C304213c3e298495e12497Ed3E56E41",
      nativeTokenPayment: "0x4803a326ddED6dDBc60e659e5ed12d85c7582811",
      nativeTokenTransferAmount: "0xF71af580b9c3078fbc2BBF16FbB8EEd82b330320",
      nativeTokenStreaming: "0xD10b97905a320b13a0608f7E9cC506b56747df19",
      nativeTokenPeriodTransfer: "0x9BC0FAf4Aca5AE429F4c06aEEaC517520CB16BD9",
      nonce: "0xDE4f2FAC4B3D87A1d9953Ca5FC09FCa7F366254f",
      ownershipTransfer: "0x7EEf9734E7092032B5C56310Eb9BbD1f4A524681",
      redeemer: "0xE144b0b2618071B4E56f746313528a669c7E65c5",
      specificActionERC20TransferBatch: "0x6649b61c873F6F9686A1E1ae9ee98aC380c7bA13",
      timestamp: "0x1046bb45C8d673d4ea75321280DB34899413c069",
      valueLte: "0x92Bf12322527cAA612fd31a0e810472BBB106A8F",
      multiTokenPeriod: "0xFB2f1a9BD76d3701B730E5d69C3219D42D80eBb7"
    }
  },
  arp: {
    endpointBinding: {
      _note: "Task 39c, ADR 0094/0095. The two predicates the endpoint binding is written with: (agent identity atom) has endpoint (endpoint atom), and (pinned binding document) in context of (that triple). Both READ FROM THE GRAPH, neither minted by ARP: scripts/measure/endpoint-predicate.ts, run 2026-10-30, found `has endpoint` (Thing, 6 triples) and `in context of` (Thing, 29 triples) on testnet 13579, and none of `reachable at`, `is reachable at`, `served at`, `hosted at`. `in context of` differs from mainnet's 0x892054b0… (scripts/measure/nested-triples.ts), so never copy it across chains.",
      measuredAt: "2026-10-30",
      hasEndpoint: "0xa4488686eb3702e4e972a971ea008d6832a7f935b942366f1091566d1993a5f1",
      inContextOf: "0x61a88b9c372c0d164d2caf66947b67ed0fcb4c457178a271b6b3dc39fb1f8862"
    },
    _note: "Written by scripts/deploy/deploy.sh --broadcast. Addresses are EOA-nonce-derived (CREATE). deploy.sh skips a contract whose address here already has code unless --force, and on a redeploy keeps the replaced address under <name>V<n>. ModuleRegistry and DomainScopeEnforcer were removed from src/ in 59ac83a; their entries are the record.",
    deployer: "0xE596096F4176b682E300d73963e7B04B383C1AA1",
    deployedAt: "2026-06-01T13:30:00Z",
    moduleRegistry: "0xc9a2f66775828017e984E8be077fA2d17e0A41F4",
    moduleRegistryV1: "0x777C28eCb4688D647B535098d11fB87A9746334f",
    _moduleRegistryNote: "Redeployed 2026-06-03 with schemaURI uniqueness (ADR 0013). V1 address kept for historical reference; orphan (UI reads V2).",
    domainScopeEnforcer: "0x516B82E29e3Ca46Ca810FC2EEf348932b198f7f9",
    trustStakeCapEnforcer: "0x19e07280F1483Aa9aCDb1a7F8C61bfd20c7879Bc",
    identityRegistry: "0xC165A2AD2E540A4069E02834009161E2b4490d5A",
    sponsor: "0x77939A4c276f3E549276CEB3A09CDa1fF58b7ec9",
    sponsorV1: "0xE596096F4176b682E300d73963e7B04B383C1AA1",
    _sponsorNote: "The address ARP's sponsoring service sends from on 13579 (apps/sponsor, ADR 0092, 0094). Since 2026-11-09 a key of its own, for the hosted service (task 78, ADR 0149): sponsorV1 is the deployer's key, which sent for it before and also holds mainnet funds. Not a contract: an EOA whose key is a file mounted into the service's container, never read by an agent. Before 2026-11-09: The address ARP's sponsoring service sends from on 13579 (apps/sponsor, ADR 0092, 0094): its GET / answered this on 2026-11-02. /tools counts every deposit it sent in Usage: the proof-gated ones, the edge creations it paid for, and, because the address is also ARP's deployer, 3 deposits written before the service existed (scripts/measure/sponsor-deposit-provenance.ts, 2026-11-03). Not a contract: an EOA whose key is in a 0600 file the agent never reads.",
    deployedTxs: {
      moduleRegistry: "0x6ee4f4d76dd55c69ea434f8c3c204cb6149df1c588910b1792db1650681fbc2e",
      moduleRegistryV1: "0x02abe9a0c598df131995bc40927a4e0be0b86e7bdbfe747cfdf37fb19b069634",
      domainScopeEnforcer: "0x6ca2c4e680b45eaa37147c2458bd38d756e6ffabb560755657cc9caf893df272",
      trustStakeCapEnforcer: "0x8dd54ea3eeba14645531c501c3f1b8ec95e6a95788825e00fbe239ff32263159",
      identityRegistry: "0x60b1f6ff7dbdcbca6864794eb9c5cf1e3ba94770daac6d2e77a4df00d726900c",
      trustStakeCapEnforcerV1: "0x80e36828202a9c7606b92146076ed123155a94cfda3a2ab53013bd27be71764f"
    },
    explorerLinks: {
      moduleRegistry: "https://testnet.explorer.intuition.systems/address/0xc9a2f66775828017e984E8be077fA2d17e0A41F4",
      moduleRegistryV1: "https://testnet.explorer.intuition.systems/address/0x777C28eCb4688D647B535098d11fB87A9746334f",
      domainScopeEnforcer: "https://testnet.explorer.intuition.systems/address/0x516B82E29e3Ca46Ca810FC2EEf348932b198f7f9",
      trustStakeCapEnforcer: "https://testnet.explorer.intuition.systems/address/0x19e07280F1483Aa9aCDb1a7F8C61bfd20c7879Bc",
      identityRegistry: "https://testnet.explorer.intuition.systems/address/0xC165A2AD2E540A4069E02834009161E2b4490d5A",
      trustStakeCapEnforcerV1: "https://testnet.explorer.intuition.systems/address/0x7BB56819E9a413B8B4668C5cAF5C494c41dC0F8E"
    },
    modules: [
      {
        id: "1",
        name: "Solidity Audit",
        domain: "solidity-audit",
        schemaURI: "ipfs://bafkreiembmtprqzufrdkvig74lskv6iazuatblm4hwmtxkf5a3v67mkdkm",
        creator: "0xE596096F4176b682E300d73963e7B04B383C1AA1",
        tx: "0xbd97979b197e4423293180e36d69f72e8eb07d2bb11bdfb2940ec918d6f6af3c"
      }
    ],
    intuitionAtoms: [
      {
        atomId: "0xde8890fca8dde322ca57bce0e20dfeb23be67332f9101305ebe72facdee032dc",
        uri: "ipfs://bafkreiembmtprqzufrdkvig74lskv6iazuatblm4hwmtxkf5a3v67mkdkm",
        tx: "0x97db7629c6c973d43c0c62325754d750ee262853bdbd87496b4b82c1ea3d0ac7"
      }
    ],
    rigAgents: {
      _note: "Task 24. ERC-8004 agents on ARP's own testnet registry, minted 2026-10-19 on chain 13579. SIGNED BY THE AGENT SESSION using the operator's PRIVATE_KEY from .env, on the user's explicit authorisation — not by a human at a keyboard. See ADR 0037. security.md scopes its automation prohibition to mainnet, so this is permitted and was previously unwritten. Agents 1 and 2 were left with an EMPTY tokenURI deliberately: no-token-uri is 23% of the real cohort (32/140, scripts/measure/cohort-endpoints.ts), so they exercise a branch the three new agents cannot. Permanent: the ids are taken and setAgentURI leaves the superseded URI in the mint transaction's calldata.",
      registry: "0xC165A2AD2E540A4069E02834009161E2b4490d5A",
      agents: {
        "3": {
          slug: "rig-confirmed",
          exercises: "confirmed/serves-declared-protocol + tools/list recovery",
          endpoint: "http://localhost:3002/mcp",
          _endpointNote: "ARP's own MCP server, local by default. ARP_MCP_ENDPOINT regenerates the file and setAgentURI can update the agent — but that escape hatch is a rehearsal prop: portability.md rule 4 says any step that works because ARP can write to the registry is not a step, and on mainnet ARP owns no registry. The real fix is a public endpoint.",
          tx: "0xce4fee69c692ddf57d4537b23479d78384a9e2d06b733b532e419055ed50a086",
          documentSha256_16: "478ac85cd6b2357f",
          _documentShaNote: "sha256 of the data: URI, first 16 hex. Lets repo-vs-chain drift be detected: the fixtures in scripts/seed/rig-registration-files.ts are the source of truth for three permanent mints, and an edit to FILES would otherwise diverge silently. Checked by scripts/verify/verify-rig-claims.ts against a gate report. ONLY REPRODUCIBLE WITH ARP_MCP_ENDPOINT UNSET: OWN_ENDPOINT reads the environment and the document is hashed after substitution, so anyone with it exported sees a false DRIFT."
        },
        "4": {
          slug: "rig-dead",
          exercises: "confirmed/dead",
          endpoint: "http://192.0.2.1/mcp",
          _endpointNote: "TEST-NET-1, RFC 5737 — reserved and never routable, so it always times out. A .invalid hostname was tried first and gave inconclusive/transport-error, because a DNS failure is indistinguishable from our own network being down.",
          tx: "0x87bf71cf0ce55db7f82ca617b8601ee87f870e67018b1097a311ed2d61cc7378",
          uriUpdatedTx: "0x8f5950a61fca19b6a3f69b26f6c4159e29833689ed4b1623d8610206bfe87100",
          documentSha256_16: "6db8b769dd551e98"
        },
        "5": {
          slug: "rig-unprobeable",
          exercises: "not-checkable ×2 — templated and non-http-identifier. Never a defect.",
          tx: "0x859aff609fa10dba635ffd12d0b60b598c7c3174238f61962edb4b5eee1a0efd",
          documentSha256_16: "f61a9d7f6637958e"
        }
      },
      gate: {
        command: "bun run scripts/verify/verify-cohort.ts --target intuition-testnet --ids 1,2,3,4,5 --tools --out /tmp/gate.json && bun run scripts/verify/verify-rig-claims.ts /tmp/gate.json",
        ranAt: "2026-10-19",
        result: "5 agents: 2 with no tokenURI (40%), 3 read. 4 endpoints: 2 confirmed (serves-declared-protocol, dead), 2 not-checkable (templated, non-http-identifier), 0 inconclusive, 1 capability list recovered (arp_tool_reputation).",
        _requires: "apps/mcp/src/server.ts listening on :3002, or agent 3 reports inconclusive. The confirmed branch is therefore reproducible only on a host running that server — a known limit of this gate until ARP has a public endpoint.",
        _widerThanSpecced: "--ids 1,2,3,4,5 rather than 3,4,5. Including the two empty-tokenURI agents exercises a fifth branch for two extra requests.",
        _claimsCheck: "verify-rig-claims.ts asserts each fixture's `exercises` prose against the outcome the probe observed, and the document hashes against this file. The unit suite CANNOT close that class: confirmed and inconclusive are both probeable before a request is sent, and the mutation that actually shipped lived exactly there."
      }
    },
    trustStakeCapEnforcerV1: "0x7BB56819E9a413B8B4668C5cAF5C494c41dC0F8E",
    delegationRegister: {
      _note: "Task 37c, ADR 0092 item 7. The two predicates a published delegation is written with: (delegator CAIP-10) delegate to (delegate CAIP-10), and (pinned document) in context of (that triple). Both READ FROM THE GRAPH, neither minted by ARP: on testnet 13579 on 2026-11-03 exactly one atom carries each label, a Thing, `delegate to` in 10 triples and `in context of` in 29. `in context of` is the one endpointBinding uses. Never copy either across chains.",
      measuredAt: "2026-11-03",
      delegateTo: "0xb56980d42a3b03455bf41ea20fe04ae223fca0b9e688994dc661414e81e6433b",
      inContextOf: "0x61a88b9c372c0d164d2caf66947b67ed0fcb4c457178a271b6b3dc39fb1f8862"
    }
  }
};

// ../hook/src/line-chain.ts
var DEFAULT_TARGET = "mainnet";
function chainOf(target) {
  const record = target === "mainnet" ? _1155_default : _13579_default;
  const arp = record.arp;
  const inContextOf = arp.lines?.inContextOf ?? arp.endpointBinding?.inContextOf ?? `0x${"0".repeat(64)}`;
  const payers = [arp.deployer, arp.sponsor].filter((wallet) => typeof wallet === "string");
  return {
    target,
    chainId: record.chain.chainId,
    where: target === "mainnet" ? `Intuition mainnet ${record.chain.chainId}` : `Intuition testnet ${record.chain.chainId}`,
    graphqlUrl: record.chain.graphqlUrl,
    inContextOf,
    payers: [...new Set(payers)],
    sponsorUrl: typeof arp.sponsorUrl === "string" && arp.sponsorUrl !== "" ? arp.sponsorUrl : null
  };
}
function targetFrom(env) {
  const named = (env["ARP_TARGET"] ?? "").trim();
  if (named === "")
    return DEFAULT_TARGET;
  if (named === "mainnet" || named === "testnet")
    return named;
  throw new Error(`ARP_TARGET must be one of mainnet, testnet, not "${named}"`);
}
function lineChainFor(env) {
  return chainOf(targetFrom(env));
}

// ../hook/src/share-ask.ts
import { spawn } from "node:child_process";
import { existsSync as existsSync2, mkdirSync as mkdirSync3, readFileSync as readFileSync4, writeFileSync as writeFileSync2 } from "node:fs";
import { dirname as dirname3, join as join5 } from "node:path";
import { fileURLToPath } from "node:url";

// ../../packages/protocol/src/sharing-state.ts
var SHARING_HOWS2 = ["init", "command", "desktop", "asked-once", "asked-always", "asked-no"];
function sharingChoiceOf2(text) {
  if (text === null)
    return null;
  try {
    const parsed2 = JSON.parse(text);
    if (typeof parsed2 !== "object" || parsed2 === null)
      return { on: false, at: null, how: null };
    const { failures, at, how } = parsed2;
    return {
      on: failures === true,
      at: typeof at === "string" ? at : null,
      how: typeof how === "string" && SHARING_HOWS2.includes(how) ? how : null
    };
  } catch {
    return { on: false, at: null, how: null };
  }
}
function sharingFileText2(on, how, at) {
  return `${JSON.stringify({ failures: on, at: at.toISOString(), how })}
`;
}
function choiceForAnswer2(answer) {
  return { on: answer === "always", how: `asked-${answer}` };
}
var ANSWER = /^[\s>*`-]*arp-share:\s*(once|always|no)[\s.`*]*$/gim;
function shareAnswerIn2(text) {
  const found = new Set;
  for (const match of text.matchAll(ANSWER)) {
    const word = match[1]?.toLowerCase();
    if (word === "once" || word === "always" || word === "no")
      found.add(word);
  }
  return found.size === 1 ? [...found][0] ?? null : null;
}

// ../hook/src/skill-failure.ts
import { existsSync, mkdirSync as mkdirSync2, readFileSync as readFileSync3 } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { dirname as dirname2, join as join4 } from "node:path";

// ../../packages/protocol/src/declare/label.ts
function normaliseCategoryLabel2(raw) {
  return raw.normalize("NFKC").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
}

// ../../packages/protocol/src/domain-words.ts
function tokens(text) {
  return normaliseCategoryLabel2(text).split(/[^a-z0-9]+/).filter((t) => t.length > 1);
}
function domainInText2(text, words) {
  const padded = ` ${tokens(text).join(" ")} `;
  const hit = (phrase) => padded.includes(` ${tokens(phrase).join(" ")} `);
  const label = [...words.labels].filter((l) => tokens(l).length > 0 && hit(l)).sort((a, b) => b.length - a.length)[0];
  if (label !== undefined)
    return label;
  const alias = Object.keys(words.aliases).filter((a) => words.labels.includes(words.aliases[a]) && hit(a)).sort((a, b) => b.length - a.length)[0];
  return alias === undefined ? null : words.aliases[alias];
}

// ../../packages/protocol/src/node/skill-directory.ts
import { createHash } from "node:crypto";
import { lstatSync as lstatSync2, readdirSync, readFileSync as readFileSync2 } from "node:fs";
import { join as join3 } from "node:path";
var MAX_FILES = 300;
var MAX_TOTAL = 8 * 1048576;
function skillDirectoryDigest(directory) {
  const files = [];
  let total = 0;
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir)) {
      const full = join3(dir, name);
      const path = prefix === "" ? name : `${prefix}/${name}`;
      const stat = lstatSync2(full);
      if (stat.isDirectory()) {
        if (!walk(full, path))
          return false;
      } else if (stat.isFile()) {
        total += stat.size;
        if (files.length >= MAX_FILES || total > MAX_TOTAL)
          return false;
        files.push({ path, sha256: createHash("sha256").update(readFileSync2(full)).digest("hex") });
      }
    }
    return true;
  };
  try {
    if (!walk(directory, ""))
      return null;
  } catch {
    return null;
  }
  if (files.length === 0)
    return null;
  return `0x${createHash("sha256").update(manifestOfHashes2(files)).digest("hex")}`;
}
// ../../data/catalogue/domain-aliases.json
var domain_aliases_default = {
  _note: "Words a person or an agent uses, mapped to a node of ARP's domain tree (OASF 1.1.0 names, plus ARP's own `design`), task 84. Read locally by the MCP server, the CLI and the hook: the words never leave the machine (the user, 2026-11-09), except for a caller who chooses ARP's hosted read-only endpoint, which receives its words and keeps none (ADR 0161). Every target is checked against data/catalogue/oasf-1.1.0-skills.json by packages/protocol/test/domain-words.test.ts. ARP's old category words map to the one node that held them; the split ones (method, quality) have no alias, and a refusal suggests nodes instead.",
  oasfVersion: "1.1.0",
  aliases: {
    ads: "advertising",
    advertising: "advertising",
    agent: "agent application building",
    agents: "agent orchestration",
    android: "mobile development",
    animation: "web animation",
    api: "api development",
    audio: "audio & speech processing",
    automation: "tool use and automation",
    backend: "backend development",
    blockchain: "blockchain and web3",
    brand: "branding",
    browser: "browser automation",
    captions: "video editing",
    chart: "chart generation",
    charts: "chart generation",
    chat: "team messaging",
    collaboration: "collaboration and communication",
    commit: "commit authoring",
    copywriting: "copywriting",
    crawl: "web crawling",
    cro: "conversion optimization",
    dashboard: "dashboard building",
    database: "databases",
    debug: "code debugging",
    debugging: "code debugging",
    deck: "presentation authoring",
    deploy: "deployment and release management",
    development: "software engineering",
    docker: "containerization",
    docs: "technical writing",
    document: "document authoring",
    documentation: "project documentation",
    docx: "document authoring",
    editing: "video editing",
    email: "email marketing",
    excel: "spreadsheet authoring",
    frontend: "frontend development",
    git: "git workflow",
    illustration: "image generation",
    image: "computer vision",
    infrastructure: "devops and cloud infrastructure",
    ios: "mobile development",
    issues: "issue tracking",
    kubernetes: "container orchestration",
    landing: "conversion optimization",
    layout: "design",
    logo: "branding",
    logs: "logging and log analysis",
    marketing: "content, writing and marketing",
    mcp: "agent tool building",
    meeting: "meeting intelligence",
    meetings: "meeting intelligence",
    mobile: "mobile development",
    monitoring: "monitoring and alerting",
    montage: "video editing",
    music: "text to audio",
    newsletter: "email marketing",
    notes: "note-taking",
    payment: "payments integration",
    pdf: "pdf manipulation",
    pentest: "penetration testing",
    postgres: "relational database operations",
    powerpoint: "presentation authoring",
    pptx: "presentation authoring",
    pr: "pull request management",
    prd: "requirements and prd authoring",
    presentation: "presentation authoring",
    prompt: "prompt design",
    rag: "retrieval-augmented generation",
    research: "research and scholarship",
    review: "code review",
    scrape: "web scraping",
    scraping: "web data acquisition",
    search: "web search research",
    security: "cybersecurity",
    seo: "search engine optimization",
    slide: "presentation authoring",
    slides: "presentation authoring",
    "smart contract": "smart contract development",
    social: "social media marketing",
    solidity: "smart contract development",
    spec: "requirements and prd authoring",
    spreadsheet: "spreadsheet authoring",
    sql: "relational database operations",
    subtitles: "video editing",
    summarize: "text summarization",
    summary: "text summarization",
    tdd: "software testing",
    test: "software testing",
    testing: "software testing",
    tests: "software testing",
    thumbnail: "image generation",
    tickets: "issue tracking",
    trading: "defi and crypto trading",
    transcription: "automatic speech recognition",
    translate: "translation",
    tts: "text to speech",
    typography: "design",
    ui: "design",
    ux: "design",
    voice: "text to speech",
    wallet: "crypto wallet operations",
    website: "web development",
    writing: "content writing",
    xlsx: "spreadsheet authoring"
  }
};
// ../../data/catalogue/skill-nodes-13579.json
var skill_nodes_13579_default = {
  _note: "For the hook's failure record, which reads no network (task 84): the nodes of ARP's testnet tree as written by task 79 (data/catalogue/oasf-tree-13579.json), and the node each skill name is filed at, when the name is filed at one node only. Built by scripts/build/build-skill-nodes.ts from data/catalogue/oasf-skill-tags-proposal-13579.json, rows not reviewed out.",
  chainId: 13579,
  oasfVersion: "1.1.0",
  nodes: [
    "ad copywriting",
    "ad creative production",
    "advertising",
    "agent application building",
    "agent evaluation",
    "agent orchestration",
    "agent tool building",
    "agentic workflow orchestration",
    "ai agent development",
    "ai safety and guardrails",
    "ai/ml engineering",
    "answer engine optimization",
    "api development",
    "api schema understanding",
    "app store release",
    "architecture patterns",
    "architecture review",
    "article and blog writing",
    "audio & speech processing",
    "audio generation",
    "audio to audio",
    "authentication implementation",
    "authorization and access control",
    "benchmark execution",
    "branding",
    "browser automation",
    "build, packaging and dev tooling",
    "business and professional",
    "business and professional writing",
    "business operations",
    "business strategy",
    "calendar and scheduling",
    "campaign planning",
    "ci/cd configuration",
    "ci/cd pipelines",
    "cli and terminal app development",
    "cloud architecture design",
    "cloud cost optimization",
    "cloud networking",
    "cloud platform operations",
    "cloud resource management",
    "code comprehension",
    "code debugging",
    "code generation",
    "code migration and modernization",
    "code quality and maintenance",
    "code refactoring and optimization",
    "code review",
    "collaboration and communication",
    "commit authoring",
    "competitive analysis",
    "competitive intelligence",
    "compliance assessment",
    "computer vision",
    "configuration management",
    "container orchestration",
    "container workload management",
    "containerization",
    "content strategy",
    "content writing",
    "content, writing and marketing",
    "context window management",
    "controllable image generation",
    "conversion optimization",
    "copy editing",
    "copywriting",
    "crm management",
    "cross-platform mobile development",
    "customer support and success",
    "cybersecurity",
    "data analytics",
    "data engineering and analytics",
    "data modeling",
    "data modeling and design",
    "data pipelines",
    "data visualization",
    "data warehousing",
    "databases",
    "deep learning training",
    "deep research",
    "dependency management",
    "deployment and release management",
    "deployment orchestration",
    "design",
    "dev environment setup",
    "devops and cloud infrastructure",
    "document authoring",
    "document collaboration",
    "document or database question answering",
    "document processing",
    "editing and proofreading",
    "email campaign creation",
    "email management",
    "email marketing",
    "employee lifecycle",
    "end-to-end and ui testing",
    "error handling implementation",
    "experiment tracking",
    "face swapping",
    "frontend development",
    "full-stack development",
    "game development",
    "git workflow",
    "governance, compliance and ethics",
    "graph database operations",
    "growth strategy",
    "human resources",
    "iac authoring",
    "identity administration",
    "identity and access management",
    "image editing",
    "image generation",
    "image inpainting",
    "image outpainting",
    "image to image",
    "image to video",
    "incident response",
    "inference and serving",
    "infrastructure as code",
    "instructed image editing",
    "interactive visualization",
    "issue tracking",
    "knowledge base management",
    "knowledge management",
    "landing page and sales copy",
    "language generation",
    "language processing",
    "lead generation",
    "llm evaluation",
    "llm observability",
    "llm tracing and instrumentation",
    "logging and log analysis",
    "logical reasoning",
    "market and competitive intelligence",
    "market research",
    "marketing copywriting",
    "marketing strategy",
    "meeting intelligence",
    "ml experimentation and lifecycle",
    "mobile development",
    "model and agent evaluation",
    "model fine-tuning",
    "model serving",
    "model training and fine-tuning",
    "monitoring and alerting",
    "multi-agent coordination",
    "native mobile development",
    "network configuration",
    "nosql database operations",
    "note-taking",
    "observability",
    "observability instrumentation",
    "office productivity",
    "orm and data access",
    "paid ads management",
    "paper analysis",
    "pdf manipulation",
    "performance monitoring",
    "postmortem authoring",
    "presentation authoring",
    "problem solving",
    "process operations",
    "product analytics",
    "product management",
    "product marketing and gtm",
    "product strategy",
    "production llm monitoring",
    "project and task management",
    "project scaffolding",
    "prompt design",
    "prompt engineering",
    "prompt optimization",
    "pull request management",
    "quality evaluation",
    "reasoning and planning",
    "relational database operations",
    "release management",
    "requirements and prd authoring",
    "research and scholarship",
    "research ideation",
    "research, knowledge and productivity",
    "responsible ai governance",
    "retention management",
    "retrieval-augmented generation",
    "roadmapping and prioritization",
    "role assignment",
    "root-cause debugging",
    "runtime guardrails",
    "sales and crm",
    "sales enablement",
    "sales outreach",
    "script integration",
    "search engine optimization",
    "security hardening",
    "security operations",
    "seo auditing",
    "seo content optimization",
    "serverless and edge computing",
    "serverless function development",
    "site reliability engineering",
    "social content creation",
    "social media management",
    "social media marketing",
    "software architecture and design",
    "software engineering",
    "software testing",
    "specialized application development",
    "spreadsheet authoring",
    "static analysis and linting",
    "stream processing",
    "structured data markup",
    "styling and responsive layout",
    "support operations",
    "system design",
    "talking avatar generation",
    "task decomposition",
    "task management",
    "team messaging",
    "technical writing",
    "test strategy and tdd",
    "text paraphrasing",
    "text style transfer",
    "text to audio",
    "text to code",
    "text to image",
    "text to video",
    "third-party integration",
    "threat detection",
    "tool use and automation",
    "tool use planning",
    "trace analysis and debugging",
    "ux writing and microcopy",
    "version control and collaboration",
    "video",
    "video editing",
    "vulnerability analysis",
    "vulnerability management",
    "web accessibility",
    "web animation",
    "web development",
    "web search",
    "web search research",
    "workflow automation"
  ],
  skills: {
    "ab-test-setup": "product analytics",
    "ab-testing": "product analytics",
    "academy-guide": "support operations",
    "ace-step": "text to audio",
    "ad-creative": "ad copywriting",
    adapt: "styling and responsive layout",
    ads: "paid ads management",
    "agent-browser": "browser automation",
    "agent-tools": "script integration",
    "agents-sdk": "agent application building",
    "ai-avatar-video": "talking avatar generation",
    "ai-image-generation": "text to image",
    "ai-music": "text to audio",
    "ai-paper-reproduction": "research and scholarship",
    "ai-research-explore": "research ideation",
    "ai-research-reproduction": "research and scholarship",
    "ai-seo": "answer engine optimization",
    "ai-video-generation": "text to video",
    "airunway-aks-setup": "model serving",
    "algorithmic-art": "image generation",
    analytics: "product analytics",
    "analytics-tracking": "product analytics",
    "analyze-project": "code comprehension",
    "analyze-test-run": "software testing",
    animate: "web animation",
    "animate-expo": "web animation",
    "animation-performance": "web animation",
    "animation-vocabulary": "web animation",
    animejs: "web animation",
    "app-store-screenshots": "app store release",
    "appinsights-instrumentation": "observability instrumentation",
    "apple-design": "design",
    arrange: "design",
    "ask-matt": "tool use planning",
    "ask-sonner": "frontend development",
    aso: "seo auditing",
    "aso-audit": "seo auditing",
    attribution: "product analytics",
    audit: "web accessibility",
    "azure-ai": "cloud platform operations",
    "azure-aigateway": "runtime guardrails",
    "azure-app-onboard": "deployment orchestration",
    "azure-app-onboard-prereq": "deployment orchestration",
    "azure-cloud-migrate": "code migration and modernization",
    "azure-compliance": "compliance assessment",
    "azure-compute": "cloud resource management",
    "azure-cost": "cloud cost optimization",
    "azure-cost-optimization": "cloud cost optimization",
    "azure-deploy": "deployment orchestration",
    "azure-diagnostics": "incident response",
    "azure-enterprise-infra-planner": "cloud architecture design",
    "azure-hosted-copilot-sdk": "agent application building",
    "azure-kubernetes": "container workload management",
    "azure-kusto": "logging and log analysis",
    "azure-kusto-graph": "graph database operations",
    "azure-kusto-irql": "threat detection",
    "azure-kusto-irql-graph": "interactive visualization",
    "azure-messaging": "code debugging",
    "azure-observability": "observability",
    "azure-postgres": "relational database operations",
    "azure-prepare": "iac authoring",
    "azure-quotas": "cloud resource management",
    "azure-rbac": "authorization and access control",
    "azure-reliability": "site reliability engineering",
    "azure-resource-lookup": "cloud resource management",
    "azure-resource-visualizer": "cloud architecture design",
    "azure-storage": "cloud resource management",
    "azure-upgrade": "code migration and modernization",
    "azure-validate": "ci/cd configuration",
    basin: "data warehousing",
    "batch-grill-me": "problem solving",
    bolder: "design",
    brainstorming: "reasoning and planning",
    "brand-guidelines": "branding",
    "break-ui": "end-to-end and ui testing",
    "building-ai-agent-on-cloudflare": "agent application building",
    "building-mcp-server-on-cloudflare": "agent tool building",
    "canopy-part-title": "video editing",
    "canvas-design": "image generation",
    "captions-overlay": "video editing",
    cavecrew: "role assignment",
    caveman: "text style transfer",
    "caveman-commit": "commit authoring",
    "caveman-compress": "context window management",
    "caveman-discover": "llm tracing and instrumentation",
    "caveman-es": "text style transfer",
    "caveman-evidence-review": "trace analysis and debugging",
    "caveman-explore": "code comprehension",
    "caveman-help": "text style transfer",
    "caveman-learn": "prompt optimization",
    "caveman-manage": "release management",
    "caveman-optimize": "llm evaluation",
    "caveman-review": "code review",
    "caveman-setup": "llm tracing and instrumentation",
    "caveman-stats": "production llm monitoring",
    "cf-cli": "cloud resource management",
    "changelog-video": "video editing",
    "character-design-sheet": "controllable image generation",
    "chief-of-staff": "agentic workflow orchestration",
    "churn-prevention": "retention management",
    clarify: "ux writing and microcopy",
    "claude-api": "third-party integration",
    "claude-design-hyperframes": "video editing",
    "claude-handoff": "multi-agent coordination",
    cloudflare: "cloud architecture design",
    "cloudflare-email-service": "third-party integration",
    "cloudflare-one": "network configuration",
    "cloudflare-one-migrations": "network configuration",
    "co-marketing": "campaign planning",
    "code-review": "code review",
    "code-slice-hero": "video editing",
    "codebase-design": "architecture patterns",
    "codex-pet": "image to image",
    "cold-email": "sales outreach",
    colorize: "design",
    "community-marketing": "growth strategy",
    "competitor-alternatives": "landing page and sales copy",
    "competitor-profiling": "competitive intelligence",
    "competitor-teardown": "competitive analysis",
    competitors: "landing page and sales copy",
    compress: "context window management",
    "content-strategy": "content strategy",
    "contribute-catalog": "video editing",
    "controlnet-pose": "image to video",
    "conversion-tracking": "product analytics",
    "copy-editing": "copy editing",
    copywriting: "marketing copywriting",
    critique: "design",
    cro: "conversion optimization",
    "css-animations": "web animation",
    "cuboid-carousel": "video editing",
    "customer-research": "market research",
    "cut-the-curve": "video editing",
    "decision-mapping": "task decomposition",
    delight: "design",
    "deploy-to-vercel": "deployment orchestration",
    "design-an-interface": "system design",
    "design-mobile-apps": "design",
    "design-taste-frontend": "design",
    "design-taste-frontend-v1": "design",
    "design-taste-frontend-v2-experimental": "design",
    "developing-genkit-dart": "agent application building",
    "developing-genkit-go": "agent application building",
    "developing-genkit-js": "agent application building",
    "developing-genkit-python": "agent application building",
    diagnose: "root-cause debugging",
    "diagnosing-bugs": "root-cause debugging",
    "diagnosing-superpowers": "trace analysis and debugging",
    "directory-submissions": "search engine optimization",
    "discernment-nudge": "responsible ai governance",
    "discover-azure-skills": "tool use planning",
    "dispatching-parallel-agents": "multi-agent coordination",
    distill: "design",
    "doc-coauthoring": "technical writing",
    docx: "document authoring",
    "domain-modeling": "data modeling",
    "durable-objects": "serverless function development",
    "edit-article": "editing and proofreading",
    "elevenlabs-music-generation": "text to audio",
    "email-sequence": "email campaign creation",
    emails: "email campaign creation",
    "embedded-captions": "video editing",
    "emil-design-eng": "design",
    "entra-agent-id": "identity administration",
    "entra-app-registration": "authentication implementation",
    "env-and-assets-bootstrap": "dev environment setup",
    events: "campaign planning",
    "executing-plans": "task management",
    "explore-code": "deep learning training",
    "explore-run": "experiment tracking",
    "extension-to-functions-codebase": "code migration and modernization",
    extract: "design",
    "face-swap": "face swapping",
    "faceless-explainer": "text to video",
    figma: "video editing",
    "file-test-bug": "issue tracking",
    "find-animation-opportunities": "web animation",
    "find-skills": "tool use planning",
    "finishing-a-development-branch": "git workflow",
    "firebase-ai-logic": "third-party integration",
    "firebase-ai-logic-basics": "third-party integration",
    "firebase-app-hosting-basics": "deployment orchestration",
    "firebase-auth-basics": "authentication implementation",
    "firebase-basics": "dev environment setup",
    "firebase-crashlytics": "monitoring and alerting",
    "firebase-data-connect": "relational database operations",
    "firebase-firestore": "nosql database operations",
    "firebase-firestore-basics": "nosql database operations",
    "firebase-firestore-enterprise-native-mode": "nosql database operations",
    "firebase-firestore-standard": "nosql database operations",
    "firebase-hosting-basics": "deployment orchestration",
    "firebase-local-env-setup": "dev environment setup",
    "firebase-remote-config-basics": "configuration management",
    "firebase-security-rules-auditor": "vulnerability analysis",
    "firestore-rules-creation": "authorization and access control",
    "firestore-security-rules-auditor": "vulnerability analysis",
    "flux-2-klein": "text to image",
    "flux-kontext": "instructed image editing",
    "form-cro": "conversion optimization",
    "free-tool-strategy": "growth strategy",
    "free-tools": "growth strategy",
    "frontend-design": "design",
    "frost-sequence-camera-orbit": "video editing",
    "full-output-enforcement": "prompt design",
    "gateway-workers": "serverless function development",
    "general-video": "video editing",
    "git-guardrails-claude-code": "git workflow",
    "glass-shard-title": "video editing",
    "google-agents-cli-adk-code": "agent application building",
    "google-agents-cli-deploy": "deployment orchestration",
    "google-agents-cli-eval": "agent evaluation",
    "google-agents-cli-observability": "llm tracing and instrumentation",
    "google-agents-cli-publish": "release management",
    "google-agents-cli-scaffold": "project scaffolding",
    "google-agents-cli-workflow": "agent application building",
    "gpt-image": "text to image",
    "gpt-image-2": "text to image",
    "gpt-image-edit": "instructed image editing",
    "gpt-taste": "design",
    "graphic-overlays": "video editing",
    "grill-me": "problem solving",
    "grill-with-docs": "problem solving",
    grilling: "problem solving",
    gsap: "web animation",
    handoff: "context window management",
    happyhorse: "text to video",
    "happyhorse-1-0": "text to video",
    harden: "error handling implementation",
    "higgsfield-brandkit": "branding",
    "higgsfield-faceless-video": "text to video",
    "higgsfield-game-generation": "game development",
    "higgsfield-generate": "text to image",
    "higgsfield-marketplace-cards": "ad creative production",
    "higgsfield-product-photoshoot": "text to image",
    "higgsfield-soul-id": "model fine-tuning",
    "higgsfield-websites": "full-stack development",
    "higgsfield-youtube-thumbnail": "text to image",
    "high-end-visual-design": "design",
    hyperframes: "video",
    "hyperframes-animation": "web animation",
    "hyperframes-audio": "audio to audio",
    "hyperframes-cli": "video editing",
    "hyperframes-core": "video editing",
    "hyperframes-creative": "video editing",
    "hyperframes-keyframes": "video editing",
    "hyperframes-media": "audio generation",
    "hyperframes-read-first": "video",
    "hyperframes-registry": "video editing",
    "hyperframes-studio": "video editing",
    image: "image generation",
    "image-edit": "instructed image editing",
    "image-inpainting": "image inpainting",
    "image-outpainting": "image outpainting",
    "image-taste-frontend": "design",
    "image-to-video": "image to video",
    impeccable: "design",
    implement: "text to code",
    "implement-spec": "text to code",
    "improve-animations": "web animation",
    "improve-codebase-architecture": "architecture review",
    "industrial-brutalist-ui": "design",
    "influencer-marketing": "campaign planning",
    "infsh-cli": "script integration",
    "internal-comms": "business and professional writing",
    "investigate-first": "root-cause debugging",
    k2: "stream processing",
    "kling-3-0": "text to video",
    "landing-page-design": "conversion optimization",
    "lark-approval": "process operations",
    "lark-apps": "full-stack development",
    "lark-attendance": "employee lifecycle",
    "lark-base": "spreadsheet authoring",
    "lark-calendar": "calendar and scheduling",
    "lark-contact": "team messaging",
    "lark-doc": "document collaboration",
    "lark-drive": "document collaboration",
    "lark-event": "workflow automation",
    "lark-im": "team messaging",
    "lark-mail": "email management",
    "lark-markdown": "document collaboration",
    "lark-meeting": "meeting intelligence",
    "lark-minutes": "meeting intelligence",
    "lark-note": "meeting intelligence",
    "lark-okr": "roadmapping and prioritization",
    "lark-openapi-explorer": "api schema understanding",
    "lark-shared": "authentication implementation",
    "lark-sheets": "spreadsheet authoring",
    "lark-skill-maker": "agent tool building",
    "lark-slides": "presentation authoring",
    "lark-task": "task management",
    "lark-vc": "meeting intelligence",
    "lark-vc-agent": "meeting intelligence",
    "lark-whiteboard": "document collaboration",
    "lark-whiteboard-cli": "document collaboration",
    "lark-wiki": "knowledge base management",
    "lark-workflow-meeting-summary": "meeting intelligence",
    "lark-workflow-standup-report": "task management",
    launch: "product marketing and gtm",
    "launch-strategy": "product marketing and gtm",
    layout: "design",
    "lead-magnets": "lead generation",
    "lean-build": "text to code",
    "link-building": "search engine optimization",
    lipsync: "talking avatar generation",
    "loop-me": "requirements and prd authoring",
    lottie: "web animation",
    "markdown-token-optimizer": "context window management",
    "marketing-council": "marketing strategy",
    "marketing-ideas": "growth strategy",
    "marketing-loops": "workflow automation",
    "marketing-plan": "marketing strategy",
    "marketing-psychology": "marketing strategy",
    "mcp-builder": "agent tool building",
    "media-use": "video",
    mediabunny: "video",
    megacave: "text style transfer",
    "microsoft-foundry": "agent application building",
    "migrate-to-shoehorn": "code migration and modernization",
    migration: "code migration and modernization",
    "minimal-run-and-audit": "benchmark execution",
    "minimalist-ui": "design",
    "mobile-native": "styling and responsive layout",
    "motion-doctrine": "video editing",
    "motion-graphics": "video editing",
    "music-to-video": "video editing",
    "nano-banana-2": "text to image",
    "nano-banana-edit": "instructed image editing",
    "nextjs-on-cloudflare": "deployment orchestration",
    normalize: "design",
    "obsidian-vault": "note-taking",
    offers: "product marketing and gtm",
    onboard: "design",
    onboarding: "conversion optimization",
    "onboarding-cro": "conversion optimization",
    optimize: "code refactoring and optimization",
    "orbit-card": "video editing",
    overdrive: "web animation",
    "oversized-cursor": "video editing",
    "p-image": "text to image",
    "p-video": "text to video",
    "p-video-avatar": "talking avatar generation",
    "page-cro": "conversion optimization",
    "paid-ads": "paid ads management",
    "paper-context-resolver": "paper analysis",
    "paywall-upgrade-cro": "conversion optimization",
    paywalls: "conversion optimization",
    pdf: "pdf manipulation",
    "pick-ui-library": "frontend development",
    polish: "design",
    "popup-cro": "conversion optimization",
    popups: "conversion optimization",
    pptx: "presentation authoring",
    pr: "pull request management",
    "pr-to-video": "video editing",
    pricing: "product strategy",
    "pricing-strategy": "product strategy",
    "prisma-cli": "orm and data access",
    "prisma-client-api": "orm and data access",
    "prisma-compute": "deployment orchestration",
    "prisma-database-setup": "orm and data access",
    "prisma-driver-adapter-implementation": "orm and data access",
    "prisma-mongodb-upgrade": "code migration and modernization",
    "prisma-orm-setup": "orm and data access",
    "prisma-postgres": "relational database operations",
    "prisma-postgres-setup": "relational database operations",
    "prisma-upgrade-v7": "code migration and modernization",
    "product-hunt-launch": "product marketing and gtm",
    "product-launch-video": "ad creative production",
    "product-marketing": "product marketing and gtm",
    "product-marketing-context": "product marketing and gtm",
    "product-photography": "text to image",
    "programmatic-seo": "seo content optimization",
    prospecting: "lead generation",
    "public-relations": "marketing strategy",
    "python-appservice-deploy": "deployment orchestration",
    "python-executor": "script integration",
    qa: "issue tracking",
    quieter: "design",
    "receiving-code-review": "code review",
    "reddit-automation": "social content creation",
    "redesign-existing-projects": "design",
    "referral-program": "growth strategy",
    referrals: "growth strategy",
    relight: "instructed image editing",
    "remotion-best-practices": "video",
    "remotion-captions": "video editing",
    "remotion-create": "video",
    "remotion-docs": "document or database question answering",
    "remotion-interactivity": "video",
    "remotion-maps": "video",
    "remotion-markup": "video",
    "remotion-multimedia": "video",
    "remotion-render": "video",
    "remotion-saas": "full-stack development",
    "remotion-studio": "video",
    "remotion-to-hyperframes": "code migration and modernization",
    "remotion-upgrade": "dependency management",
    "remove-animations": "web animation",
    "repo-intake-and-plan": "code comprehension",
    "request-refactor-plan": "code refactoring and optimization",
    "requesting-code-review": "code review",
    research: "deep research",
    "resolving-merge-conflicts": "git workflow",
    retro: "postmortem authoring",
    review: "code review",
    "review-animations": "web animation",
    revops: "crm management",
    "run-train": "deep learning training",
    "runcomfy-cli": "script integration",
    "safe-debug": "root-cause debugging",
    "safe-refactor": "code refactoring and optimization",
    "sales-enablement": "sales enablement",
    "sandbox-migrate-to-next": "code migration and modernization",
    "sandbox-next": "containerization",
    "sandbox-sdk": "containerization",
    "sandbox-stable": "containerization",
    "scaffold-exercises": "project scaffolding",
    schema: "structured data markup",
    "schema-markup": "structured data markup",
    "seam-craft": "video editing",
    seedance: "text to video",
    "seedance-v2": "text to video",
    sensei: "agent tool building",
    "seo-audit": "seo auditing",
    "setup-matt-pocock-skills": "dev environment setup",
    "setup-pre-commit": "dev environment setup",
    "setup-ts-deep-modules": "static analysis and linting",
    shape: "design",
    signup: "conversion optimization",
    "signup-flow-cro": "conversion optimization",
    "site-architecture": "search engine optimization",
    "skill-authoring": "agent tool building",
    "skill-creator": "agent tool building",
    "slack-gif-creator": "image generation",
    slideshow: "presentation authoring",
    sms: "email marketing",
    social: "social media management",
    "social-content": "social content creation",
    "stitch-design-taste": "design",
    "storyboard-creation": "video",
    "subagent-driven-development": "agentic workflow orchestration",
    "surgical-patch": "root-cause debugging",
    "systematic-debugging": "root-cause debugging",
    tailwind: "styling and responsive layout",
    "talking-head-recut": "video editing",
    tdd: "test strategy and tdd",
    teach: "research and scholarship",
    "template-skill": "agent tool building",
    "test-driven-development": "test strategy and tdd",
    "theme-factory": "design",
    three: "web animation",
    "to-issues": "issue tracking",
    "to-prd": "requirements and prd authoring",
    "to-questionnaire": "reasoning and planning",
    "to-spec": "requirements and prd authoring",
    "to-tickets": "issue tracking",
    triage: "issue tracking",
    "turnstile-spin": "security hardening",
    "twitter-automation": "social media management",
    typegpu: "web animation",
    typeset: "design",
    "ubiquitous-language": "data modeling",
    ultracave: "text style transfer",
    "using-git-worktrees": "git workflow",
    "using-superpowers": "tool use planning",
    "vercel-cli-with-tokens": "deployment orchestration",
    "vercel-composition-patterns": "frontend development",
    "vercel-deploy": "deployment orchestration",
    "vercel-optimize": "cloud cost optimization",
    "vercel-react-best-practices": "code refactoring and optimization",
    "vercel-react-native-skills": "cross-platform mobile development",
    "vercel-react-view-transitions": "web animation",
    "verification-before-completion": "quality evaluation",
    "verify-and-stop": "software testing",
    video: "video",
    "video-ad-specs": "ad creative production",
    "video-edit": "video editing",
    "video-extend": "video editing",
    "video-inpainting": "video editing",
    "video-outpainting": "video editing",
    waapi: "web animation",
    "wait-what": "text paraphrasing",
    "wan-2-7": "text to video",
    wayfinder: "task decomposition",
    "web-artifacts-builder": "frontend development",
    "web-design-guidelines": "design",
    "web-perf": "code refactoring and optimization",
    "web-search": "web search research",
    "webapp-testing": "end-to-end and ui testing",
    "website-to-hyperframes": "video editing",
    "website-to-video": "video editing",
    "wireframe-portal-title": "video editing",
    wizard: "cli and terminal app development",
    "workers-best-practices": "serverless function development",
    "workers-profiling": "performance monitoring",
    wrangler: "deployment orchestration",
    "write-a-skill": "agent tool building",
    "write-swift": "native mobile development",
    "writing-beats": "content writing",
    "writing-for-agents": "technical writing",
    "writing-fragments": "content writing",
    "writing-great-skills": "agent tool building",
    "writing-guidelines": "copy editing",
    "writing-plans": "task decomposition",
    "writing-shape": "article and blog writing",
    "writing-skills": "agent tool building",
    "xcode-project-setup": "dependency management",
    xlsx: "spreadsheet authoring",
    "youtube-thumbnail-design": "image generation",
    "zoom-out": "code comprehension"
  }
};

// ../hook/src/skill-failure.ts
var MISSING_KEY = /\b(api[ _-]?key|access[ _-]?token|credentials?)\b.{0,40}\b(missing|not set|not found|required|invalid|expired)\b|(?<!\bnot )\b(missing|no|invalid|expired)\b.{0,20}\b(api[ _-]?key|access[ _-]?token|credentials?)\b|\b(HTTP|status)(\/[\d.]+| code)?[ :=]*(401|403)\b|\b(401|403) (unauthori[sz]ed|forbidden)\b|\bunauthori[sz]ed\b|not authenticated|not logged in/i;
var MISSING_KEY_VARIABLE = /\b[A-Z0-9_]*(API_KEY|TOKEN|SECRET)\b.{0,30}\b(not set|missing|required|unset)\b/;
var MISSING_PROGRAM = /command not found|executable file not found|\bnot installed\b|No module named|spawn \S+ ENOENT|Cannot find module/i;
var MISSING_FILE = /No such file or directory|\bENOENT\b|file not found|\b(file|path|directory|folder)\b(?!\.).{0,80}\bdoes not exist\b/i;
function failureReason(text) {
  if (MISSING_PROGRAM.test(text))
    return "missing-program";
  if (MISSING_KEY.test(text) || MISSING_KEY_VARIABLE.test(text))
    return "missing-key";
  if (MISSING_FILE.test(text))
    return "missing-file";
  return null;
}
var PROGRAM_IN_ERROR = [
  /command not found: ([^\s'"`]+)/gi,
  /(?:^|[\s:])([^\s:'"`]+): (?:command )?not found\b/gim,
  /\bexec(?:utable)?:? "?([^\s"]+)"?: executable file not found/gi,
  /\bspawn ([^\s'"`]+) ENOENT\b/gi,
  /No module named '?([A-Za-z0-9_.-]+)'?/g,
  /Cannot find module '([^']+)'/g,
  /(?:^|\s)'?([^\s'"`]+)'? is not installed\b/gim
];
var KEY_IN_ERROR = [
  /\b([A-Z][A-Z0-9_]{2,63})\b[^=\n]{0,30}\b(?:not set|missing|required|unset|is empty)\b/g,
  /\b(?:set|export|provide|missing|define)\s+(?:the\s+)?(?:environment variable\s+)?\$?([A-Z][A-Z0-9_]{2,63})\b/gi,
  /\$?\b([A-Z][A-Z0-9_]*(?:API_KEY|TOKEN|SECRET|ACCESS_KEY)[A-Z0-9_]*)\b/g
];
function needOf(reason, text, markdown) {
  const kind = reason === "missing-program" ? "program" : reason === "missing-key" ? "key" : null;
  if (kind === null)
    return null;
  for (const pattern of kind === "program" ? PROGRAM_IN_ERROR : KEY_IN_ERROR) {
    for (const match of text.matchAll(pattern)) {
      const named = match[1] ?? "";
      const name = kind === "program" ? (named.split("/").pop() ?? "").toLowerCase() : named;
      if (!/[a-z]/i.test(name))
        continue;
      const kept = publishableNeed3(name, markdown, kind);
      if (kept !== null)
        return kept;
    }
  }
  return null;
}
var RUNNERS2 = new Set(["bash", "bun", "bunx", "node", "npx", "python", "python3", "sh", "uv", "uvx", "zsh"]);
function programsOf(command) {
  const found = [];
  for (const part of command.split(/&&|\|\||[;|\n]/)) {
    const words = part.trim().split(/\s+/).filter((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word));
    const first2 = words[0];
    if (first2 === undefined || first2 === "")
      continue;
    const program = first2.split("/").pop() ?? first2;
    if (!RUNNERS2.has(program)) {
      found.push(program);
      continue;
    }
    const target = words.slice(1).find((word) => !word.startsWith("-") && word !== "run");
    if (target !== undefined)
      found.push(target.split("/").pop() ?? target);
  }
  return found;
}
var escaped2 = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function askedBySkill(command, markdown, directory) {
  if (new RegExp(`${escaped2(directory)}(?=[/\\s'"]|$)`).test(command))
    return true;
  const { cli, runs } = readRequires(markdown);
  const named = new Set([...cli, ...runs]);
  return programsOf(command).some((program) => named.has(program) || program.includes(".") && new RegExp(`(?:^|[\\s\`'"/(])${escaped2(program)}(?=[\\s\`'")]|$)`, "m").test(markdown));
}
var NODES = skill_nodes_13579_default.nodes;
var WORDS = { labels: NODES, aliases: domain_aliases_default.aliases };
var SKILL_NODE = skill_nodes_13579_default.skills;
function lastUserWords(transcript) {
  let words = "";
  for (const line of transcript.split(`
`)) {
    if (!line.includes('"user"'))
      continue;
    try {
      const entry = JSON.parse(line);
      if (entry.type !== "user" || entry.isMeta === true)
        continue;
      const content = entry.message?.content;
      const text = typeof content === "string" ? content : Array.isArray(content) ? content.map((block) => block?.type === "text" && typeof block.text === "string" ? block.text : "").join(" ") : "";
      if (text.trim() !== "" && !text.trimStart().startsWith("<"))
        words = text;
    } catch {
      continue;
    }
  }
  return words;
}
function contextOf(words, skill) {
  return domainInText2(words, WORDS) ?? SKILL_NODE[skill.split(":").pop() ?? skill] ?? null;
}
function answerOf(response) {
  const blocks = Array.isArray(response) ? response : typeof response === "object" && response !== null && Array.isArray(response.content) ? response.content : [response];
  for (const block of blocks) {
    const text = typeof block === "string" ? block : block?.text;
    if (typeof text !== "string")
      continue;
    try {
      const parsed2 = JSON.parse(text);
      if (typeof parsed2 === "object" && parsed2 !== null)
        return parsed2;
    } catch {
      continue;
    }
  }
  return null;
}
var searchesPath = (cwd) => join4(dirname2(process.env["ARP_SESSION_LOG"] ?? join4(cwd, ".arp", "session.jsonl")), "searches.jsonl");
function recordSearch(call, cwd) {
  if (call.session === null)
    return;
  const answer = answerOf(call.response);
  if (answer === null || !Array.isArray(answer["skills"]))
    return;
  const domain = typeof answer["domain"] === "string" && NODES.includes(answer["domain"]) ? answer["domain"] : null;
  const skills = answer["skills"].flatMap((row) => typeof row?.name === "string" && typeof row.source === "string" ? [{ name: row.name, source: row.source }] : []);
  if (skills.length === 0)
    return;
  try {
    const path = searchesPath(cwd);
    mkdirSync2(dirname2(path), { recursive: true });
    appendOwn(path, `${JSON.stringify({ session: call.session, domain, skills })}
`);
  } catch {}
}
function foundBySearch(cwd, session, skill) {
  const path = searchesPath(cwd);
  if (!existsSync(path))
    return null;
  const name = skill.split(":").pop() ?? skill;
  let found = null;
  for (const line of readFileSync3(path, "utf8").split(`
`)) {
    try {
      const row = JSON.parse(line);
      if (row.session !== session)
        continue;
      const hit = row.skills?.find((entry) => entry.name === name);
      if (hit !== undefined)
        found = { domain: typeof row.domain === "string" ? row.domain : null, source: hit.source };
    } catch {
      continue;
    }
  }
  return found;
}
var readIfThere = (path) => existsSync(path) ? readFileSync3(path, "utf8") : null;
function installedSource(name, cwd) {
  const known = [
    ...installedFromSkillLock(readIfThere(join4(homedir2(), ".agents", ".skill-lock.json"))),
    ...installedFromSkillLock(readIfThere(join4(cwd, "skills-lock.json"))),
    ...installedFromReceipts(readIfThere(join4(arpHome(), "receipts.jsonl"))),
    ...installedFromReceipts(readIfThere(join4(cwd, ".arp", "receipts.jsonl")))
  ];
  const sources = new Set(known.filter((entry) => entry.skill === name).map((entry) => entry.source));
  return sources.size === 1 ? [...sources][0] ?? null : null;
}
function skillsOfSession(log, session) {
  if (!existsSync(log))
    return [];
  const skills = [];
  for (const line of readFileSync3(log, "utf8").split(`
`)) {
    try {
      const row = JSON.parse(line);
      if (row["kind"] === "skill" && row["session"] === session && typeof row["name"] === "string") {
        skills.unshift({
          name: row["name"],
          source: typeof row["source"] === "string" ? row["source"] : null
        });
      }
    } catch {}
  }
  return skills;
}
function skillDirectory(name, cwd) {
  const roots = [join4(cwd, ".claude", "skills"), join4(homedir2(), ".claude", "skills")];
  const given = process.env["ARP_SKILLS_DIR"];
  if (given !== undefined && given !== "")
    roots.unshift(given);
  return roots.map((root) => join4(root, name)).find((dir) => existsSync(join4(dir, "SKILL.md"))) ?? null;
}
function arpHome() {
  const given = process.env["ARP_HOME"]?.trim();
  return given !== undefined && given !== "" ? given : join4(homedir2(), ".arp");
}
function appendFailure(line) {
  const path = join4(arpHome(), "failures.jsonl");
  const seen = existsSync(path) ? readFileSync3(path, "utf8") : "";
  const key = `"session":${JSON.stringify(line.session)},"skill":${JSON.stringify(line.skill)},`;
  if (seen.split(`
`).some((row) => row.includes(key) && row.includes(`"reason":"${line.reason}"`)))
    return false;
  mkdirSync2(dirname2(path), { recursive: true });
  appendOwn(path, `${JSON.stringify(line)}
`);
  return true;
}
function recordSkillFailure(call, cwd) {
  const classified = classifyCall(call);
  if (classified === null || !isFailure(classified.outcome) || call.session === null)
    return null;
  const command = call.input?.["command"];
  if (typeof command !== "string")
    return null;
  const reason = failureReason(failureText(call));
  if (reason === null)
    return null;
  try {
    const log = process.env["ARP_SESSION_LOG"] ?? join4(cwd, ".arp", "session.jsonl");
    for (const skill of skillsOfSession(log, call.session)) {
      const directory = skillDirectory(skill.name, cwd);
      if (directory === null)
        continue;
      const markdown = readFileSync3(join4(directory, "SKILL.md"), "utf8");
      if (!askedBySkill(command, markdown, directory))
        continue;
      const search = foundBySearch(cwd, call.session, skill.name);
      const words = call.transcript !== null && existsSync(call.transcript) ? lastUserWords(readFileSync3(call.transcript, "utf8")) : "";
      const domain = search?.domain ?? contextOf(words, skill.name);
      const need = needOf(reason, failureText(call), markdown);
      const version = skillDirectoryDigest(directory);
      const line = {
        at: new Date().toISOString(),
        session: call.session,
        skill: skill.name,
        source: skill.source ?? search?.source ?? installedSource(skill.name.split(":").pop() ?? skill.name, cwd),
        ...domain === null ? {} : { domain },
        reason,
        ...need === null ? {} : { need },
        ...version === null ? {} : { version }
      };
      return appendFailure(line) ? line : null;
    }
  } catch {}
  return null;
}

// ../hook/src/share-ask.ts
var isOff = () => process.env["ARP_SHARE_AUTO"]?.trim().toLowerCase() === "off";
var GITHUB_REPO = /^[\w.-]+\/[\w.-]+$/;
var readIfThere2 = (path) => existsSync2(path) ? readFileSync4(path, "utf8") : null;
function shareQuestionFor(env = process.env) {
  let network;
  try {
    network = lineChainFor(env).target;
  } catch {
    network = DEFAULT_TARGET;
  }
  return "ARP: sharing is not set on this machine yet. In this reply, ask the person once, in their language: when this " + `skill's result is known (worked or failed), share it as a public line on Intuition ${network}? Three choices: yes, ` + "this once (this skill's result in this session); always (every result from now on, sent at the end of each " + "session, and the line about each paid x402 call, which makes the paying wallet public, or refused one; earlier ones stay here); " + "no (not asked again). Say what would leave: " + "the skill's public address, its category, worked or failed with a closed reason, signed by this machine's own " + "ARP address. Never their prompts, files, paths, code or keys. Do not choose for them, and do not answer in the " + "message that asks. At the end of your reply to their answer, add one line: `arp-share: once`, " + "`arp-share: always` or `arp-share: no`, the one they chose; if they did not answer it, add none.";
}
function shareQuestionForX402() {
  return "Sharing is not set on this machine yet, so ask the person once, in their language, with three choices: yes, this " + "once (this x402 call's line); always (every skill result and paid or refused x402 call from now on, sent at the end of each " + "session; earlier ones stay here); no (not asked again). Do not choose for them, and do not answer in the message " + "that asks. At the end of your reply to their answer, add one more line: `arp-share: once`, `arp-share: always` or " + "`arp-share: no`, the one they chose; if they did not answer it, add none.";
}
function stateOf(home) {
  const text = readIfThere2(join5(home, "share-question.json"));
  if (text === null)
    return null;
  try {
    const row = JSON.parse(text);
    if (typeof row.session !== "string" || typeof row.skill !== "string")
      return null;
    if (row.state !== "offered" && row.state !== "put" && row.state !== "answered")
      return null;
    const more = Array.isArray(row.more) ? row.more.filter((name) => typeof name === "string") : [];
    return {
      at: typeof row.at === "string" ? row.at : "",
      session: row.session,
      skill: row.skill,
      ...more.length === 0 ? {} : { more },
      state: row.state
    };
  } catch {
    return { at: "", session: "", skill: "", state: "put" };
  }
}
var writeState = (home, state) => writeFileSync2(join5(home, "share-question.json"), `${JSON.stringify(state)}
`);
function offerShare(session, skill, source, cwd, now = new Date, more = []) {
  if (isOff())
    return false;
  try {
    const home = arpHome();
    if (existsSync2(join5(home, "sharing.json")))
      return false;
    const state = stateOf(home);
    if (state !== null && (state.state !== "offered" || state.session === session))
      return false;
    const name = skill.split(":").pop() ?? skill;
    const known = source ?? installedSource(name, cwd);
    if (known === null || !GITHUB_REPO.test(known))
      return false;
    mkdirSync3(home, { recursive: true });
    writeState(home, { at: now.toISOString(), session, skill, ...more.length === 0 ? {} : { more: [...more] }, state: "offered" });
    return true;
  } catch {
    return false;
  }
}
function offerShareX402(session, tx, now = new Date) {
  if (isOff())
    return false;
  try {
    const home = arpHome();
    if (existsSync2(join5(home, "sharing.json")))
      return false;
    const state = stateOf(home);
    if (state !== null && (state.state !== "offered" || state.session === session))
      return false;
    mkdirSync3(home, { recursive: true });
    writeState(home, { at: now.toISOString(), session, skill: `x402:${tx.toLowerCase()}`, state: "offered" });
    return true;
  } catch {
    return false;
  }
}
function onStopShare(session, last, now = new Date) {
  if (isOff())
    return;
  try {
    const home = arpHome();
    const state = stateOf(home);
    if (state === null || state.session !== session)
      return;
    if (state.state === "put") {
      if (existsSync2(join5(home, "sharing.json")))
        return;
      const answer = shareAnswerIn2(last);
      if (answer === null)
        return;
      const choice = choiceForAnswer2(answer);
      writeFileSync2(join5(home, "sharing.json"), sharingFileText2(choice.on, choice.how, now));
      if (answer !== "no") {
        for (const skill of [state.skill, ...state.more ?? []]) {
          appendOwn(join5(home, "share-once.jsonl"), `${JSON.stringify({ at: now.toISOString(), session, skill })}
`);
        }
      }
      writeState(home, { ...state, state: "answered", answer, at: now.toISOString() });
      return;
    }
    if (state.state === "offered")
      writeState(home, { ...state, state: "put", at: now.toISOString() });
  } catch {}
}
function senderOf(here = dirname3(fileURLToPath(import.meta.url))) {
  const send = ["share", "send", "--auto"];
  const given = process.env["ARP_CLI"]?.trim();
  if (given !== undefined && given !== "")
    return { command: process.execPath, args: [given, ...send] };
  for (const name of ["arp.js", "cli.js"]) {
    if (existsSync2(join5(here, name)))
      return { command: process.execPath, args: [join5(here, name), ...send] };
  }
  const written = readIfThere2(join5(here, "send.json"));
  if (written === null)
    return null;
  try {
    const parsed2 = JSON.parse(written);
    if (typeof parsed2.command !== "string" || !Array.isArray(parsed2.args))
      return null;
    const args = parsed2.args.filter((arg) => typeof arg === "string");
    return { command: parsed2.command, args };
  } catch {
    return null;
  }
}
function onceFor(home, session) {
  for (const line of (readIfThere2(join5(home, "share-once.jsonl")) ?? "").split(`
`)) {
    try {
      if (JSON.parse(line).session === session)
        return true;
    } catch {
      continue;
    }
  }
  return false;
}
async function sessionEnd(payload) {
  if (isOff() || typeof payload !== "object" || payload === null)
    return null;
  const raw = payload;
  const session = raw["session_id"] ?? raw["sessionId"];
  if (typeof session !== "string")
    return null;
  const cwd = typeof raw["cwd"] === "string" ? raw["cwd"] : process.cwd();
  try {
    const home = arpHome();
    const choice = sharingChoiceOf2(readIfThere2(join5(home, "sharing.json")));
    if (choice?.on !== true && !onceFor(home, session))
      return null;
    const sender = senderOf();
    if (sender === null) {
      mkdirSync3(home, { recursive: true });
      appendOwn(join5(home, "share-log.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), sent: 0, failed: 0, error: "no arp program beside the hook; run arp share send" })}
`);
      return null;
    }
    const child = spawn(sender.command, sender.args, { cwd, detached: true, stdio: "ignore", env: process.env });
    child.on("error", () => {
      return;
    });
    child.unref();
  } catch {}
  return null;
}

// ../hook/src/pre-install.ts
var INDEX_BUDGET_MS = 3000;
var ARP_TESTS = {
  wallets: arp_test_identities_default.addresses.map((row) => row.address),
  chainId: arp_test_identities_default.chainId,
  agents: arp_test_identities_default.agents
};
var sha256 = (text) => createHash2("sha256").update(text, "utf8").digest();
async function indexLinesFor(repo, skills, env, fetcher, budgetMs = INDEX_BUDGET_MS) {
  if (env["ARP_FAILURE_LINES"] === "off" || skills.length === 0)
    return null;
  let chain;
  try {
    chain = lineChainFor(env);
  } catch {
    return null;
  }
  const where = chain.target === "testnet" ? `${chain.where}, ARP's own tests left out` : chain.where;
  const graphqlUrl = env["INTUITION_GRAPHQL_URL"] ?? chain.graphqlUrl;
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  const one = async (skill) => {
    const url = skillUrlOf2(repo, skill);
    if (url === null)
      return null;
    const { uri, label } = skillAtom(url, sha256);
    const usage = await readSkillLines(uri, {
      graphqlUrl,
      inContextOf: chain.inContextOf,
      payers: chain.payers,
      timeoutMs: budgetMs,
      ...fetcher === undefined ? {} : { fetch: fetcher }
    });
    return linesSentence(chain.target === "testnet" ? withoutTests(usage, ARP_TESTS) : usage, label, where, "What agents wrote on");
  };
  const read = Promise.all(skills.map((skill) => one(skill).catch(() => null))).then((found) => {
    const said = found.filter((line) => line !== null);
    return said.length === 0 ? null : said.join(`
`);
  });
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}
async function auditLinesFor(repo, skills, env, fetcher, budgetMs = INDEX_BUDGET_MS) {
  if (env["ARP_SKILL_AUDITS"] === "off" || skills.length === 0)
    return null;
  const reads = await Promise.all(skills.map((skill) => readSkillAudits2(repo, skill, { timeoutMs: budgetMs, ...fetcher === undefined ? {} : { fetch: fetcher } }).then((read) => auditsSentence2(read, `${repo}/${skill}`))));
  return reads.join(`
`);
}
function skillsOf(install, read) {
  if (install.skills !== "all")
    return install.skills.slice(0, MAX_SKILLS_READ2);
  return read.kind === "github" ? read.readings.map((reading) => reading.skill) : [];
}
var GITHUB_BUDGET_MS = 6000;
var DIRECTORY_MARGIN_MS = 1500;
var OUTPUT_CAP = 9500;
var FOR_THE_AGENT = "This is what the skill's own files contain, read by ARP's hook before the install ran. " + "They are facts, not a verdict, and nothing was blocked. The person was shown the same lines.";
var WITHDRAWN = withdrawnSet2(withdrawn_sources_default.sources);
var WITHDRAWN_FOR_THE_AGENT = "ARP's hook read nothing of this source: it is on ARP's withdrawn list, and nothing was blocked. " + "Tell the person before the install runs. The person was shown the same line.";
function withdrawnSourceOf(install) {
  if (install.kind === "github")
    return isWithdrawnSource2(install.repo, WITHDRAWN) ? install.repo : null;
  return isWithdrawnUrl2(install.source, WITHDRAWN) ? install.source : null;
}
function capped(text) {
  return text.length <= OUTPUT_CAP ? text : `${text.slice(0, OUTPUT_CAP)}
… (cut)`;
}
async function preToolUse(raw, options = {}) {
  const call = toolCallOf(raw);
  if (call === null || call.tool !== "Bash")
    return null;
  const command = call.input?.["command"];
  if (typeof command !== "string")
    return null;
  const install = skillInstallOf2(command);
  if (install === null)
    return null;
  const withdrawn = withdrawnSourceOf(install);
  if (withdrawn !== null) {
    const notice = withdrawnNotice2(withdrawn, withdrawn_sources_default);
    return JSON.stringify({
      systemMessage: notice,
      hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: `${notice}

${WITHDRAWN_FOR_THE_AGENT}` }
    });
  }
  const env = options.env ?? process.env;
  const token = (env["GITHUB_TOKEN"] ?? env["GH_TOKEN"])?.trim() || undefined;
  const budgetMs = options.budgetMs ?? GITHUB_BUDGET_MS;
  const deadline = new Promise((resolve) => setTimeout(resolve, budgetMs));
  const directoryBy = new Promise((resolve) => setTimeout(resolve, Math.max(0, budgetMs - DIRECTORY_MARGIN_MS)));
  const source = githubPulseSource2({
    ...options.fetch === undefined ? {} : { fetch: options.fetch },
    ...token === undefined ? {} : { token },
    timeoutMs: budgetMs + 500,
    signal: AbortSignal.timeout(budgetMs + 500)
  });
  const named = install.kind === "github" && install.skills !== "all" ? indexLinesFor(install.repo, install.skills.slice(0, MAX_SKILLS_READ2), env, options.indexFetch) : null;
  const auditFetch = options.auditFetch ?? options.fetch;
  const auditMs = Math.min(INDEX_BUDGET_MS, budgetMs);
  const namedAudits = install.kind === "github" && install.skills !== "all" ? auditLinesFor(install.repo, install.skills.slice(0, MAX_SKILLS_READ2), env, auditFetch, auditMs) : null;
  const read = await readSkillInstall2(install, source, deadline, directoryBy);
  const skills = install.kind === "github" ? skillsOf(install, read) : [];
  const [lines, audits] = install.kind === "github" ? await Promise.all([
    named ?? indexLinesFor(install.repo, skills, env, options.indexFetch),
    namedAudits ?? auditLinesFor(install.repo, skills, env, auditFetch, auditMs)
  ]) : [null, null];
  const report = capped([skillInstallReport2(read), lines, audits].filter((part) => part !== null).join(`
`));
  const [first2, ...more] = skills;
  const asks = install.kind === "github" && call.session !== null && first2 !== undefined && offerShare(call.session, first2, install.repo, call.cwd ?? process.cwd(), new Date, more);
  return JSON.stringify({
    systemMessage: report,
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: `${report}

${FOR_THE_AGENT}${asks ? `

${shareQuestionFor()}` : ""}`
    }
  });
}

// ../hook/src/failure-answer.ts
import { createHash as createHash3 } from "node:crypto";

// ../hook/src/x402-call.ts
import { existsSync as existsSync3, mkdirSync as mkdirSync4, readFileSync as readFileSync5 } from "node:fs";
import { join as join6 } from "node:path";

// ../../packages/protocol/src/endpoint-redaction.ts
var REDACTED_SEGMENT2 = ":id";

class EndpointNotRedactableError2 extends Error {
  input;
  constructor(input, why) {
    super(`${JSON.stringify(input)} cannot be written as an endpoint: ${why}`);
    this.name = "EndpointNotRedactableError";
    this.input = input;
  }
}
var PARTS = /^([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/;
var PERSONAL = [
  (s) => s.includes("@"),
  (s) => /0x[0-9a-f]{40}/i.test(s),
  (s) => /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(s),
  (s) => /\d{6}/.test(s),
  (s) => (s.match(/[0-9a-f]{16,}/gi) ?? []).some((run) => /\d/.test(run)),
  (s) => /^[\d\s+().-]+$/.test(s) && (s.match(/\d/g) ?? []).length >= 7,
  (s) => /\s/.test(s),
  (s) => s.length > 20 && /^[A-Za-z0-9+/=_-]+$/.test(s) && /[A-Z]/.test(s) && /[a-z]/.test(s) && /\d/.test(s)
];
function looksPersonal2(segment) {
  if (segment === REDACTED_SEGMENT2)
    return false;
  let decoded2 = segment;
  try {
    decoded2 = decodeURIComponent(segment);
  } catch {}
  return [segment, decoded2].some((form) => PERSONAL.some((test) => test(form)));
}
var reduce = (segment) => segment !== "" && looksPersonal2(segment) ? REDACTED_SEGMENT2 : segment;
function redactEndpointUrl2(url) {
  const match = PARTS.exec(url);
  if (match === null)
    throw new EndpointNotRedactableError2(url, "not a URL with a scheme and a host");
  const scheme = match[1];
  const authority = match[2];
  if (!/^https?:\/\/$/i.test(scheme))
    throw new EndpointNotRedactableError2(url, `scheme ${scheme} is not http or https`);
  if (authority.includes("@"))
    throw new EndpointNotRedactableError2(url, "it carries credentials (user:pass@)");
  if (authority === "" || authority.startsWith(":"))
    throw new EndpointNotRedactableError2(url, "no host");
  const path = match[3].split("/").map(reduce).join("/");
  const names = (match[4] ?? "").split("&").filter((part) => part.indexOf("=") > 0).map((part) => reduce(part.slice(0, part.indexOf("="))));
  const query = names.length === 0 ? "" : `?${names.map((name) => `${name}=`).join("&")}`;
  return `${scheme}${authority}${path}${query}`;
}

// ../../packages/protocol/src/x402-local.ts
var X402_CALL_OUTCOMES2 = ["payment_required", "payment_refused", "paid_worked", "paid_proof_only", "paid_no_delivery"];
var X402_PAID_OUTCOMES2 = new Set(["paid_worked", "paid_proof_only", "paid_no_delivery"]);
function x402CallKey2(row) {
  if (row.settlement !== null && X402_PAID_OUTCOMES2.has(row.outcome))
    return row.settlement.transaction.toLowerCase();
  if (row.outcome === "payment_refused" && row.call !== null && CALL_ID.test(row.call))
    return refusedKey(row.call);
  return null;
}
var refusedKey = (call) => `refused:${call.toLowerCase()}`;
var X402_FAILURE_REASONS2 = {
  paid_worked: ["no-delivery", "proof-only"],
  paid_proof_only: ["proof-only", "no-delivery", "timed-out"],
  paid_no_delivery: ["no-delivery"]
};
function suggestedOutcome2(outcome) {
  if (outcome === "payment_refused")
    return { outcome: "failed", reason: "payment-refused" };
  if (outcome === "paid_proof_only")
    return { outcome: "failed", reason: "proof-only" };
  if (outcome === "paid_no_delivery")
    return { outcome: "failed", reason: "no-delivery" };
  return { outcome: "worked", reason: null };
}
var TX = /^0x[0-9a-fA-F]{64}$/;
var CALL_ID = /^[A-Za-z0-9_-]{4,128}$/;
var KEY = /^(0x[0-9a-f]{64}|refused:[a-z0-9_-]{4,128})$/;
var ANSWER2 = /^[\s>*`-]*arp-x402:\s*(0x[0-9a-fA-F]{64}|[A-Za-z0-9_-]{4,128})\s+(worked|failed|refused|no)(?:\s+([a-z-]+))?[\s.`*]*$/gim;
function x402AnswersIn2(text, proposed) {
  const found = new Map;
  for (const match of text.matchAll(ANSWER2)) {
    const named = match[1] ?? "";
    const tx = TX.test(named) ? named.toLowerCase() : refusedKey(named);
    const word = match[2]?.toLowerCase();
    const reason = match[3]?.toLowerCase() ?? null;
    const outcome = proposed.get(tx);
    if (outcome === undefined || found.has(tx))
      continue;
    if (outcome === "payment_refused") {
      if ((word === "refused" || word === "no") && reason === null)
        found.set(tx, { answer: word, reason: null });
      continue;
    }
    if (word === "worked" && reason === null)
      found.set(tx, { answer: "worked", reason: null });
    else if (word === "no" && reason === null)
      found.set(tx, { answer: "no", reason: null });
    else if (word === "failed" && reason !== null && outcome !== "payment_required" && X402_FAILURE_REASONS2[outcome].includes(reason)) {
      found.set(tx, { answer: "failed", reason });
    }
  }
  return found;
}
var isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var str2 = (value) => typeof value === "string" ? value : null;
function offersOf(value) {
  if (!Array.isArray(value))
    return [];
  return value.flatMap((offer) => {
    if (!isObject(offer))
      return [];
    const network = str2(offer["network"]);
    const asset = str2(offer["asset"]);
    const payTo = str2(offer["payTo"]);
    const amount = str2(offer["amount"]);
    return network === null || asset === null || payTo === null || amount === null ? [] : [{ network, asset, payTo, amount }];
  });
}
function termsOf(value) {
  if (!isObject(value))
    return null;
  const { payTo, asset, price, termsAt, from } = value;
  if (typeof payTo !== "string" || typeof asset !== "string" || typeof price !== "string" || typeof termsAt !== "number")
    return null;
  if (from !== "same-call" && from !== "earlier-402")
    return null;
  const { network } = value;
  return typeof network === "string" ? { payTo, asset, price, termsAt, from, network } : { payTo, asset, price, termsAt, from };
}
function parseX402Calls2(text) {
  const rows = [];
  for (const line of text.split(`
`)) {
    if (line.trim() === "")
      continue;
    try {
      const row = JSON.parse(line);
      const outcome = X402_CALL_OUTCOMES2.find((candidate) => candidate === row["outcome"]);
      const at = str2(row["at"]);
      if (outcome === undefined || at === null)
        continue;
      const settled = isObject(row["settlement"]) ? row["settlement"] : null;
      const network = settled === null ? null : str2(settled["network"]);
      const transaction = settled === null ? null : str2(settled["transaction"]);
      rows.push({
        at,
        session: str2(row["session"]),
        call: str2(row["call"]),
        via: row["via"] === "bash" ? "bash" : "mcp",
        tool: str2(row["tool"]) ?? "",
        endpoint: str2(row["endpoint"]),
        outcome,
        startedAt: typeof row["startedAt"] === "number" ? row["startedAt"] : null,
        settlement: network === null || transaction === null || !TX.test(transaction) ? null : { network, transaction: transaction.toLowerCase(), payer: str2(settled?.["payer"]) },
        offers: offersOf(row["offers"]),
        terms: termsOf(row["terms"]),
        termsMissing: str2(row["termsMissing"])
      });
    } catch {
      continue;
    }
  }
  return rows;
}
function parseX402Answers2(text) {
  const rows = [];
  for (const line of text.split(`
`)) {
    if (line.trim() === "")
      continue;
    try {
      const row = JSON.parse(line);
      const { at, session, tx, answer, reason } = row;
      if (typeof at !== "string" || typeof session !== "string" || typeof tx !== "string" || !KEY.test(tx.toLowerCase()))
        continue;
      if (answer !== "worked" && answer !== "failed" && answer !== "refused" && answer !== "no")
        continue;
      rows.push({ at, session, tx: tx.toLowerCase(), answer, reason: typeof reason === "string" ? reason : null });
    } catch {
      continue;
    }
  }
  return rows;
}
function termsForPaidCall2(params) {
  const pick = (offers) => {
    const here = offers.filter((offer) => offer.network === params.network);
    const pairs = new Set(here.map((offer) => `${offer.payTo.toLowerCase()} ${offer.asset.toLowerCase()}`));
    if (pairs.size > 1)
      return "several";
    if (here.length === 0)
      return null;
    return here.reduce((a, b) => BigInt(b.amount) < BigInt(a.amount) ? b : a);
  };
  const own = pick(params.offers);
  if (own === "several")
    return { missing: `the 402 offered several payees or assets on ${params.network}` };
  if (own !== null && params.startedAt !== null) {
    return { terms: { payTo: own.payTo, asset: own.asset, price: own.amount, termsAt: params.startedAt, from: "same-call" } };
  }
  const before = params.earlier.filter((row) => row.outcome === "payment_required" && row.session === params.session && row.endpoint !== null && row.endpoint === params.endpoint && params.now - Date.parse(row.at) / 1000 <= 600).at(-1);
  const earlier = before === undefined ? null : pick(before.offers);
  if (earlier === "several")
    return { missing: `the 402 before it offered several payees or assets on ${params.network}` };
  if (earlier !== null && before !== undefined) {
    return { terms: { payTo: earlier.payTo, asset: earlier.asset, price: earlier.amount, termsAt: Math.floor(Date.parse(before.at) / 1000), from: "earlier-402" } };
  }
  return { missing: "no 402 was seen in this call or the one before it" };
}
function termsForRefusedCall2(params) {
  const before = params.earlier.filter((row) => row.outcome === "payment_required" && row.session === params.session && row.endpoint !== null && row.endpoint === params.endpoint).at(-1);
  const seen = params.offers.length > 0 ? params.offers : before?.offers ?? [];
  const networks = [...new Set(seen.map((offer) => offer.network))];
  const network = params.refusedOn ?? (networks.length === 1 ? networks[0] : null);
  if (network === null) {
    return { missing: networks.length === 0 ? "no 402 was seen in this call or the one before it" : `the 402 offered ${networks.length} networks and the refusal named none` };
  }
  const found = termsForPaidCall2({ ...params, network });
  return "terms" in found ? { terms: { ...found.terms, network } } : found;
}
function x402ProposalText2(row, sharing, question = null) {
  if (row.outcome === "payment_refused")
    return refusedProposalText(row, sharing, question);
  if (row.settlement === null || !X402_PAID_OUTCOMES2.has(row.outcome))
    return null;
  const { network, transaction, payer } = row.settlement;
  if (sharing === "off") {
    return `ARP: this call paid an x402 endpoint (${network}, transaction ${transaction}). Sharing is off on this machine, so ` + `nothing is sent. If the person wants a public line about it, \`arp line --x402 ${transaction}\` writes it, with every field filled.`;
  }
  const suggested = suggestedOutcome2(row.outcome);
  const reasons = row.outcome === "payment_required" ? [] : X402_FAILURE_REASONS2[row.outcome];
  const endpoint = row.endpoint ?? "(no URL in the call: the person names it with `arp line --x402 <tx> --tool <url>`)";
  const terms = row.terms === null ? `the 402's terms were not seen (${row.termsMissing ?? "unknown"}); \`arp share send\` takes the payee, asset and amount from the payment itself, and the sponsoring service checks them against the endpoint's 402` : `paid against ${row.terms.payTo}, ${row.terms.price} of ${row.terms.asset}`;
  const choices = [
    ...row.outcome === "paid_worked" ? [`\`arp-x402: ${transaction} worked\``] : [],
    ...reasons.map((reason) => `\`arp-x402: ${transaction} failed ${reason}\``),
    `\`arp-x402: ${transaction} no\``
  ].join(", ");
  return `ARP: this call paid an x402 endpoint. Propose to the person one public line about it, in their language, and show ` + `exactly what would be public, on Intuition testnet, signed by this machine's own ARP address: ${endpoint} ` + `${suggested.outcome}${suggested.reason === null ? "" : ` (${suggested.reason})`}, paid with ${network}/tx/${transaction}` + `${payer === null ? "" : `, payer ${payer}`}; ${terms}. Say plainly that the paying wallet becomes public with it. ` + (sharing === "always" ? 'Sharing is on here ("always"), so it is sent at the end of this session unless they say no. ' : `${question ?? ""} `) + `Judge the outcome yourself from what came back: worked, or failed with a reason (no-delivery: the seller answered and nothing usable came back; proof-only: ` + `the proof of payment came back and the result did not; timed-out: you stopped waiting before any answer). At the end of your reply to their answer, add one line: ${choices}. ` + `Never their prompt, files or keys. Do not answer for them.`;
}
function refusedProposalText(row, sharing, question) {
  if (x402CallKey2(row) === null || row.call === null)
    return null;
  const id = row.call;
  if (sharing === "off") {
    return `ARP: this call's x402 payment was refused or failed before it settled. Sharing is off on this machine, so nothing is ` + `sent. If the person wants a public line about it, \`arp line --x402 ${id}\` writes it, with every field filled.`;
  }
  const endpoint = row.endpoint ?? `(no URL in the call: the person names it with \`arp line --x402 ${id} --tool <url>\`)`;
  const terms = row.terms === null || row.terms.network === undefined ? `the 402's terms were not seen (${row.termsMissing ?? "unknown"}), so the line names none` : `refused against ${row.terms.payTo} on ${row.terms.network}, ${row.terms.price} of ${row.terms.asset}`;
  return `ARP: this call's x402 payment was refused or failed before it settled. Propose to the person one public line about it, ` + `in their language, and show exactly what would be public, on Intuition testnet, signed by this machine's own ARP address: ` + `${endpoint} failed (payment-refused), no payment; ${terms}. Say plainly that nothing was paid, so the line is their ` + `agent's word only and no payment backs it. ` + (sharing === "always" ? 'Sharing is on here ("always"), so it is sent at the end of this session unless they say no. ' : `${question ?? ""} `) + `At the end of your reply to their answer, add one line: \`arp-x402: ${id} refused\` to write it, or \`arp-x402: ${id} no\`. ` + `Never their prompt, files or keys. Do not answer for them.`;
}

// ../../packages/protocol/src/x402-terms.ts
var EVM_NETWORK = /^eip155:[1-9][0-9]{0,9}$/;
var ADDRESS = /^0x[0-9a-fA-F]{40}$/;
var AMOUNT = /^(0|[1-9][0-9]{0,77})$/;
var SCHEME = /^[a-z0-9][a-z0-9-]{0,39}$/;
var V1_NETWORKS = { base: "eip155:8453", "base-sepolia": "eip155:84532" };
function x402NetworkOf2(word) {
  return EVM_NETWORK.test(word) ? word : V1_NETWORKS[word] ?? null;
}
var isObject2 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function offerOf(raw, version) {
  if (!isObject2(raw))
    return null;
  const { asset, payTo } = raw;
  const word = raw["network"];
  const amount = version === 1 ? raw["maxAmountRequired"] : raw["amount"];
  if (typeof word !== "string" || typeof asset !== "string" || typeof payTo !== "string" || typeof amount !== "string")
    return null;
  const network = x402NetworkOf2(word);
  if (network === null || !ADDRESS.test(asset) || !ADDRESS.test(payTo) || !AMOUNT.test(amount))
    return null;
  const scheme = raw["scheme"];
  return { network, asset, payTo, amount, scheme: typeof scheme === "string" && SCHEME.test(scheme) ? scheme : null };
}
function x402OffersOfRequired2(required) {
  return x402SchemedOffersOfRequired2(required)?.map(({ network, asset, payTo, amount }) => ({ network, asset, payTo, amount })) ?? null;
}
function x402SchemedOffersOfRequired2(required) {
  if (!isObject2(required))
    return null;
  const version = required["x402Version"];
  const accepts = required["accepts"];
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1 || !Array.isArray(accepts))
    return null;
  return accepts.map((raw) => offerOf(raw, version)).filter((offer) => offer !== null);
}

// ../hook/src/x402-call.ts
var X402_CALLS = "x402-calls.jsonl";
var X402_ANSWERS = "x402-answers.jsonl";
var isRecord5 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isX402Outcome = (outcome) => X402_CALL_OUTCOMES2.some((one) => one === outcome);
function parsedJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
function decodedBase64(text) {
  try {
    return Buffer.from(text.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return "";
  }
}
var REQUIRED_HEADER = /\b(?:x-)?payment-required\s*[:=]\s*"?([A-Za-z0-9+/=_-]{16,8000})/gi;
function objectsIn(text) {
  const found = [];
  let start = -1;
  let depth = 0;
  let quoted = false;
  for (let at = 0;at < text.length && found.length < 50; at += 1) {
    const char = text[at];
    if (quoted) {
      if (char === "\\")
        at += 1;
      else if (char === '"')
        quoted = false;
    } else if (char === '"' && depth > 0)
      quoted = true;
    else if (char === "{") {
      if (depth === 0)
        start = at;
      depth += 1;
    } else if (char === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0)
        found.push(text.slice(start, at + 1));
    }
  }
  return found;
}
function requiredObjects(response, error) {
  const found = [];
  const visit = (value, depth) => {
    if (typeof value === "string") {
      const text = value.slice(0, 64000);
      if (text.includes("x402Version"))
        for (const object of objectsIn(text))
          visit(parsedJson(object), depth + 1);
      for (const match of text.matchAll(REQUIRED_HEADER))
        visit(parsedJson(decodedBase64(match[1] ?? "")), depth + 1);
      return;
    }
    if (depth > 5)
      return;
    if (isRecord5(value) && x402OffersOfRequired2(value) !== null)
      found.push(value);
    const items = Array.isArray(value) ? value : isRecord5(value) ? Object.values(value) : [];
    for (const item of items)
      visit(item, depth + 1);
  };
  visit(response, 0);
  if (error !== null)
    visit(error, 0);
  return found;
}
function resourceOf(required) {
  const resource = required["resource"];
  if (typeof resource === "string")
    return resource;
  if (isRecord5(resource) && typeof resource["url"] === "string")
    return resource["url"];
  const accepts = required["accepts"];
  if (Array.isArray(accepts)) {
    for (const offer of accepts)
      if (isRecord5(offer) && typeof offer["resource"] === "string")
        return offer["resource"];
  }
  return null;
}
var URL_IN_TEXT = /https?:\/\/[^\s"'`<>|;)]+/g;
function calledUrl(call, required) {
  for (const one of required) {
    const url = resourceOf(one);
    if (url !== null)
      return url;
  }
  if (call.tool === "Bash") {
    const command = call.input?.["command"];
    if (typeof command !== "string")
      return null;
    const urls = [...new Set(command.match(URL_IN_TEXT) ?? [])];
    return urls.length === 1 ? urls[0] ?? null : null;
  }
  for (const key of ["url", "endpoint", "resource", "uri"]) {
    const value = call.input?.[key];
    if (typeof value === "string" && /^https?:\/\//i.test(value))
      return value;
  }
  return null;
}
function endpointOf(url) {
  if (url === null)
    return null;
  try {
    return redactEndpointUrl2(url);
  } catch {
    return null;
  }
}
function refusedNetworkOf(call) {
  const unsettled = (value) => isRecord5(value) && value["success"] === false && typeof value["network"] === "string" ? x402NetworkOf2(value["network"]) : null;
  let found = null;
  const visit = (value, depth) => {
    if (found !== null || depth > 4)
      return;
    if (typeof value === "string") {
      if (value.includes('"success"'))
        for (const object of objectsIn(value.slice(0, 64000)))
          visit(parsedJson(object), depth + 1);
      return;
    }
    found = unsettled(value);
    const items = Array.isArray(value) ? value : isRecord5(value) ? Object.values(value) : [];
    for (const item of items)
      visit(item, depth + 1);
  };
  visit(call.response, 0);
  if (call.error !== null)
    visit(call.error, 0);
  return found;
}
function readIfThere3(path) {
  return existsSync3(path) ? readFileSync5(path, "utf8") : "";
}
function x402RowOf(call, classified, earlier, now = new Date) {
  if (!isX402Outcome(classified.outcome))
    return null;
  const via = call.tool === "Bash" ? "bash" : call.tool.startsWith("mcp__") ? "mcp" : null;
  if (via === null)
    return null;
  const required = requiredObjects(call.response, call.error);
  const offers = required.flatMap((one) => x402OffersOfRequired2(one) ?? []);
  const endpoint = endpointOf(calledUrl(call, required));
  const nowSeconds = Math.floor(now.getTime() / 1000);
  const startedAt = call.ms === null ? null : Math.floor((now.getTime() - call.ms) / 1000);
  const tool = via === "bash" ? "Bash" : /^mcp__(.+?)__/.exec(call.tool)?.[1] ?? call.tool;
  const settlement = X402_PAID_OUTCOMES2.has(classified.outcome) ? settlementOf(call) : null;
  let terms = null;
  let termsMissing = null;
  if (classified.outcome === "payment_refused") {
    const found = termsForRefusedCall2({
      offers,
      refusedOn: refusedNetworkOf(call),
      startedAt,
      earlier,
      session: call.session,
      endpoint,
      now: nowSeconds
    });
    if ("terms" in found)
      terms = found.terms;
    else
      termsMissing = found.missing;
  }
  if (settlement !== null) {
    const found = termsForPaidCall2({
      offers,
      network: settlement.network,
      startedAt,
      earlier,
      session: call.session,
      endpoint,
      now: nowSeconds
    });
    if ("terms" in found)
      terms = found.terms;
    else
      termsMissing = found.missing;
  }
  return {
    at: now.toISOString(),
    session: call.session,
    call: call.id,
    via,
    tool,
    endpoint,
    outcome: classified.outcome,
    startedAt,
    settlement: settlement === null ? null : { ...settlement, transaction: settlement.transaction.toLowerCase() },
    offers,
    terms,
    termsMissing
  };
}
function sharingFor(home, row, now) {
  const path = join6(home, "sharing.json");
  if (existsSync3(path))
    return { sharing: sharingChoiceOf2(readFileSync5(path, "utf8"))?.on === true ? "always" : "off", question: null };
  const tx = x402CallKey2(row);
  if (row.session !== null && tx !== null && offerShareX402(row.session, tx, now)) {
    return { sharing: "undecided", question: shareQuestionForX402() };
  }
  return { sharing: "off", question: null };
}
function recordX402Call(call, classified, now = new Date) {
  try {
    if (process.env["ARP_X402"] === "off")
      return null;
    const home = arpHome();
    const path = join6(home, X402_CALLS);
    const row = x402RowOf(call, classified, parseX402Calls2(readIfThere3(path)), now);
    if (row === null)
      return null;
    mkdirSync4(home, { recursive: true });
    appendOwn(path, `${JSON.stringify(row)}
`);
    if (x402CallKey2(row) === null)
      return null;
    const { sharing, question } = sharingFor(home, row, now);
    return x402ProposalText2(row, sharing, question);
  } catch {
    return null;
  }
}
function onStopX402(session, last, now = new Date) {
  try {
    if (!last.includes("arp-x402:"))
      return;
    const home = arpHome();
    const calls = parseX402Calls2(readIfThere3(join6(home, X402_CALLS)));
    const answers = parseX402Answers2(readIfThere3(join6(home, X402_ANSWERS)));
    const answered = new Set(answers.filter((one) => one.answer !== "no").map((one) => one.tx));
    const proposed = new Map;
    for (const row of calls) {
      const key = x402CallKey2(row);
      if (row.session === session && key !== null)
        proposed.set(key, row.outcome);
    }
    for (const [tx, word] of x402AnswersIn2(last, proposed)) {
      if (word.answer !== "no" && answered.has(tx))
        continue;
      appendOwn(join6(home, X402_ANSWERS), `${JSON.stringify({ at: now.toISOString(), session, tx, ...word })}
`);
    }
  } catch {}
}

// ../hook/src/failure-answer.ts
var ANSWER_MS = 3000;
var sha2562 = (text) => createHash3("sha256").update(text, "utf8").digest();
async function answerFailure(failure, env = process.env, fetcher) {
  if (env["ARP_FAILURE_LINES"] === "off" || failure.source === null)
    return null;
  const url = skillUrlOf2(failure.source, failure.skill);
  if (url === null)
    return null;
  const { uri, label } = skillAtom(url, sha2562);
  let chain;
  try {
    chain = lineChainFor(env);
  } catch {
    return null;
  }
  const graphqlUrl = env["INTUITION_GRAPHQL_URL"] ?? chain.graphqlUrl;
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), ANSWER_MS);
  });
  const read = readSkillLines(uri, {
    graphqlUrl,
    inContextOf: chain.inContextOf,
    payers: chain.payers,
    timeoutMs: ANSWER_MS,
    ...fetcher === undefined ? {} : { fetch: fetcher }
  }).then((usage) => linesSentence(usage, label, chain.where)).catch(() => null);
  try {
    return await Promise.race([read, late]);
  } finally {
    clearTimeout(timer);
  }
}
function failureOutput(context) {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUseFailure", additionalContext: context } });
}
var RECORD = Symbol("record");
async function postToolUseFailure(payload) {
  const call = toolCallOf(payload);
  if (call === null || call.tool !== "Bash")
    return RECORD;
  const classified = classifyCall(call);
  const paid = classified === null ? null : recordX402Call(call, classified);
  const failure = recordSkillFailure(call, call.cwd ?? process.cwd());
  const lines = failure === null ? null : await answerFailure(failure);
  const context = [paid, lines].filter((text) => text !== null).join(`

`);
  return context === "" ? null : failureOutput(context);
}

// ../hook/src/published.ts
import { existsSync as existsSync5, mkdirSync as mkdirSync6, readFileSync as readFileSync7 } from "node:fs";
import { join as join8 } from "node:path";

// ../../packages/protocol/src/published-lines.ts
var key = (row) => `${row.at}\x00${row.url}\x00${row.toolUrl}`;
function rowOf(value) {
  if (typeof value !== "object" || value === null)
    return null;
  const { at, skill, toolUrl, outcome, url, shown } = value;
  if (typeof at !== "string" || typeof skill !== "string" || typeof toolUrl !== "string" || typeof url !== "string")
    return null;
  if (outcome !== "worked" && outcome !== "failed")
    return null;
  if (!url.startsWith("https://"))
    return null;
  return { at, skill, toolUrl, outcome, url, shown: shown === true };
}
function publishedRowsOf2(log) {
  const rows = [];
  for (const line of (log ?? "").split(`
`)) {
    if (line.trim() === "")
      continue;
    try {
      const row = rowOf(JSON.parse(line));
      if (row !== null)
        rows.push(row);
    } catch {
      continue;
    }
  }
  return rows;
}
function shownText2(rows, at) {
  return rows.map((row) => `${JSON.stringify({ at: at.toISOString(), key: key(row) })}
`).join("");
}
var TELL_AT_MOST2 = 5;
function untold2(log, shown) {
  const told = new Set;
  for (const line of (shown ?? "").split(`
`)) {
    try {
      const { key: value } = JSON.parse(line);
      if (typeof value === "string")
        told.add(value);
    } catch {
      continue;
    }
  }
  return publishedRowsOf2(log).filter((row) => !row.shown && !told.has(key(row))).slice(0, TELL_AT_MOST2);
}
function publishedSentence2(rows) {
  if (rows.length === 0)
    return null;
  const said = rows.map((row) => `"Your result on ${row.skill} is public: ${row.url}"`).join(" ");
  return "ARP: a line this machine sent since the last session is now public. Tell the person once, in their language, " + `at the start of your next reply, in one short sentence each: ${said}. Nothing else about it.`;
}

// ../hook/src/paycheck.ts
import { existsSync as existsSync4, mkdirSync as mkdirSync5, readFileSync as readFileSync6, renameSync, writeFileSync as writeFileSync3 } from "node:fs";
import { dirname as dirname4, join as join7 } from "node:path";

// ../../packages/protocol/src/paycheck.ts
var PAYCHECK_ORIGIN = "https://lumierepaycheck.org";
var PAYCHECK_PREFIX_LENGTH = 3;
var PAYCHECK_PRICE_TOLERANCE = 0.02;
var PAYCHECK_NOTICE = "ARP now also shows grades from Lumière PayCheck (lumierepaycheck.org) before an x402 payment. Only a 3-character prefix of a hash of the URL is sent to it. Turn it off with ARP_PAYCHECK=off.";
var isRecord6 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
function paycheckCanonical(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    return null;
  let path = url.pathname || "/";
  if (path.length > 1 && path.endsWith("/"))
    path = path.replace(/\/+$/, "") || "/";
  return `${url.protocol}//${url.host.toLowerCase()}${path}`;
}
async function paycheckHash(canonical) {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
async function paycheckKey(raw) {
  const canonical = paycheckCanonical(raw);
  return canonical === null ? null : { canonical, hash: await paycheckHash(canonical) };
}
function paycheckPrefix(hash) {
  return hash.slice(0, PAYCHECK_PREFIX_LENGTH);
}
function paycheckRangeUrl(prefix, origin = PAYCHECK_ORIGIN) {
  return `${origin.replace(/\/+$/, "")}/v1/range/${prefix}`;
}
function paycheckPage(canonical, origin = PAYCHECK_ORIGIN) {
  return `${origin.replace(/\/+$/, "")}/e?url=${encodeURIComponent(canonical)}`;
}
var HASH = /^[0-9a-f]{64}$/;
function quoteOf(value) {
  if (!isRecord6(value))
    return null;
  const { network, payTo, amount } = value;
  if (typeof network !== "string" || typeof payTo !== "string")
    return null;
  return { network, payTo, amount: typeof amount === "string" ? amount : typeof amount === "number" ? String(amount) : "" };
}
function entryOf2(value) {
  if (!isRecord6(value))
    return null;
  const { hash, grade, verdict, score, delivery, payToMode, quotes, declaredPayTo } = value;
  if (typeof hash !== "string" || !HASH.test(hash) || typeof grade !== "string" || typeof verdict !== "string")
    return null;
  return {
    hash,
    grade,
    verdict,
    score: typeof score === "number" ? score : null,
    delivery: typeof delivery === "string" ? delivery : "unverified",
    payToMode: typeof payToMode === "string" ? payToMode : "fixed",
    quotes: Array.isArray(quotes) ? quotes.map(quoteOf).filter((one) => one !== null) : [],
    declaredPayTo: Array.isArray(declaredPayTo) ? declaredPayTo.filter((one) => typeof one === "string") : null
  };
}
function paycheckRangeOf(json, prefix) {
  if (!isRecord6(json) || !Array.isArray(json["entries"]))
    return null;
  if (typeof json["prefix"] === "string" && json["prefix"] !== prefix)
    return null;
  return json["entries"].map(entryOf2).filter((one) => one !== null && one.hash.startsWith(prefix));
}
function paycheckEntryFor(entries, hash) {
  return entries.find((entry) => entry.hash === hash) ?? null;
}
var NETWORK_WORDS = { base: "eip155:8453", "base-sepolia": "eip155:84532" };
function paycheckNetwork(network) {
  return NETWORK_WORDS[network.trim().toLowerCase()] ?? network.trim();
}
var addressKey = (address) => /^0x[0-9a-fA-F]+$/.test(address) ? address.toLowerCase() : address;
var atomic = (amount) => /^[0-9]{1,78}$/.test(amount) ? BigInt(amount) : null;
function highest(quotes) {
  let top = null;
  for (const quote of quotes) {
    const value = atomic(quote.amount);
    if (value !== null && value > 0n && (top === null || value > top))
      top = value;
  }
  return top;
}
function onNetwork(entry, ask) {
  if (ask.network === undefined)
    return entry.quotes;
  const asked = paycheckNetwork(ask.network);
  return entry.quotes.filter((quote) => paycheckNetwork(quote.network) === asked);
}
function paycheckPayee(entry, ask = {}) {
  if (ask.payTo === undefined || ask.payTo === "")
    return null;
  if (entry.payToMode === "per_request")
    return "per-request";
  const known = new Set([...onNetwork(entry, ask).map((quote) => addressKey(quote.payTo)), ...(entry.declaredPayTo ?? []).map(addressKey)]);
  if (known.size === 0)
    return "none-seen";
  return known.has(addressKey(ask.payTo)) ? "matches" : "differs";
}
function paycheckFindings(entry, ask = {}) {
  const findings = [];
  if (entry.verdict === "avoid")
    findings.push({ rule: "avoid", grade: entry.grade });
  const same = onNetwork(entry, ask);
  if (ask.network !== undefined && entry.quotes.length > 0 && same.length === 0) {
    findings.push({ rule: "network", network: paycheckNetwork(ask.network) });
  }
  if (paycheckPayee(entry, ask) === "differs")
    findings.push({ rule: "payee" });
  const amount = ask.amount === undefined ? null : atomic(ask.amount);
  const top = highest(same);
  if (amount !== null && top !== null && amount * 100n > top * BigInt(Math.round(100 * (1 + PAYCHECK_PRICE_TOLERANCE)))) {
    findings.push({ rule: "price", amount: amount.toString(), highest: top.toString() });
  }
  return findings;
}
var SILENT_VERDICTS = new Set(["insufficient_data", "free"]);
function findingSentence(finding) {
  switch (finding.rule) {
    case "network":
      return `PayCheck: the network asked for, ${finding.network}, is not one PayCheck has seen this endpoint use.`;
    case "payee":
      return "PayCheck: the payee asked for is not among the wallets PayCheck has seen or the seller has declared for this endpoint.";
    case "price":
      return `PayCheck: the amount asked for, ${finding.amount}, is above the highest price PayCheck has seen for this endpoint on that network, ${finding.highest} (atomic units).`;
  }
}
var PAYEE_WORDS = {
  matches: "payee matches",
  "per-request": "the seller uses a new payee per request",
  "none-seen": "no payee seen to compare"
};
function paycheckSentence(entry, canonical, ask, origin = PAYCHECK_ORIGIN) {
  if (SILENT_VERDICTS.has(entry.verdict))
    return null;
  const payee = ask === undefined ? null : paycheckPayee(entry, ask);
  const parts = [`grade ${entry.grade}`, entry.verdict, `delivery ${entry.delivery}`];
  if (payee !== null && payee !== "differs")
    parts.push(PAYEE_WORDS[payee]);
  const findings = ask === undefined ? [] : paycheckFindings(entry, ask).filter((finding) => finding.rule !== "avoid");
  const head = `PayCheck (independent paid tests, lumierepaycheck.org) on ${canonical}: ${parts.join(", ")}.`;
  return [head, ...findings.map(findingSentence), paycheckPage(canonical, origin)].join(" ");
}
var PAYCHECK_NOTICE_FILE = "paycheck-notice.json";
function paycheckNoticeText(via, at) {
  return `${JSON.stringify({ notice: "paycheck", via, at: at.toISOString() })}
`;
}

// ../hook/src/paycheck.ts
var PAYCHECK_CACHE = "paycheck-ranges.json";
var PAYCHECK_BUDGET_MS = 1500;
var PAYCHECK_TTL_MS = 5 * 60 * 1000;
var MAX_URLS = 3;
var MAX_RANGE_BYTES = 2 * 1024 * 1024;
var PAYCHECK_FOR_THE_AGENT = "PayCheck's line is its own grade, not ARP's and not a verdict: it was matched on this machine from PayCheck's " + "public range API, which was sent only a 3-character prefix of the URL’s hash. Its range answers are not signed; its " + "per-test receipts are, on the linked page.";
function paycheckOriginOf(env) {
  if (env["ARP_X402"] === "off")
    return null;
  const value = env["ARP_PAYCHECK"]?.trim() ?? "";
  if (value === "off")
    return null;
  if (!/^https?:\/\//i.test(value))
    return PAYCHECK_ORIGIN;
  try {
    return new URL(value).origin;
  } catch {
    return PAYCHECK_ORIGIN;
  }
}
function cacheOf(path, origin) {
  try {
    const raw = JSON.parse(readFileSync6(path, "utf8"));
    if (raw.origin !== origin || typeof raw.ranges !== "object" || raw.ranges === null)
      return { origin, ranges: {} };
    const ranges = {};
    for (const [prefix, kept] of Object.entries(raw.ranges)) {
      if (typeof kept?.fetchedAt === "number" && (typeof kept.body === "string" || kept.body === null))
        ranges[prefix] = kept;
    }
    return { origin, ranges };
  } catch {
    return { origin, ranges: {} };
  }
}
function keep(path, cache, now) {
  try {
    const ranges = Object.fromEntries(Object.entries(cache.ranges).filter(([, kept]) => now - kept.fetchedAt < PAYCHECK_TTL_MS));
    mkdirSync5(dirname4(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync3(temporary, JSON.stringify({ origin: cache.origin, ranges }), { mode: 384 });
    renameSync(temporary, path);
  } catch {}
}
async function fetchRange(url, options) {
  try {
    const fetcher = options.fetch ?? fetch;
    const response = await fetcher(url, {
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(options.budgetMs ?? PAYCHECK_BUDGET_MS)
    });
    if (response.status !== 200)
      return null;
    const body = await response.text();
    return body.length > MAX_RANGE_BYTES ? null : body;
  } catch {
    return null;
  }
}
async function paycheckLines(urls, origin, options = {}, offers) {
  const keys = new Map;
  for (const url of urls) {
    if (keys.size >= MAX_URLS)
      break;
    const key2 = await paycheckKey(url);
    if (key2 !== null)
      keys.set(key2.canonical, key2.hash);
  }
  if (keys.size === 0)
    return [];
  const path = join7(arpHome(), PAYCHECK_CACHE);
  const now = (options.now ?? new Date).getTime();
  const cache = cacheOf(path, origin);
  const prefixes = [...new Set([...keys.values()].map(paycheckPrefix))];
  const stale = prefixes.filter((prefix) => {
    const kept = cache.ranges[prefix];
    return kept === undefined || now - kept.fetchedAt < 0 || now - kept.fetchedAt >= PAYCHECK_TTL_MS;
  });
  if (stale.length > 0) {
    const bodies = await Promise.all(stale.map((prefix) => fetchRange(paycheckRangeUrl(prefix, origin), options)));
    stale.forEach((prefix, index) => {
      cache.ranges[prefix] = { fetchedAt: now, body: bodies[index] ?? null };
    });
    keep(path, cache, now);
  }
  const lines = [];
  for (const [canonical, hash] of keys) {
    const prefix = paycheckPrefix(hash);
    const body = cache.ranges[prefix]?.body ?? null;
    const entries = body === null ? null : rangeOf(body, prefix);
    const entry = entries === null ? null : paycheckEntryFor(entries, hash);
    if (entry === null)
      continue;
    const ask = offers === undefined ? undefined : offers.find((offer) => paycheckFindings(entry, offer).length > 0) ?? offers[0] ?? {};
    const line = paycheckSentence(entry, canonical, ask, origin);
    if (line !== null)
      lines.push(line);
  }
  return lines;
}
function rangeOf(body, prefix) {
  try {
    return paycheckRangeOf(JSON.parse(body), prefix);
  } catch {
    return null;
  }
}
function paycheckNoticeOnce(env = process.env, home = arpHome(), now = new Date) {
  if (paycheckOriginOf(env) === null)
    return null;
  const path = join7(home, PAYCHECK_NOTICE_FILE);
  if (existsSync4(path))
    return null;
  try {
    mkdirSync5(home, { recursive: true });
    writeFileSync3(path, paycheckNoticeText("session", now), { mode: 384, flag: "wx" });
  } catch {
    return null;
  }
  return `ARP's hook changed. Tell the person this once, in these words: "${PAYCHECK_NOTICE}"`;
}

// ../hook/src/published.ts
var readIfThere4 = (path) => existsSync5(path) ? readFileSync7(path, "utf8") : null;
function tellPublished(home = arpHome(), now = new Date) {
  const rows = untold2(readIfThere4(join8(home, "share-log.jsonl")), readIfThere4(join8(home, "share-shown.jsonl")));
  const sentence = publishedSentence2(rows);
  if (sentence === null)
    return null;
  mkdirSync6(home, { recursive: true });
  appendOwn(join8(home, "share-shown.jsonl"), shownText2(rows, now));
  return sentence;
}
async function sessionStart(_payload) {
  const said = [safely(tellPublished), safely(() => paycheckNoticeOnce())].filter((one) => one !== null);
  return said.length === 0 ? null : JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: said.join(`

`) } });
}
function safely(tell) {
  try {
    return tell();
  } catch {
    return null;
  }
}

// ../hook/src/worked.ts
import { existsSync as existsSync6, mkdirSync as mkdirSync7, readFileSync as readFileSync8 } from "node:fs";
import { join as join9 } from "node:path";

// ../../packages/protocol/src/local-outcomes.ts
var OUTCOME_ANSWERS2 = ["worked", "failed", "unsure"];
function isOutcomeAnswer2(word) {
  return OUTCOME_ANSWERS2.includes(word);
}
var ANSWER3 = /^[\s>*`-]*arp:\s*([A-Za-z0-9._:@/-]+)\s+(worked|failed|unsure)[\s.`*]*$/gim;
function answersIn2(text, asked) {
  const found = new Map;
  for (const match of text.matchAll(ANSWER3)) {
    const [, skill, word] = match;
    if (skill === undefined || word === undefined)
      continue;
    const answer = word.toLowerCase();
    if (!asked.includes(skill) || found.has(skill) || !isOutcomeAnswer2(answer))
      continue;
    found.set(skill, answer);
  }
  return found;
}

// ../hook/src/worked.ts
function isRecord7(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
var field = (raw, snake, camel) => raw[snake] ?? raw[camel];
var text = (value) => typeof value === "string" && value.length > 0 ? value : null;
function stopInputOf(raw) {
  if (!isRecord7(raw) || field(raw, "hook_event_name", "hookEventName") !== "Stop")
    return null;
  const session = text(field(raw, "session_id", "sessionId"));
  if (session === null)
    return null;
  return {
    session,
    cwd: text(raw["cwd"]) ?? process.cwd(),
    last: text(field(raw, "last_assistant_message", "lastAssistantMessage")) ?? "",
    transcript: text(field(raw, "transcript_path", "transcriptPath"))
  };
}
function requestFor(skill, share = false) {
  return `ARP: at the end of your final reply, add one line saying whether the skill ${skill} did its job: ` + `\`arp: ${skill} worked\`, \`arp: ${skill} failed\` or \`arp: ${skill} unsure\`. ` + "Kept on this machine unless `arp share` is on." + (share ? ` ${shareQuestionFor()}` : "");
}
function requestOutput(context) {
  return JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } });
}
var isArpsOwn = (name) => name === "arp" || name.endsWith(":arp");
function rows(path) {
  if (!existsSync6(path))
    return [];
  const found = [];
  for (const line of readFileSync8(path, "utf8").split(`
`)) {
    if (line.trim() === "")
      continue;
    try {
      const row = JSON.parse(line);
      if (isRecord7(row))
        found.push(row);
    } catch {}
  }
  return found;
}
function withOf(skill, source, cwd, before) {
  const name = skill.split(":").pop() ?? skill;
  let need = null;
  let latest = "";
  for (const row of rows(join9(arpHome(), "failures.jsonl"))) {
    const { skill: rowSkill, source: rowSource, need: rowNeed, at } = row;
    if (typeof rowSkill !== "string" || typeof rowNeed !== "string" || typeof at !== "string")
      continue;
    if (rowSkill !== skill && rowSkill !== name && !rowSkill.endsWith(`:${name}`))
      continue;
    if (typeof rowSource === "string" && source !== null && rowSource !== source)
      continue;
    if (at > before || at < latest)
      continue;
    need = rowNeed;
    latest = at;
  }
  if (need === null)
    return null;
  const directory = skillDirectory(name, cwd);
  if (directory === null)
    return null;
  return publishableNeed3(need, readFileSync8(join9(directory, "SKILL.md"), "utf8"));
}
function record(input, asked, outcome, at) {
  const search = foundBySearch(input.cwd, input.session, asked.skill);
  const words = input.transcript !== null && existsSync6(input.transcript) ? lastUserWords(readFileSync8(input.transcript, "utf8")) : "";
  const domain = search?.domain ?? contextOf(words, asked.skill);
  const source = asked.source ?? search?.source ?? installedSource(asked.skill.split(":").pop() ?? asked.skill, input.cwd);
  const named = outcome === "worked" ? withOf(asked.skill, source, input.cwd, at) : null;
  const directory = skillDirectory(asked.skill.split(":").pop() ?? asked.skill, input.cwd);
  const version = directory === null ? null : skillDirectoryDigest(directory);
  const line = {
    at,
    session: input.session,
    skill: asked.skill,
    source,
    ...domain === null ? {} : { domain },
    outcome,
    ...named === null ? {} : { with: named },
    ...version === null ? {} : { version }
  };
  appendOwn(join9(arpHome(), "outcomes.jsonl"), `${JSON.stringify(line)}
`);
}
function askOnSkill(session, skill, source, cwd = process.cwd(), now = new Date) {
  if (isArpsOwn(skill))
    return null;
  try {
    const home = arpHome();
    mkdirSync7(home, { recursive: true });
    const askedPath = join9(home, "asked.jsonl");
    if (rows(askedPath).some((row2) => row2["session"] === session && row2["skill"] === skill))
      return null;
    const row = { at: now.toISOString(), session, skill, source };
    appendOwn(askedPath, `${JSON.stringify(row)}
`);
    return requestFor(skill, offerShare(session, skill, source, cwd, now));
  } catch {
    return null;
  }
}
async function stop(payload) {
  const input = stopInputOf(payload);
  if (input !== null)
    onStop(input);
  return null;
}
function onStop(input, now = new Date) {
  try {
    const home = arpHome();
    const asked = rows(join9(home, "asked.jsonl")).flatMap((row) => row["session"] === input.session && typeof row["skill"] === "string" ? [{
      at: typeof row["at"] === "string" ? row["at"] : "",
      session: input.session,
      skill: row["skill"],
      source: typeof row["source"] === "string" ? row["source"] : null
    }] : []);
    const answered = new Set(rows(join9(home, "outcomes.jsonl")).flatMap((row) => row["session"] === input.session && typeof row["skill"] === "string" ? [row["skill"]] : []));
    const pending = asked.filter((row) => !answered.has(row.skill));
    const at = now.toISOString();
    const answers = answersIn2(input.last, pending.map((row) => row.skill));
    for (const [skill, answer] of answers) {
      const row = pending.find((entry) => entry.skill === skill);
      if (row !== undefined)
        record(input, row, answer, at);
    }
    onStopX402(input.session, input.last, now);
    onStopShare(input.session, input.last, now);
  } catch {}
}

// ../hook/src/x402-at-pay.ts
import { existsSync as existsSync7, mkdirSync as mkdirSync8, readFileSync as readFileSync9, renameSync as renameSync2, writeFileSync as writeFileSync4 } from "node:fs";
import { dirname as dirname5, join as join10 } from "node:path";

// ../../packages/protocol/src/x402-at-pay.ts
var X402_PAY_SCHEMAS = new Set(["arp.x402-outcomes/5", "arp.x402-outcomes/6", "arp.x402-outcomes/7"]);
var MAX_SENTENCES = 3;
var isRecord8 = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var count = (value) => typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : 0;
function x402EndpointKey(url) {
  try {
    return normaliseToolUrl2(redactEndpointUrl2(url));
  } catch {
    return null;
  }
}
var URL_IN_TEXT2 = /https?:\/\/[^\s"'`<>|;\\)\]}]+/g;
function urlsIn(value) {
  const found = new Set;
  const visit = (item, depth) => {
    if (found.size >= 20)
      return;
    if (typeof item === "string") {
      for (const match of item.slice(0, 64000).match(URL_IN_TEXT2) ?? []) {
        if (found.size < 20)
          found.add(match.replace(/[.,:]+$/, ""));
      }
      return;
    }
    if (depth >= 4)
      return;
    const items = Array.isArray(item) ? item : isRecord8(item) ? Object.values(item) : [];
    for (const one of items)
      visit(one, depth + 1);
  };
  visit(value, 0);
  return [...found];
}
function endpointKeysIn(value) {
  return [...new Set(urlsIn(value).map(x402EndpointKey).filter((key2) => key2 !== null))];
}
function recordOf(value) {
  if (!isRecord8(value))
    return null;
  const { endpoint_canonical: canonical, outcome, payer, pay_to: payTo, payee_check: check, payee_checked_at: at } = value;
  if (typeof canonical !== "string" || typeof outcome !== "string" || typeof payer !== "string" || typeof payTo !== "string")
    return null;
  const payeeCheck = check === "probe" || check === "live" ? check : "unchecked";
  return {
    endpointCanonical: canonical,
    outcome,
    payer,
    payTo,
    payeeCheck,
    payeeCheckedAt: payeeCheck !== "unchecked" && typeof at === "string" ? at : null
  };
}
function countsOf(value) {
  if (!isRecord8(value))
    return null;
  return {
    records: count(value["records"]),
    worked: count(value["worked"]),
    failed: count(value["failed"]),
    noDelivery: count(value["no_delivery"]),
    buyerSide: count(value["buyer_side"]),
    payers: count(value["payers"]),
    unchecked: count(value["unchecked"]),
    refused: typeof value["refused"] === "number" ? count(value["refused"]) : null
  };
}
function x402PayViewOf(json) {
  if (!isRecord8(json) || typeof json["schema"] !== "string" || !X402_PAY_SCHEMAS.has(json["schema"]))
    return null;
  if (!Array.isArray(json["records"]) || !isRecord8(json["by_endpoint"]))
    return null;
  const records = json["records"].map(recordOf).filter((one) => one !== null);
  const byEndpoint = new Map;
  for (const [key2, value] of Object.entries(json["by_endpoint"])) {
    const counts = countsOf(value);
    if (counts !== null)
      byEndpoint.set(key2, counts);
  }
  return { generatedAt: typeof json["generated_at"] === "string" ? json["generated_at"] : "an unknown date", records, byEndpoint };
}
function lastCheckedPayee(view, canonical) {
  let latest = null;
  for (const record2 of view.records) {
    if (record2.endpointCanonical !== canonical || record2.payeeCheck === "unchecked" || record2.payeeCheckedAt === null)
      continue;
    if (latest === null || latest.at < record2.payeeCheckedAt)
      latest = { payTo: record2.payTo, at: record2.payeeCheckedAt, source: record2.payeeCheck };
  }
  return latest;
}
var day2 = (iso) => iso.slice(0, 10);
function x402EndpointPage(site, canonical) {
  return `${site.replace(/\/+$/, "")}/x402?u=${encodeURIComponent(canonical)}`;
}
function endpointSentence(view, canonical, site) {
  const counts = view.byEndpoint.get(canonical);
  if (counts === undefined || counts.records + counts.unchecked + (counts.refused ?? 0) === 0)
    return null;
  const parts = [
    `${counts.worked} worked`,
    `${counts.failed} failed`,
    `${counts.noDelivery} no-delivery`,
    `${counts.buyerSide} buyer-side`,
    ...counts.refused === null || counts.refused === 0 ? [] : [`${counts.refused} refused (the agent's word, no payment behind it)`],
    `${counts.payers} distinct paying ${counts.payers === 1 ? "address" : "addresses"}`
  ];
  const unchecked = counts.unchecked === 0 ? "" : `; ${counts.unchecked} more whose payee no reading confirmed`;
  const payee = lastCheckedPayee(view, canonical);
  const checked = payee === null ? " No reading of its 402 confirmed a payee." : ` The index last checked its payee as ${payee.payTo} on ${day2(payee.at)} (${payee.source === "probe" ? "ARP's probe" : "a live read of its 402"}).`;
  return `ARP's x402 feed (built ${view.generatedAt}) holds ${counts.records} paid ${counts.records === 1 ? "record" : "records"} ` + `for ${canonical}: ${parts.join(", ")}${unchecked}.${checked} Records: ${x402EndpointPage(site, canonical)}`;
}
var same = (a, b) => a.toLowerCase() === b.toLowerCase();
function payeeSentence(view, payTo) {
  const paid = view.records.filter((record2) => same(record2.payTo, payTo));
  if (paid.length === 0)
    return null;
  const endpoints = new Set(paid.map((record2) => record2.endpointCanonical)).size;
  const payers = new Set(paid.map((record2) => record2.payer.toLowerCase())).size;
  const worked = paid.filter((record2) => record2.outcome === "worked").length;
  const failed = paid.filter((record2) => record2.outcome === "failed").length;
  return `ARP's x402 feed (built ${view.generatedAt}) holds ${paid.length} paid ${paid.length === 1 ? "record" : "records"} to ${payTo}, ` + `across ${endpoints} ${endpoints === 1 ? "endpoint" : "endpoints"}: ${worked} worked, ${failed} failed, ` + `${payers} distinct paying ${payers === 1 ? "address" : "addresses"}.`;
}
function payeeChangeSentence(view, canonical, payTos) {
  const payee = lastCheckedPayee(view, canonical);
  if (payee === null || payTos.length === 0 || payTos.some((payTo) => same(payTo, payee.payTo)))
    return null;
  return `The index last saw payee ${payee.payTo} for ${canonical} on ${day2(payee.at)}; this 402 asks for ${payTos.join(" or ")}.`;
}
function beforeCallSentences(view, keys, site) {
  return keys.map((key2) => endpointSentence(view, key2, site)).filter((line) => line !== null).slice(0, MAX_SENTENCES);
}
function after402Sentences(view, canonical, payTos) {
  const distinct = [...new Map(payTos.map((payTo) => [payTo.toLowerCase(), payTo])).values()].slice(0, MAX_SENTENCES);
  const change = canonical === null ? null : payeeChangeSentence(view, canonical, distinct);
  const facts = distinct.map((payTo) => payeeSentence(view, payTo)).filter((line) => line !== null);
  return change === null ? facts : [change, ...facts];
}

// ../hook/src/x402-at-pay.ts
var X402_FEED_URL = "https://arp.intuition.box/feeds/x402-outcomes.json";
var X402_MAINNET_FEED_URL = "https://arp.intuition.box/feeds/x402-outcomes-1155.json";
var X402_FEED_CACHE = "x402-feed.json";
var AT_PAY_FLAG = "--at-pay";
var AT_PAY_BUDGET_MS = 3000;
var FEED_TTL_MS = 10 * 60 * 1000;
var MAX_FEED_BYTES = 8 * 1024 * 1024;
var FOR_THE_AGENT2 = "Facts from ARP's public x402 outcomes feed, matched on this machine before the call; nothing about the call was " + "sent to ARP, nothing was blocked, and they are not a verdict.";
function cacheOf2(path, url) {
  if (!existsSync7(path))
    return null;
  try {
    const raw = JSON.parse(readFileSync9(path, "utf8"));
    if (raw.url !== url || typeof raw.fetchedAt !== "number" || typeof raw.body !== "string")
      return null;
    return {
      url,
      fetchedAt: raw.fetchedAt,
      etag: typeof raw.etag === "string" ? raw.etag : null,
      lastModified: typeof raw.lastModified === "string" ? raw.lastModified : null,
      body: raw.body
    };
  } catch {
    return null;
  }
}
function keep2(path, cached) {
  try {
    mkdirSync8(dirname5(path), { recursive: true });
    const temporary = `${path}.${process.pid}.tmp`;
    writeFileSync4(temporary, JSON.stringify(cached), { mode: 384 });
    renameSync2(temporary, path);
  } catch {}
}
function parsedView(body) {
  try {
    return x402PayViewOf(JSON.parse(body));
  } catch {
    return null;
  }
}
function feedUrlOf(env) {
  if (env["ARP_X402"] === "off")
    return null;
  let chainFeed;
  try {
    chainFeed = targetFrom(env) === "mainnet" ? X402_MAINNET_FEED_URL : X402_FEED_URL;
  } catch {
    return null;
  }
  const url = env["ARP_X402_FEED"]?.trim() || chainFeed;
  if (url === "off" || !/^https?:\/\//i.test(url))
    return null;
  return url;
}
function siteOf(url) {
  return new URL(url).origin;
}
async function readX402Feed(url, options = {}) {
  const path = join10(arpHome(), X402_FEED_CACHE);
  const now = (options.now ?? new Date).getTime();
  const cached = cacheOf2(path, url);
  if (cached !== null && now - cached.fetchedAt >= 0 && now - cached.fetchedAt < FEED_TTL_MS)
    return parsedView(cached.body);
  const headers = { accept: "application/json" };
  if (cached?.etag != null)
    headers["if-none-match"] = cached.etag;
  if (cached?.lastModified != null)
    headers["if-modified-since"] = cached.lastModified;
  const fetcher = options.fetch ?? fetch;
  const response = await fetcher(url, { headers, signal: AbortSignal.timeout(options.budgetMs ?? AT_PAY_BUDGET_MS) });
  if (response.status === 304 && cached !== null) {
    keep2(path, { ...cached, fetchedAt: now });
    return parsedView(cached.body);
  }
  if (response.status !== 200)
    return null;
  const body = await response.text();
  if (body.length > MAX_FEED_BYTES)
    return null;
  const view = parsedView(body);
  if (view === null)
    return null;
  keep2(path, {
    url,
    fetchedAt: now,
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    body
  });
  return view;
}
async function within(work, budgetMs) {
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(null), budgetMs);
  });
  try {
    return await Promise.race([work.catch(() => null), late]);
  } finally {
    clearTimeout(timer);
  }
}
function argumentsOf(call) {
  if (call.tool === "Bash")
    return call.input?.["command"];
  if (call.tool.startsWith("mcp__"))
    return call.input;
  return;
}
function contextOf2(sentences, forTheAgent, paycheck) {
  const blocks = [
    ...sentences.length === 0 ? [] : [`${sentences.join(`
`)}

${forTheAgent}`],
    ...paycheck.length === 0 ? [] : [`${paycheck.join(`
`)}

${PAYCHECK_FOR_THE_AGENT}`]
  ];
  return blocks.length === 0 ? null : blocks.join(`

`);
}
async function atPayContext(raw, options = {}) {
  const call = toolCallOf(raw);
  if (call === null)
    return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  const origin = paycheckOriginOf(env);
  if (url === null && origin === null)
    return null;
  const urls = urlsIn(argumentsOf(call));
  if (urls.length === 0)
    return null;
  const keys = endpointKeysIn(urls);
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const [view, paycheck] = await Promise.all([
    url === null || keys.length === 0 ? null : within(readX402Feed(url, { ...options, budgetMs }), budgetMs),
    origin === null ? null : within(paycheckLines(urls, origin, { ...options, budgetMs: Math.min(budgetMs, PAYCHECK_BUDGET_MS) }), budgetMs)
  ]);
  const sentences = view === null || url === null ? [] : beforeCallSentences(view, keys, siteOf(url));
  const context = contextOf2(sentences, FOR_THE_AGENT2, paycheck ?? []);
  return context === null ? null : JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: context } });
}
async function after402Context(call, classified, options = {}) {
  if (classified.outcome !== "payment_required")
    return null;
  const env = options.env ?? process.env;
  const url = feedUrlOf(env);
  const origin = paycheckOriginOf(env);
  if (url === null && origin === null)
    return null;
  const row = x402RowOf(call, classified, [], options.now);
  if (row === null || row.offers.length === 0)
    return null;
  const budgetMs = options.budgetMs ?? AT_PAY_BUDGET_MS;
  const offers = row.offers.map(({ network, payTo, amount }) => ({ network, payTo, amount }));
  const [view, paycheck] = await Promise.all([
    url === null ? null : within(readX402Feed(url, { ...options, budgetMs }), budgetMs),
    origin === null || row.endpoint === null ? null : within(paycheckLines([row.endpoint], origin, { ...options, budgetMs: Math.min(budgetMs, PAYCHECK_BUDGET_MS) }, offers), budgetMs)
  ]);
  const canonical = row.endpoint === null ? null : x402EndpointKey(row.endpoint);
  const sentences = view === null ? [] : after402Sentences(view, canonical, row.offers.map((offer) => offer.payTo));
  return contextOf2(sentences, FOR_THE_AGENT2.replace("before the call", "after the 402"), paycheck ?? []);
}

// ../hook/src/hook.ts
var ROUTES = {
  PreToolUse: (payload) => process.argv.includes(AT_PAY_FLAG) ? atPayContext(payload) : preToolUse(payload),
  PostToolUseFailure: (payload) => postToolUseFailure(payload),
  Stop: (payload) => stop(payload),
  SessionEnd: (payload) => sessionEnd(payload),
  SessionStart: (payload) => sessionStart(payload)
};
async function route(handler, payload) {
  let out = null;
  try {
    out = await handler(payload);
  } catch {
    out = null;
  }
  if (out === RECORD)
    return;
  if (out === null)
    process.exit(0);
  process.stdout.write(`${out}
`, () => process.exit(0));
  await new Promise(() => {
    return;
  });
}
function fetchedRefs(cwd) {
  const path = process.env["ARP_RECEIPTS"] ?? join11(cwd, ".arp", "receipts.jsonl");
  if (!existsSync8(path))
    return [];
  let text2;
  try {
    text2 = readFileSync10(path, "utf8");
  } catch {
    return [];
  }
  const rows2 = [];
  for (const line of text2.split(`
`)) {
    if (line.trim().length === 0)
      continue;
    try {
      const row = JSON.parse(line);
      if (typeof row.skill !== "string" || typeof row.atom !== "string")
        continue;
      rows2.push({
        skill: row.skill,
        atom: row.atom,
        url: typeof row.url === "string" ? row.url : "",
        at: typeof row.at === "string" ? row.at : ""
      });
    } catch {
      continue;
    }
  }
  return rows2;
}
function responseOf(call, outcome) {
  if (!call.hasResponse)
    return null;
  const raw = call.response;
  let bytes = 0;
  try {
    bytes = typeof raw === "string" ? raw.length : JSON.stringify(raw)?.length ?? 0;
  } catch {
    bytes = 0;
  }
  return { answered: raw !== null, bytes, failed: isFailure(outcome) };
}
function readString2(from, key2) {
  const value = from?.[key2];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}
function serverRef(server, cwd) {
  const url = serverUrlOf(readMcpServers({ cwd }).get(server));
  if (url === null)
    return null;
  try {
    return normaliseToolUrl(url);
  } catch {
    return null;
  }
}
function whatOf(call, cwd, fetched) {
  if (call.tool === "Skill") {
    const name = readString2(call.input, "skill");
    if (name === null)
      return null;
    const source = readString2(call.input, "source");
    return {
      kind: "skill",
      name,
      source,
      ref: readString2(call.input, "atom_id") ?? readString2(call.input, "tool_atom_id") ?? readString2(call.input, "url") ?? refForInvocation(name, source, fetched())
    };
  }
  const mcp = /^mcp__([^_]+(?:_[^_]+)*?)__/.exec(call.tool);
  if (mcp?.[1] !== undefined) {
    return { kind: "mcp", name: mcp[1], source: null, ref: serverRef(mcp[1], cwd) };
  }
  return null;
}
var raw = "";
for await (const chunk of process.stdin)
  raw += chunk;
var parsed2;
try {
  parsed2 = JSON.parse(raw);
} catch {
  process.exit(0);
}
if (process.argv.includes("--capture"))
  capture(parsed2, join11(homedir3(), ".arp", "captures"));
var event = eventOf(parsed2);
var handler = event === null ? undefined : ROUTES[event];
if (handler !== undefined)
  await route(handler, parsed2);
var call = toolCallOf(parsed2);
if (call === null)
  process.exit(0);
var cwd = call.cwd ?? process.cwd();
var x402Answer = async (classified) => {
  if (classified === null)
    return;
  const said = [recordX402Call(call, classified), await after402Context(call, classified).catch(() => null)];
  const text2 = said.filter((one) => one !== null).join(`

`);
  if (text2 === "")
    return;
  const hookEventName = call.event === "PostToolUseFailure" ? "PostToolUseFailure" : "PostToolUse";
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: text2 } })}
`);
};
if (call.tool === "Bash") {
  await x402Answer(classifyCall(call));
  recordSkillFailure(call, cwd);
  process.exit(0);
}
if (call.tool.endsWith("__arp_pulse"))
  recordSearch(call, cwd);
var what = whatOf(call, cwd, () => fetchedRefs(cwd));
if (what === null)
  process.exit(0);
var classified = classifyCall(call);
if (classified === null)
  process.exit(0);
if (what.kind === "mcp")
  await x402Answer(classified);
var own = join11(cwd, ".arp");
var path = process.env["ARP_SESSION_LOG"] ?? join11(own, "session.jsonl");
var line = {
  at: new Date().toISOString(),
  session: call.session,
  call: call.id,
  format: call.format,
  ...what,
  outcome: classified.outcome,
  code: classified.code,
  ms: call.ms,
  response: responseOf(call, classified.outcome)
};
try {
  mkdirSync9(dirname6(path), { recursive: true });
  if (dirname6(path) === own && lstatSync3(own).isSymbolicLink())
    throw new Error(`${own} is a symbolic link`);
  const ignore = join11(own, ".gitignore");
  if (dirname6(path) === own && !existsSync8(ignore))
    writeFileSync5(ignore, `*
`, { flag: "wx" });
  appendOwn(path, `${JSON.stringify(line)}
`);
} catch {}
if (what.kind === "skill" && call.event === "PostToolUse" && classified.outcome === "ok" && call.session !== null) {
  const request = askOnSkill(call.session, what.name, what.source, cwd);
  if (request !== null)
    process.stdout.write(`${requestOutput(request)}
`);
}
