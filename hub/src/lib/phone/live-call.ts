import { routeCaller, type Brand, type BusinessRecord, type Match, type OpenItem } from '../../../../packages/kit/src/comms/brand.ts';
import type { LiveCall, PersonNote } from '../../../../packages/kit/src/comms/calls.ts';
import type { RecentEvent } from './types.ts';

// The hub's side of the kit's call pop-up (packages/kit/src/comms, inventory 10b): the hub's own rows (app.call_popup)
// plus each business's live answer to GET /customers/lookup?phone= become one kit LiveCall. Pure, so it is unit tested.

/** What a business's lookup returns (7.3 plus the additive `items` list of open leads, jobs and bookings). */
export interface LookupAnswer { id: string; name?: string | null; items?: unknown }

const KINDS = new Set(['lead', 'job', 'booking']);
/** One business's record of the caller, keeping only well-formed items, each tagged with that business. */
export function toRecord(business: string, a: LookupAnswer | null | undefined): BusinessRecord | null {
  if (!a || typeof a.id !== 'string' || !a.id) return null;
  const items: OpenItem[] = (Array.isArray(a.items) ? a.items : []).flatMap((x) => {
    const i = x as Record<string, unknown>;
    const at = typeof i.at === 'number' ? i.at : typeof i.at === 'string' ? Date.parse(i.at) : NaN;
    if (!KINDS.has(String(i.kind)) || typeof i.id !== 'string' || !Number.isFinite(at)) return [];
    return [{ kind: i.kind as OpenItem['kind'], id: i.id, label: String(i.label ?? i.id).slice(0, 120), brand: business, status: String(i.status ?? ''), at, open: i.open !== false }];
  }).slice(0, 50);
  return { brand: business, customerId: a.id, name: String(a.name ?? '').slice(0, 120), items };
}

export interface PopupRow {
  event: { id: string; thread_id: string; channel: string; at: string; answered_at: string | null; ended_at: string | null; status: string };
  thread: { id: string; number: string; name: string | null; marketing_opt_out: boolean };
  past: { calls: number; texts: number; last_at: string | null };
  matches: Array<{ business: string; customer_id: string | null; source: 'directory' | 'lookup' | 'staff' }>;
  line_businesses: string[];
  recent: RecentEvent[];
  notes: Array<{ id: number; business: string | null; at: string; text: string; author: string; from_call: boolean }>;
}

/** The LiveCall the kit's pop-up functions read. A business that did not answer keeps its last known match as a record
 *  without items (and is listed as unreachable), so the caller is still shown as known there. A business staff filed an
 *  unknown caller under (0018) counts as a match without a record, so its scripts open first. */
export function buildLiveCall(row: PopupRow, brands: readonly Brand[], live: Match): LiveCall {
  const have = new Set(live.records.map((r) => r.brand));
  const kept = row.matches.filter((m) => !have.has(m.business) && ((m.source !== 'staff' && live.unreachable.includes(m.business)) || m.source === 'staff'))
    .map((m): BusinessRecord => ({ brand: m.business, customerId: m.customer_id ?? '', name: '', items: [] }));
  const match = kept.length ? routeCaller([...live.records, ...kept], brands, live.unreachable) : live;
  if (!match.records.some((r) => r.name.trim()) && row.thread.name && match.records[0]) match.records[0] = { ...match.records[0], name: row.thread.name };
  const notes: PersonNote[] = row.notes.map((n) => ({ id: String(n.id), brand: n.business, body: n.text, at: n.at, author: n.author, from_call: n.from_call }));
  const e = row.event;
  return {
    id: e.id, thread_id: row.thread.id, number: row.thread.number, display: row.thread.number, at: e.at,
    answered_at: e.answered_at, ended_at: e.ended_at, missed: e.status === 'missed', live: e.status === 'ringing' || e.status === 'answered',
    match, past: { calls: Number(row.past.calls ?? 0), texts: Number(row.past.texts ?? 0), lastAt: row.past.last_at }, notes
  };
}
