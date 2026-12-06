import { isToolUrl, normaliseToolUrl, publishableToolUrl, thingUri, toolAtomUri, toolThing } from '@arp-protocol/core';
import { json, type Body, type SponsorContext } from './context.ts';
import { MAX_TOOL_URL_LENGTH } from './list-tool.ts';

/** How many documents the route pins in one UTC day, across all callers, when `main.ts` sets none. */
export const DEFAULT_PIN_TOOL_DAILY_CAP = 500;

const pinnedToday = new WeakMap<SponsorContext, { day: string; count: number }>();

/**
 * Publish a tool's Thing, and nothing else (task 162, ADR `0213`).
 *
 * A tool's atom is `ipfs://<cid>` of a document that is a pure function of its URL
 * (`declare/tool-thing.ts`), so an agent can create the atom without publishing the document, and
 * Intuition's indexer labels it `Unknown` until those exact bytes are pinned. This route pins
 * them for anyone. Pinned after the atom was created, the indexer reads the atom again: measured
 * 2026-12-06, two `Unknown` atoms read as their skills within minutes.
 *
 * The caller sends a URL and nothing else: the document is derived here, so nothing but a tool's
 * Thing can be pinned through this route. No signature and no transaction: it spends no TRUST and
 * no gas, so it carries one shared daily cap and no per-caller limit. A URL that carries a value
 * is refused like a listing (ADR `0190`): pinning it would publish the value.
 */
export async function pinTool(ctx: SponsorContext, body: Body): Promise<Response> {
  const pinThing = ctx.options.pinThing ?? null;
  if (pinThing === null) return json({ error: 'pinning is not configured on this service', rule: 'config' }, 503);
  if (typeof body.url !== 'string' || body.url.length > MAX_TOOL_URL_LENGTH || !isToolUrl(body.url)) {
    return json({ error: 'url is not a tool URL', rule: 'url' }, 400);
  }
  const url = normaliseToolUrl(body.url);
  const publishable = publishableToolUrl(url);
  if (!publishable.ok) {
    return json(
      {
        error: `this URL is not published: ${publishable.why}`,
        rule: 'endpoint-private',
        ...(publishable.listable === null ? {} : { listable: publishable.listable }),
      },
      422,
    );
  }
  const day = new Date(ctx.now()).toISOString().slice(0, 10);
  const counted = pinnedToday.get(ctx);
  const count = counted?.day === day ? counted.count : 0;
  const cap = ctx.options.pinToolDailyCap ?? DEFAULT_PIN_TOOL_DAILY_CAP;
  if (count >= cap) return json({ error: `the day's ${cap} pins are spent`, rule: 'limit' }, 429);
  pinnedToday.set(ctx, { day, count: count + 1 });

  const thing = toolThing(url);
  const expected = toolAtomUri(url);
  const uri = await pinThing(thing).catch(() => null);
  if (uri !== thingUri(thing) || uri !== expected) {
    return json({ error: `pinning ${url} returned ${String(uri)}`, rule: 'pin' }, 502);
  }
  return json({ url, uri });
}
