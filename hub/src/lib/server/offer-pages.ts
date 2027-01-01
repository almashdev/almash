import { call } from '../db/repo.ts';
import { indexNowSubmit, validIndexNowKey } from '../../../../packages/kit/src/seo/indexnow.ts';
import { guardedFetch } from '../../../../packages/kit/src/supply/guarded-fetch.ts';
import { nextPages, type Place } from '../offer-walk.ts';

// Every page of every open site told to Bing (0054, REQ-155), from the minute tick: one site a minute, the day's share in one
// or a few notices of IndexNow, until its sitemaps are through. New pages after that go out by the site's own queue.
type Due = Place & { business: string; url: string; max: number };

const read = async (url: string): Promise<string> => {
  const p = await guardedFetch(url, { userAgent: 'Mozilla/5.0 (compatible; AlmashPageOffer/1.0)', timeoutMs: 20_000, maxBytes: 60_000_000, anyType: true, allow: async (u) => u.protocol === 'https:' });
  if (p.status !== 200) throw new Error(`${new URL(url).pathname} answers ${p.status}.`);
  return p.body;
};

export async function offerPages(): Promise<void> {
  const due = await call<Due | null>('offer_due');
  if (!due) return;
  try {
    const origin = new URL(due.url).origin, key = (await read(`${origin}/indexnow.txt`)).trim();
    if (!validIndexNowKey(key)) throw new Error('/indexnow.txt has no key.');
    const w = await nextPages(origin, due, due.max, read);
    if (w.paths.length) await indexNowSubmit(origin, key, w.paths);
    await call('offer_store', due.business, w.to.file, w.to.file_no, w.to.pos, w.paths.length, w.end);
  } catch (e) {
    console.error('[hub] offer_pages,', due.business, e);
    await call('offer_fail', due.business, (e instanceof Error ? e.message : String(e)).slice(0, 200));
  }
}
