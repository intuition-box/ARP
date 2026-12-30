import { describe, expect, it } from 'vitest';

import { decodeDataUri, fetchDocument, ownerOf, tokenUri, type Fetch } from '../src/registration-document.js';
import { HostLimiter } from '../src/verify/host-limiter.js';

const never: Fetch = async () => {
  throw new Error('no request expected');
};

describe('fetchDocument', () => {
  it('reads a tokenURI that holds the JSON itself, with no request', async () => {
    const read = await fetchDocument('{"name":"Anchor","services":[]}', new HostLimiter(), never);
    expect(read.outcome).toEqual({ status: 'read', url: 'inline', httpStatus: 200 });
    expect(read.body).toBe('{"name":"Anchor","services":[]}');
  });

  it('tries another gateway when a gateway URL is refused', async () => {
    const asked: string[] = [];
    const fetch: Fetch = async (input) => {
      asked.push(String(input));
      return String(input).startsWith('https://ipfs.io/')
        ? new Response('slow down', { status: 429 })
        : new Response('{"name":"x"}', { status: 200 });
    };
    const read = await fetchDocument('https://ipfs.io/ipfs/bafy1', new HostLimiter({ minGapMs: 0 }), fetch);
    expect(read.outcome.status).toBe('read');
    expect(asked[0]).toBe('https://ipfs.io/ipfs/bafy1');
    expect(asked[1]).toBe('https://gateway.pinata.cloud/ipfs/bafy1');
  });

  it('names a scheme it cannot read rather than calling it a missing document', async () => {
    const read = await fetchDocument('ar://abc', new HostLimiter(), never);
    expect(read.outcome).toMatchObject({ status: 'unreachable', code: 'unresolvable-scheme' });
  });
});

describe('fetchDocument, the other answers', () => {
  const json = (status: number, body = '{"name":"x"}') => async () => new Response(body, { status });

  it('reads a data: URI, base64 or percent-encoded, and names one that holds no JSON', async () => {
    const doc = '{"name":"Anchor é"}';
    const base64 = `data:application/json;base64,${btoa(String.fromCharCode(...new TextEncoder().encode(doc)))}`;
    expect((await fetchDocument(base64, new HostLimiter(), never)).body).toBe(doc);
    expect((await fetchDocument(`data:application/json,${encodeURIComponent(doc)}`, new HostLimiter(), never)).body).toBe(doc);
    expect((await fetchDocument('data:text/plain,hello', new HostLimiter(), never)).outcome).toMatchObject({ status: 'unreachable', code: 'not-json' });
  });

  it('reads an inline value that is not JSON by its scheme', async () => {
    expect((await fetchDocument('{not json', new HostLimiter(), never)).outcome).toMatchObject({ code: 'unresolvable-scheme' });
  });

  it('tries every gateway for ipfs://, and says why the last one gave nothing', async () => {
    const asked: string[] = [];
    const read = await fetchDocument('ipfs://bafy2', new HostLimiter({ minGapMs: 0 }), async (input) => {
      asked.push(String(input));
      return new Response('nope', { status: 404 });
    });
    expect(asked).toHaveLength(4);
    expect(read).toEqual({ outcome: { status: 'unreachable', code: 'http-error', url: 'https://w3s.link/ipfs/bafy2', httpStatus: 404, detail: 'HTTP 404' }, body: null });
  });

  it('names a body that is not JSON, a transport failure, and reads a plain https document', async () => {
    expect((await fetchDocument('https://agent.example/a.json', new HostLimiter({ minGapMs: 0 }), json(200, 'html'))).outcome).toMatchObject({ code: 'not-json', httpStatus: 200 });
    const down = await fetchDocument('https://agent.example/a.json', new HostLimiter({ minGapMs: 0 }), async () => {
      throw new Error('ECONNREFUSED');
    });
    expect(down.outcome).toMatchObject({ code: 'transport-error', httpStatus: null });
    expect((await fetchDocument('https://agent.example/a.json', new HostLimiter({ minGapMs: 0 }), json(200))).outcome).toEqual({ status: 'read', url: 'https://agent.example/a.json', httpStatus: 200 });
  });

  it('skips a gateway that asked to back off while another holds the same content', async () => {
    const limiter = new HostLimiter({ minGapMs: 0 });
    limiter.backOff('https://gateway.pinata.cloud/ipfs/x', '600');
    const asked: string[] = [];
    const read = await fetchDocument('ipfs://bafy3', limiter, async (input) => {
      asked.push(String(input));
      return new Response('{"name":"y"}', { status: 200 });
    });
    expect(asked[0]).toBe('https://ipfs.io/ipfs/bafy3');
    expect(read.outcome.status).toBe('read');
  });
});

describe('decodeDataUri', () => {
  it('decodes UTF-8 from base64 the way Node did', () => {
    const text = 'agent — été';
    const uri = `data:application/json;base64,${btoa(String.fromCharCode(...new TextEncoder().encode(text)))}`;
    expect(decodeDataUri(uri)).toBe(text);
  });

  // Each case is one where atob and Node's Buffer disagree; Buffer's answer is the one walks recorded.
  const utf8Base64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
  it.each([
    ['the base64url alphabet', `data:application/json;base64,${utf8Base64('{"a":"??>"}').replaceAll('+', '-').replaceAll('/', '_')}`],
    ['a leading BOM, kept', `data:application/json;base64,${utf8Base64('\uFEFF{"a":1}')}`],
    ['characters after the padding', `data:application/json;base64,${utf8Base64('{"a":1}')}!!`],
    ['characters outside the alphabet', `data:application/json;base64,ey%Jh*Ijox fQ==`],
    ['missing padding', `data:application/json;base64,${utf8Base64('{"a":12}').replace(/=+$/, '')}`],
    ['invalid UTF-8', 'data:application/json;base64,/w=='],
  ])('decodes %s as Buffer does', (_case, uri) => {
    const payload = uri.slice(uri.indexOf(',') + 1);
    expect(decodeDataUri(uri)).toBe(Buffer.from(payload, 'base64').toString('utf8'));
  });
});

describe('tokenUri and ownerOf', () => {
  const rpcAnswering = (reply: unknown): Fetch => async () => Response.json({ jsonrpc: '2.0', id: 1, ...(reply as object) });
  const abiString = (text: string) => {
    const hex = [...new TextEncoder().encode(text)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `0x${(32).toString(16).padStart(64, '0')}${text.length.toString(16).padStart(64, '0')}${hex.padEnd(Math.ceil(hex.length / 64) * 64, '0')}`;
  };
  const call = { rpc: 'https://rpc.example', registry: '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432', id: 12 };

  it('decodes the URI string the registry returns, and reads a revert or an empty answer as none', async () => {
    expect(await tokenUri({ ...call, fetch: rpcAnswering({ result: abiString('ipfs://bafy') }) })).toBe('ipfs://bafy');
    expect(await tokenUri({ ...call, fetch: rpcAnswering({ error: { message: 'execution reverted' } }) })).toBeNull();
    expect(await tokenUri({ ...call, fetch: rpcAnswering({ result: '0x' }) })).toBeNull();
    expect(await tokenUri({ ...call, fetch: rpcAnswering({ result: `0x${'0'.repeat(128)}` }) })).toBeNull();
  });

  it('throws on an RPC error that is not a revert, so a rate limit is not read as no token', async () => {
    await expect(tokenUri({ ...call, fetch: rpcAnswering({ error: { message: 'rate limited' } }) })).rejects.toThrow('RPC error: rate limited');
  });

  it('gives the owner lowercased, and none when the answer is short or the call fails', async () => {
    expect(await ownerOf({ ...call, fetch: rpcAnswering({ result: `0x${'0'.repeat(24)}28D99C806850024a753E9604554D5279f1baF284` }) })).toBe('0x28d99c806850024a753e9604554d5279f1baf284');
    expect(await ownerOf({ ...call, fetch: rpcAnswering({ result: '0x1234' }) })).toBeNull();
    expect(await ownerOf({ ...call, fetch: rpcAnswering({ error: { message: 'rate limited' } }) })).toBeNull();
  });
});
