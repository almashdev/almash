import { call } from '../db/repo.ts';
import { signEdDSA } from '../sso/jws.ts';
import { readLiveData } from '../../../../packages/kit/src/live-map/model.ts';
import { actorToken } from './actor.ts';
import { callBusiness, type BizResult } from './bizclient.ts';
import { env } from './env.ts';
import { signer } from './keys.ts';

// The two numbers of every business for the milestone emails and texts (0049, 0050, REQ-144): people on the site now and requests made today
// (Toronto). A request is an order of the business's own list; a checkout nobody paid is not one. A number that could not be
// read stays as it was (app.milestone_save), so a business that does not answer never adds or removes anything.
export interface Counts { live: number | null; requests: number | null }
type Get = (path: string) => Promise<BizResult>;
type Order = { placed_at?: unknown; kind?: unknown; status?: unknown };

const torontoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' });
const dayOf = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? torontoDay.format(new Date(v)) : null);

/** Today's requests in a list that is newest first: pages are read until one reaches an earlier day (at most 10). */
export async function requestsToday(get: Get, now: Date): Promise<number | null> {
  const today = torontoDay.format(now);
  let n = 0, cursor: string | null = null;
  for (let i = 0; i < 10; i++) {
    const r: BizResult = await get(`/orders?limit=200${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    if (!r.ok && r.status === 404 && r.code === 'not_supported') return 0;
    if (!r.ok || !Array.isArray(r.data)) return null;
    const rows = r.data as Order[];
    n += rows.filter((o) => dayOf(o?.placed_at) === today && !(o?.kind === 'order' && o.status === 'new')).length;
    const last = dayOf(rows.at(-1)?.placed_at);
    if (!r.next_cursor || (last !== null && last < today)) return n;
    cursor = r.next_cursor;
  }
  return n;
}

async function brandCounts(slug: string): Promise<Counts> {
  // the map route asks who is reading: the hub itself, for a count and nothing else
  const actor = await actorToken({ sub: '00000000-0000-0000-0000-000000000000', sid: 'hub-milestones', aud: slug, role: 'admin', aal: 'aal2' });
  const [map, requests] = await Promise.all([
    callBusiness(slug, 'GET', '/live-map', { actor }),
    requestsToday((p) => callBusiness(slug, 'GET', p), new Date())
  ]);
  const data = map.ok ? readLiveData(map.data) : null;
  return { live: data && !data.stale ? data.live_now : null, requests };
}

export const CARMACARS_COUNTS = 'https://carmacars.ca/api/feeds/counts';
const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

/** CarmaCars gives its two numbers to a token signed with the hub's published key: no shared secret on either side. */
async function carmacarsCounts(): Promise<Counts> {
  const { kid, key } = await signer();
  const iat = Math.floor(Date.now() / 1000);
  const token = signEdDSA({ alg: 'EdDSA', kid }, { iss: env.issuer(), aud: 'carmacars-counts', iat, exp: iat + 60 }, key);
  const r = await fetch(CARMACARS_COUNTS, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000), redirect: 'error', cache: 'no-store' });
  if (!r.ok) throw new Error(`CarmaCars counts answered ${r.status}`);
  const j = (await r.json()) as { live_now?: unknown; requests_today?: unknown };
  return { live: count(j.live_now), requests: count(j.requests_today) };
}

/** Reads and keeps every source. One that fails is logged and keeps its last numbers: the others are still counted. */
export async function saveEach(sources: ReadonlyArray<[string, () => Promise<Counts>]>, save: (source: string, c: Counts) => Promise<unknown>): Promise<void> {
  await Promise.all(sources.map(async ([name, read]) => {
    try { await save(name, await read()); } catch (e) { console.error(`[hub] milestones, ${name}:`, (e as Error).message); }
  }));
}

/** The minute step. */
export async function readMilestones(): Promise<void> {
  const at = new Date().toISOString();
  const brands = await call<string[]>('waiting_businesses');
  await saveEach(
    [...brands.map((b): [string, () => Promise<Counts>] => [b, () => brandCounts(b)]), ['carmacars', carmacarsCounts]],
    (source, c) => call('milestone_save', source, c.live, c.requests, at));
  await call('milestone_tick');
  // the same milestones as one text to the owner's phone (0050); a text that fails is not sent again, the email has it
  const { lineClosed } = await import('./quo.ts');   // loaded here: it is server-only, and the unit tests import this file
  if (await lineClosed()) return;                    // a text is marked as sent when it is taken: none is taken that cannot go (0061)
  const text = await call<{ from: string; to: string; body: string } | null>('milestone_text');
  if (!text) return;
  const { quoSendText } = await import('./quo-send.ts');
  if (!(await quoSendText(text.from, text.to, text.body)).ok) console.error('[hub] milestone text not sent');
}
