import { routeCaller, type Brand, type BusinessRecord, type Match, type OpenItem } from '../../../../packages/kit/src/comms/brand.ts';
import type { LiveCall, PersonNote } from '../../../../packages/kit/src/comms/calls.ts';
import type { FollowUp, RecentEvent } from './types.ts';

// The hub's side of the kit's call pop-up (packages/kit/src/comms, inventory 10b): the hub's own rows (app.call_popup)
// plus each business's live answer to GET /customers/lookup?phone= become one kit LiveCall. Pure, so it is unit tested.

/** What a business's lookup returns (7.3 plus the additive `items` list of open leads, jobs and bookings, and `company`).
 *  Some businesses name the list `open_items`, use their own word for an item, or answer with a list of customers: all are read. */
export interface LookupAnswer { id: string; name?: string | null; company?: string | null; items?: unknown; open_items?: unknown }

const KINDS: Readonly<Record<string, OpenItem['kind']>> = { lead: 'lead', job: 'job', booking: 'booking', order: 'job', sale: 'job', rental: 'booking' };
const words = (v: unknown, max = 120): string => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '');
/** One business's record of the caller, keeping only well-formed items, each tagged with that business. */
export function toRecord(business: string, answer: LookupAnswer | LookupAnswer[] | null | undefined): BusinessRecord | null {
  const a = Array.isArray(answer) ? answer[0] : answer;
  if (!a || typeof a.id !== 'string' || !a.id) return null;
  const list = Array.isArray(a.items) ? a.items : Array.isArray(a.open_items) ? a.open_items : [];
  const items: OpenItem[] = list.flatMap((x) => {
    const i = x as Record<string, unknown>;
    const kind = Object.hasOwn(KINDS, String(i.kind)) ? KINDS[String(i.kind)] : undefined;
    const id = words(i.id) || words(i.url);
    if (!kind || !id) return [];
    const when = i.at ?? i.created_at;
    const at = typeof when === 'number' ? when : typeof when === 'string' ? Date.parse(when) : NaN;
    return [{ kind, id, label: words(i.label) || words(i.title) || words(i.number) || id, brand: business, status: words(i.status), at: Number.isFinite(at) ? at : 0, open: i.open !== false }];
  }).slice(0, 50);
  return { brand: business, customerId: a.id, name: words(a.name), company: words(a.company) || null, items };
}

export interface PopupRow {
  event: { id: string; thread_id: string; channel: string; direction?: string; at: string; answered_at: string | null; ended_at: string | null; status: string };
  thread: { id: string; number: string; name: string | null; marketing_opt_out: boolean };
  past: { calls: number; texts: number; last_at: string | null };
  matches: Array<{ business: string; customer_id: string | null; company?: string | null; source: 'directory' | 'lookup' | 'staff' }>;
  line_businesses: string[];
  recent: RecentEvent[];
  follow_up?: FollowUp | null;
  notes: Array<{ id: number; business: string | null; at: string; text: string; author: string; from_call: boolean }>;
}

/** The LiveCall the kit's pop-up functions read. A business that did not answer keeps its last known match as a record
 *  without items (and is listed as unreachable), so the caller is still shown as known there. A business staff filed an
 *  unknown caller under (0018) counts as a match without a record, so its scripts open first. */
export function buildLiveCall(row: PopupRow, brands: readonly Brand[], live: Match): LiveCall {
  const have = new Set(live.records.map((r) => r.brand));
  const kept = row.matches.filter((m) => !have.has(m.business) && ((m.source !== 'staff' && live.unreachable.includes(m.business)) || m.source === 'staff'))
    .map((m): BusinessRecord => ({ brand: m.business, customerId: m.customer_id ?? '', name: '', company: m.company ?? null, items: [] }));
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
