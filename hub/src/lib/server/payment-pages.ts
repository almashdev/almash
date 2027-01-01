import { call, json } from '../db/repo.ts';
import { comparePaymentPage, readPaymentPage, sha256, type FileRead, type PageSnapshot } from '../payment-page.ts';

// The daily read of the pages where customers pay (0045, REQ-001), from the minute tick: from outside, through Cloudflare, as a
// payer's browser gets them. Which page is due, the second look a minute later and the alert are the database's
// (app.payment_pages_take, app.payment_page_save). Only the business's own https address is read, and a redirect is not followed.
export interface Due { business: string; path: string; site: string; hosts: string[]; last: PageSnapshot | null }
type Said = { unread: string } | { causes: string[]; snapshot: PageSnapshot };
class Unread extends Error {}

const MAX = 6_000_000, FILES = 80;
async function get(url: string, what: string, ok: number[]): Promise<{ headers: Headers; body: Uint8Array<ArrayBuffer> }> {
  let r: Response;
  try { r = await fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(15_000), headers: { 'user-agent': 'AlmashHubCheck/1.0', accept: '*/*' } }); } catch { throw new Unread(`${what} did not answer`); }
  if (!ok.includes(r.status)) { await r.body?.cancel().catch(() => {}); throw new Unread(`${what} answered ${r.status}`); }
  const parts: Uint8Array[] = []; let size = 0;
  try {
    for await (const c of (r.body ?? []) as unknown as AsyncIterable<Uint8Array>) { parts.push(c); size += c.length; if (size > MAX) break; }
  } catch { throw new Unread(`${what} stopped halfway`); }
  if (size > MAX) throw new Unread(`${what} is too large to read`);
  const body = new Uint8Array(size); let at = 0;
  for (const p of parts) { body.set(p, at); at += p.length; }
  return { headers: r.headers, body };
}
/** The release the site says it runs. Without one, a changed file cannot be told from a new release. */
async function version(site: string): Promise<string> {
  const r = await get(`${site}/api/health`, 'the health page', [200, 503]);
  let v: unknown; try { v = (JSON.parse(new TextDecoder().decode(r.body)) as { version?: unknown }).version; } catch { /* below */ }
  if (typeof v !== 'string' || !v || v === 'dev') throw new Unread('the site does not say which version it runs');
  return v;
}

export async function checkPage(d: Due, now = new Date().toISOString()): Promise<Said> {
  try {
    if (!/^https:\/\/[a-z0-9.-]+$/.test(d.site)) throw new Unread('the business has no public https address');
    const before = await version(d.site);
    // a made-up private link answers 404 with the same policy and layout scripts
    const page = await get(d.site + d.path, 'the page', [200, 404]);
    // every answer of a business site carries this one: without it something in front of the site answered
    if (!page.headers.has('x-almash-schema')) throw new Unread('something else answered instead of the site');
    const read = await readPaymentPage({ site: d.site, headers: page.headers, html: new TextDecoder().decode(page.body) });
    if (read.files.length > FILES) throw new Unread(`the page names ${read.files.length} script files, too many to read`);
    const files: Record<string, FileRead> = {}, left = [...read.files];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let f = left.shift(); f; f = left.shift()) {
        const r = await get(d.site + f, `the script file ${f}`, [200]), m = Date.parse(r.headers.get('last-modified') ?? '');
        files[f] = { sha: await sha256(r.body), modified: Number.isNaN(m) ? null : m };
      }
    }));
    if ((await version(d.site)) !== before) throw new Unread('a release went live during the read');
    return comparePaymentPage(read, files, { version: before, now, allowed: d.hosts, last: d.last });
  } catch (e) {
    if (e instanceof Unread) return { unread: e.message };
    throw e;
  }
}

export async function paymentPages(): Promise<void> {
  for (const d of await call<Due[]>('payment_pages_take', 2)) await call('payment_page_save', d.business, d.path, json(await checkPage(d)));
}
