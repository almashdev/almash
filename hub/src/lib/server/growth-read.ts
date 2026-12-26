import { call } from '../db/repo.ts';
import { guardedFetch } from '../../../../packages/kit/src/supply/guarded-fetch.ts';
import { readPresence } from '../ui/growth-check.ts';

// The weekly read of the pages that carry our listings and links (0041, REQ-112), from the minute tick: at most 3 a minute.
// A staff member typed the address, so the guarded reader is used: public https addresses only, checked at every redirect.
type Due = { id: string; kind: string; url: string; site: string };
export async function growthReads(): Promise<void> {
  const due = await call<Due[]>('growth_read_due', 3);
  const read = await Promise.all(due.map(async (d) => {
    const p = await guardedFetch(d.url, { userAgent: 'Mozilla/5.0 (compatible; LinkCheck/1.0)', timeoutMs: 10_000, maxBytes: 3_000_000, allow: async (u) => u.protocol === 'https:' }).catch(() => null);
    return p ? readPresence({ kind: d.kind, site: d.site, status: p.status, html: p.body }) : 'unreadable';
  }));
  // one after the other: each answer rebuilds the To dos of its business
  for (const [i, d] of due.entries()) await call('growth_read_store', d.id, d.url, read[i]!);
}
