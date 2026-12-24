import { NextResponse } from 'next/server';
import { envelopeBody } from '../internal/envelope.ts';
import { verifyRequest } from '../internal/sign.ts';
import { serviceKey } from './keys.ts';
import { SCHEMA_MARKER } from '../schema-marker.ts';

// The hub's own /internal/v1 routes (7.1, 7.2): signed by a business (biz_to_hub key) or by the server's jobs and phone
// gateway (env keys). Caddy answers 404 for /internal/* on every public hostname; the signature is checked anyway.
export const envelope = (data: unknown, status = 200) =>
  NextResponse.json(envelopeBody(data), { status, headers: { 'x-almash-schema': SCHEMA_MARKER, 'x-almash-contract': 'v1', 'cache-control': 'no-store' } });
export const problem = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status, headers: { 'x-almash-schema': SCHEMA_MARKER, 'x-almash-contract': 'v1', 'cache-control': 'no-store' } });

/** Reads and verifies a signed POST; returns the business of the key and the parsed JSON body, or a 401/400 response. */
export async function signedJson(req: Request): Promise<{ ok: true; business: string; keyId: string; body: Record<string, unknown> } | { ok: false; res: NextResponse }> {
  const raw = await req.text();
  if (raw.length > 256_000) return { ok: false, res: problem(400, 'too_large', 'The request is too large.') };
  const url = new URL(req.url);
  const v = await verifyRequest({ get: (n) => req.headers.get(n), method: req.method, pathAndQuery: url.pathname + url.search, body: raw, direction: 'biz_to_hub', lookup: serviceKey });
  if (!v.ok) return { ok: false, res: problem(401, v.code, 'The request is not signed by a known key.') };
  try {
    const body = raw ? JSON.parse(raw) : {};
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('not an object');
    return { ok: true, business: v.business, keyId: v.keyId, body };
  } catch { return { ok: false, res: problem(400, 'bad_json', 'The body is not a JSON object.') }; }
}

/** Verifies a signed GET (no body); returns the business of the key and the query, or a 401 response. */
export async function signedGet(req: Request): Promise<{ ok: true; business: string; keyId: string; query: URLSearchParams } | { ok: false; res: NextResponse }> {
  const url = new URL(req.url);
  const v = await verifyRequest({ get: (n) => req.headers.get(n), method: 'GET', pathAndQuery: url.pathname + url.search, body: '', direction: 'biz_to_hub', lookup: serviceKey });
  if (!v.ok) return { ok: false, res: problem(401, v.code, 'The request is not signed by a known key.') };
  return { ok: true, business: v.business, keyId: v.keyId, query: url.searchParams };
}
