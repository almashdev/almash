import { callBusiness } from './bizclient.ts';
import { actorClaims, actorFor, actorToken } from './actor.ts';
import { bizHref } from '../ui/links.ts';

// Live reads (Leads, Orders, People details): every business the person may see, in parallel, with their actor
// token, 3 seconds each, kept 30 seconds per person, role, business and path. A business that does not answer shows its last
// answer, marked with its age (kept up to a day in this process), or says that it did not answer; it never fails the page.
export interface LivePart<T> { business: string; name: string; ok: boolean; rows: T[]; message?: string; as_of?: string | null; old?: boolean; more?: boolean }
const cache = new Map<string, { at: number; v: LivePart<unknown> }>();
const FRESH = 30_000, KEEP = 86_400_000;

/** Only rows that are records with an id, their link put on the business's own address. */
export function cleanRows<T>(data: unknown, publicUrl: string): T[] {
  if (!Array.isArray(data)) return [];
  return data.filter((r) => r && typeof r === 'object' && typeof r.id === 'string' && r.id).map((r) => ({ ...r, url: bizHref(publicUrl, r.url) })) as T[];
}

export async function liveList<T>(sid: string, staff: string, businesses: Array<{ slug: string; name: string; public_url: string }>, path: string): Promise<Array<LivePart<T>>> {
  return Promise.all(businesses.map(async (b) => {
    // the role is part of the key: rows read as an admin are not shown to the same person after a demotion
    const claims = await actorClaims(sid, b.slug);
    const key = `${staff}|${claims?.role}|${b.slug}|${path}`;
    const hit = claims ? cache.get(key) : undefined;
    if (hit && Date.now() - hit.at < FRESH) return hit.v as LivePart<T>;
    const none = { business: b.slug, name: b.name, ok: false, rows: [] };
    if (!claims) return { ...none, message: 'No access.' };
    const r = await callBusiness<unknown>(b.slug, 'GET', path, { actor: await actorToken(claims) });
    if (r.ok && Array.isArray(r.data)) {
      const v: LivePart<T> = { business: b.slug, name: b.name, ok: true, rows: cleanRows<T>(r.data, b.public_url), as_of: r.as_of ?? new Date().toISOString(), more: !!r.next_cursor };
      cache.set(key, { at: Date.now(), v });
      if (cache.size > 2000) cache.clear();
      return v;
    }
    const message = r.ok ? 'Its answer could not be read.' : r.status === 404 && r.code === 'not_supported' ? 'Not used in this business.' : r.message;
    // a refusal is an answer: only a business that could not answer keeps its last rows on the page
    const silent = r.ok || r.status === 0 || r.status >= 500;
    if (hit && silent && Date.now() - hit.at < KEEP) return { ...(hit.v as LivePart<T>), ok: false, old: true, message };
    return { ...none, message };
  }));
}

export async function liveOne<T>(sid: string, business: string, path: string) {
  const actor = await actorFor(sid, business);
  if (!actor) return { ok: false as const, status: 403, message: 'No access.' };
  const r = await callBusiness<T>(business, 'GET', path, { actor });
  return r.ok ? { ok: true as const, data: r.data } : { ok: false as const, status: r.status, message: r.message };
}
