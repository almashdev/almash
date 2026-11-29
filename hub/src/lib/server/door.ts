import 'server-only';
import { callBusiness } from './bizclient.ts';
import { actorFor } from './actor.ts';

// The admin bridge (kit internal/bridge.ts): a business's own door, called as the signed-in person with their actor
// token. Reads are kept 30 seconds per person, business and request; the catalogue 5 minutes. A business that does not
// answer, or does not offer a name, is shown as such and never fails the page.
export interface CatalogRow { call: string; name: string; area: string; label: string; path: string | null }
export type DoorResult<T = unknown> = { ok: true; data: T; audit_id?: string | null } | { ok: false; status: number; code: string; message: string };

const reads = new Map<string, { at: number; v: DoorResult }>();
const catalogs = new Map<string, { at: number; v: CatalogRow[] | null }>();
const trim = <K, V>(m: Map<K, V>) => { if (m.size > 2000) m.clear(); };

export async function doorCatalog(sid: string, staff: string, business: string): Promise<CatalogRow[] | null> {
  const key = `${staff}|${business}`;
  const hit = catalogs.get(key);
  if (hit && Date.now() - hit.at < 300_000) return hit.v;
  const actor = await actorFor(sid, business);
  if (!actor) return null;
  const r = await callBusiness<CatalogRow[]>(business, 'GET', '/door/catalog', { actor });
  const v = r.ok && Array.isArray(r.data) ? r.data : null;
  if (v) { catalogs.set(key, { at: Date.now(), v }); trim(catalogs); }
  return v;
}

export async function doorCall<T = unknown>(sid: string, staff: string, business: string, call: string, name: string, params: Record<string, unknown> = {},
  o: { idempotencyKey?: string; requestId?: string; fresh?: boolean } = {}): Promise<DoorResult<T>> {
  const write = call.endsWith('_do');
  const key = `${staff}|${business}|${call}|${name}|${JSON.stringify(params)}`;
  if (!write && !o.fresh) {
    const hit = reads.get(key);
    if (hit && Date.now() - hit.at < 30_000) return hit.v as DoorResult<T>;
  }
  const actor = await actorFor(sid, business);
  if (!actor) return { ok: false, status: 403, code: 'no_access', message: 'You have no access to that business.' };
  const r = await callBusiness<{ result: T; audit_id: string | null }>(business, 'POST', '/door', { actor, idempotencyKey: o.idempotencyKey, requestId: o.requestId, body: { call, name, params } });
  const v: DoorResult<T> = r.ok ? { ok: true, data: r.data?.result as T, audit_id: r.data?.audit_id ?? null }
    : { ok: false, status: r.status, code: r.code, message: r.status === 404 && r.code === 'not_found' ? 'This business has not added the hub bridge yet.' : r.message };
  if (!write && v.ok) { reads.set(key, { at: Date.now(), v }); trim(reads); }
  if (write) for (const k of reads.keys()) if (k.startsWith(`${staff}|${business}|`)) reads.delete(k);
  return v;
}
