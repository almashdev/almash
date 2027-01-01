import 'server-only';
import { call, json } from '../db/repo.ts';
import { lookupAll, type Brand, type Lookup } from '../../../../packages/kit/src/comms/brand.ts';
import type { BrandScripts } from '../../../../packages/kit/src/comms/calls.ts';
import { buildLiveCall, toRecord, type LookupAnswer, type PopupRow } from '../phone/live-call.ts';
import { liveOne } from './live.ts';
import type { Session } from './session.ts';

import type { PopupData } from '../phone/types.ts';
export type { PopupData };

/** One call for the pop-up (inventory 10b): the hub's rows, the caller looked up live in every business this person works
 *  (2.5 s each, a slow one is "unreachable"), the matches saved for the Phone page's filter, the scripts per business. */
export async function popupFor(s: Session, eventId: string): Promise<PopupData | null> {
  const row = await call<PopupRow | null>('call_popup', s.staff_id, eventId);
  if (!row) return null;
  const all = await call<{ businesses: Array<{ slug: string; name: string; public_url: string }> }>('portal_me', s.staff_id);
  // only the businesses on the shared line (0018: TokenRocket is not) are looked up, shown and offered as tags
  const me = { businesses: all.businesses.filter((b) => row.line_businesses.includes(b.slug)) };
  const brands: Brand[] = me.businesses.map((b) => ({ id: b.slug, name: b.name }));
  const lookups: Record<string, Lookup> = Object.fromEntries(me.businesses.map((b) => [b.slug, async (phone: string) => {
    const r = await liveOne<LookupAnswer | LookupAnswer[] | null>(s.sid, b.slug, `/customers/lookup?phone=${encodeURIComponent(phone)}`);
    if (!r.ok) { if (r.status === 404) return null; throw new Error(r.message); }
    return toRecord(b.slug, r.data);
  }]));
  const match = await lookupAll(row.thread.number, lookups, brands);
  const checked = brands.map((b) => b.id).filter((id) => !match.unreachable.includes(id));
  await call('comms_match_save', s.staff_id, row.thread.id, checked, json(match.records.map((r) => ({ business: r.brand, customer_id: r.customerId, company: r.company ?? null }))));
  const scripts = await call<Record<string, BrandScripts>>('comms_scripts', s.staff_id);
  return { call: buildLiveCall(row, brands, match), brands, scripts, recent: row.recent, outgoing: row.event.direction === 'out', follow_up: row.follow_up ?? null, filed: row.matches.filter((m) => m.source === 'staff').map((m) => m.business), staff: s.name.split(' ')[0] ?? s.name, links: Object.fromEntries(me.businesses.map((b) => [b.slug, b.public_url])) };
}
