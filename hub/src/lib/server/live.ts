import { callBusiness } from './bizclient.ts';
import { actorFor } from './actor.ts';

// Live reads (Leads, Orders, People details): every business the person may see, in parallel, with their actor
// token, 3 seconds each, kept 30 seconds per person, business and path. A business that does not answer shows as
// such; it never fails the page.
export interface LivePart<T> { business: string; name: string; ok: boolean; rows: T[]; message?: string; as_of?: string | null }
const cache = new Map<string, { at: number; v: LivePart<unknown> }>();

export async function liveList<T>(sid: string, staff: string, businesses: Array<{ slug: string; name: string }>, path: string): Promise<Array<LivePart<T>>> {
  return Promise.all(businesses.map(async (b) => {
    const key = `${staff}|${b.slug}|${path}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 30_000) return hit.v as LivePart<T>;
    const actor = await actorFor(sid, b.slug);
    if (!actor) return { business: b.slug, name: b.name, ok: false, rows: [], message: 'No access.' };
    const r = await callBusiness<T[]>(b.slug, 'GET', path, { actor });
    const v: LivePart<T> = r.ok
      ? { business: b.slug, name: b.name, ok: true, rows: Array.isArray(r.data) ? r.data : [], as_of: r.as_of }
      : { business: b.slug, name: b.name, ok: false, rows: [], message: r.status === 404 && r.code === 'not_supported' ? 'Not used in this business.' : r.message };
    if (v.ok) cache.set(key, { at: Date.now(), v });
    if (cache.size > 2000) cache.clear();
    return v;
  }));
}

export async function liveOne<T>(sid: string, business: string, path: string) {
  const actor = await actorFor(sid, business);
  if (!actor) return { ok: false as const, status: 403, message: 'No access.' };
  const r = await callBusiness<T>(business, 'GET', path, { actor });
  return r.ok ? { ok: true as const, data: r.data } : { ok: false as const, status: r.status, message: r.message };
}
