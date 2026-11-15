import 'server-only';
import { signRequest } from '@kit/internal/sign.ts';
import { env } from './env';

// Signed calls from this site to the hub on the private network (hub spec 7.1): 3 second limit, the envelope unwrapped.
export type HubResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

export async function hubPost<T = unknown>(path: string, body: unknown, o: { idempotencyKey?: string; timeoutMs?: number } = {}): Promise<HubResult<T>> {
  const key = env.hubKey();
  const base = env.hubInternalOpt();
  if (!key || !base) return { ok: false, status: 0, code: 'no_key', message: 'The hub connection is not set up yet.' };
  const raw = JSON.stringify(body);
  const headers: Record<string, string> = { ...signRequest({ keyId: key.id, secret: key.secret, method: 'POST', pathAndQuery: path, body: raw }), 'content-type': 'application/json', accept: 'application/json' };
  if (o.idempotencyKey) headers['idempotency-key'] = o.idempotencyKey;
  try {
    const r = await fetch(base + path, { method: 'POST', headers, body: raw, signal: AbortSignal.timeout(o.timeoutMs ?? 3000), redirect: 'error', cache: 'no-store' });
    const j = (await r.json().catch(() => null)) as { data?: T; error?: { code?: string; message?: string } } | null;
    if (!r.ok || !j || j.error) return { ok: false, status: r.status, code: j?.error?.code ?? `http_${r.status}`, message: j?.error?.message ?? `The hub answered ${r.status}.` };
    return { ok: true, data: j.data as T };
  } catch {
    return { ok: false, status: 0, code: 'unreachable', message: 'The hub could not be reached.' };
  }
}

/** A public read from the hub (the careers role feed): unsigned GET on the private network. */
export async function hubGet<T = unknown>(path: string, timeoutMs = 3000): Promise<HubResult<T>> {
  const base = env.hubInternalOpt();
  if (!base) return { ok: false, status: 0, code: 'no_hub', message: 'The hub connection is not set up yet.' };
  try {
    const r = await fetch(base + path, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error', cache: 'no-store', headers: { accept: 'application/json' } });
    const j = (await r.json().catch(() => null)) as { data?: T } | null;
    if (!r.ok || !j) return { ok: false, status: r.status, code: `http_${r.status}`, message: `The hub answered ${r.status}.` };
    return { ok: true, data: j.data as T };
  } catch {
    return { ok: false, status: 0, code: 'unreachable', message: 'The hub could not be reached.' };
  }
}
