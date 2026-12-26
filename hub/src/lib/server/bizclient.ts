import { signRequest } from '../internal/sign.ts';
import { serviceKeyFor } from './keys.ts';

// Calls from the hub to a business's internal API (7.1, 7.2): signed, 3-second limit, the envelope unwrapped.
export type BizResult<T = unknown> =
  | { ok: true; status: number; data: T; next_cursor: string | null; as_of: string | null }
  | { ok: false; status: number; code: string; message: string };

export async function callBusiness<T = unknown>(business: string, method: 'GET' | 'POST', pathAndQuery: string,
  o: { body?: unknown; actor?: string; idempotencyKey?: string; timeoutMs?: number; requestId?: string } = {}): Promise<BizResult<T>> {
  const key = await serviceKeyFor(business).catch(() => null);
  if (!key) return { ok: false, status: 0, code: 'no_key', message: 'The hub has no key for this business yet.' };
  const path = `/internal/v1${pathAndQuery}`;
  const body = o.body === undefined ? '' : JSON.stringify(o.body);
  const headers: Record<string, string> = {
    ...signRequest({ keyId: key.keyId, secret: key.secret, method, pathAndQuery: path, body, actor: o.actor, requestId: o.requestId }),
    accept: 'application/json'
  };
  if (body) headers['content-type'] = 'application/json';
  if (o.idempotencyKey) headers['idempotency-key'] = o.idempotencyKey;
  try {
    const r = await fetch(`${key.internalUrl}${path}`, { method, headers, body: body || undefined, signal: AbortSignal.timeout(o.timeoutMs ?? 3000), redirect: 'error', cache: 'no-store' });
    const j = (await r.json().catch(() => null)) as { data?: T; next_cursor?: string | null; as_of?: string; error?: { code?: string; message?: string } } | null;
    if (!r.ok || !j || j.error) {
      return { ok: false, status: r.status, code: j?.error?.code ?? `http_${r.status}`, message: j?.error?.message ?? `The business answered ${r.status}.` };
    }
    return { ok: true, status: r.status, data: j.data as T, next_cursor: j.next_cursor ?? null, as_of: j.as_of ?? null };
  } catch (e) {
    const timeout = (e as Error)?.name === 'TimeoutError' || (e as Error)?.name === 'AbortError';
    return { ok: false, status: 0, code: timeout ? 'timeout' : 'unreachable', message: timeout ? `The business did not answer within ${(o.timeoutMs ?? 3000) / 1000} seconds.` : 'The business could not be reached.' };
  }
}
