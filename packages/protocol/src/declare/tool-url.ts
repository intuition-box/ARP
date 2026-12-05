/**
 * The canonical form of a tool's URL, with no dependency (task 157, ADR `0209`): moved out of `tool-thing.ts`, which
 * re-exports both names, so the runtime hook, which ships without viem (ADR `0145`), reduces a URL to the x402 feed's
 * `endpoint_canonical` with the one function every other reader uses.
 */
/** A URL that cannot be normalised, so no atom can be derived from it. */
export class InvalidToolUrlError extends Error {
    readonly input: string;

    constructor(input: string, why: string) {
        super(`${JSON.stringify(input)} is not a usable tool URL: ${why}`);
        this.name = "InvalidToolUrlError";
        this.input = input;
    }
}

/**
 * Canonical form of a tool's URL. Deterministic, and the only input to its atom id.
 *
 * Each rule merges two spellings of one tool. Each is also a **false-merge risk**, taken knowingly,
 * because a false merge of two spellings of one URL is harmless and a missed merge is permanent:
 *
 * | rule | merges | the risk accepted |
 * | --- | --- | --- |
 * | a bare host gets `https://` | `github.com/x` with `https://github.com/x` | none — a schemeless paste means the web |
 * | the scheme becomes `https` | `http://…` with `https://…` | an http-only host's `url` field stops resolving |
 * | `www.` is dropped | `www.github.com` with `github.com` | a host where the two genuinely differ |
 * | `:443` and `:80` are dropped | `https://x:443`, `http://x:443`, `http://x:80` with `https://x` | a host serving something else on the other port |
 * | a trailing `.` on the host is dropped | `github.com.` with `github.com` | none — it is the same DNS name |
 * | a trailing `.git` on the path is dropped | `github.com/x/y.git` with `github.com/x/y` | a non-repository path that really ends in `.git` |
 * | the fragment is dropped | `#readme` with none | none — a fragment is a scroll position |
 * | a trailing `/` is dropped | `/x/` with `/x` | a server that distinguishes them |
 * | query keys are sorted | `?b=2&a=1` with `?a=1&b=2` | a server where order is meaningful |
 *
 * The last three rules were added in task 60, after checking that no URL in `data/catalogue/`
 * (including `registered-13579.json`) has a `.git` path, a trailing-dot host or an explicit
 * `:443`/`:80`, and that all 744 tool Things on testnet 13579 re-derive unchanged (read 2026-11-03),
so no atom ARP has derived changes id. Applying it twice gives the same URL as applying it once.
 *
 * The path's **case is kept**. Most servers are case-sensitive there, and `github.com/Crytic` vs
 * `github.com/crytic` are the same page only because GitHub chooses to be lenient — not a rule to
 * generalise from.
 */
export function normaliseToolUrl(input: string): string {
    const trimmed = input.trim();
    if (trimmed.length === 0) throw new InvalidToolUrlError(input, "empty");

    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;

    let url: URL;
    try {
        url = new URL(withScheme);
    } catch {
        throw new InvalidToolUrlError(input, "not parseable as a URL");
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new InvalidToolUrlError(input, `scheme ${url.protocol} is not http or https`);
    }
    if (url.hostname.length === 0) throw new InvalidToolUrlError(input, "no host");

    // Each strip repeats until nothing changes, so the function is idempotent: a stored, already
    // normalised URL derives the same atom again (`/x/.git` once stripped `.git` and left `/x/`).
    const host = url.hostname.replace(/\.+$/, "").replace(/^(?:www\.)+/, "");
    const path = url.pathname.replace(/(?:\.git|\/)+$/, "");

    const params = [...new URLSearchParams(url.search).entries()].sort(([a], [b]) =>
        a < b ? -1 : a > b ? 1 : 0,
    );
    const query = params.length === 0 ? "" : `?${new URLSearchParams(params).toString()}`;

    // `URL` already drops the scheme's own default (`""` for 443 on https). The scheme is forced to
    // https, so either web default is the default of the URL this returns: `http://host:443` and
    // `http://host:80` both name `https://host`.
    const port = url.port === "" || url.port === "80" || url.port === "443" ? "" : `:${url.port}`;

    return `https://${host}${port}${path}${query}`;
}
