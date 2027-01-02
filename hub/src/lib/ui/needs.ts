// "What needs me now" across every business (Today): one short list, the most pressing first, from the same copies the
// Inbox shows. Pure, so the unit test reads the order.
export interface Need { type: 'todo' | 'alert' | 'approval'; business: string; business_name: string; id: string; title: string; url: string; why: string; score: number; can_approve?: boolean; mine?: boolean }
interface Work { type: 'todo' | 'alert'; business: string; business_name: string; id: string; title: string; rank: number; due_at: string | null; url: string; at: string; mine: boolean; assignee_name: string | null; seen: boolean | null }
interface Approve { business: string; business_name: string; id: string; kind: string; title: string; url: string; raised_at: string; due_at: string | null; can_decide: boolean; money: boolean }

const H = 3_600_000;
const due = (at: string | null, now: number): [number, string | null] => {
  if (!at) return [0, null];
  const h = (Date.parse(at) - now) / H;
  if (Number.isNaN(h)) return [0, null];
  if (h < 0) return [40, h > -48 ? `${Math.max(1, Math.round(-h))} h late` : `${Math.round(-h / 24)} days late`];
  return h <= 24 ? [20, 'due today'] : [0, null];
};
const age = (at: string, now: number) => Math.min(20, Math.max(0, ((now - Date.parse(at)) / (24 * H)) * 5) || 0);
const days = (at: string, now: number) => { const h = (now - Date.parse(at)) / H; return h < 48 ? `${Math.max(1, Math.round(h))} h` : `${Math.round(h / 24)} days`; };

export function needsNow(work: Work[], approvals: Approve[], now: number, max = 8): Need[] {
  const out: Need[] = [];
  for (const w of work) {
    const [d, late] = due(w.due_at, now);
    if (w.type === 'alert' && (w.rank === 3 || w.seen)) continue;             // for information, or already seen
    if (w.type === 'todo' && w.rank === 3 && d < 40 && !w.mine) continue;     // can wait
    if (w.type === 'todo' && w.assignee_name && !w.mine) continue;            // a colleague has it
    const base = w.type === 'alert' ? (w.rank === 1 ? 110 : 45) : w.rank === 1 ? 100 : w.rank === 2 ? 50 : 20;
    out.push({ type: w.type, business: w.business, business_name: w.business_name, id: w.id, title: w.title, url: w.url, mine: w.mine,
      why: [w.type === 'alert' ? (w.rank === 1 ? 'Urgent alert' : 'Alert') : w.rank === 1 ? 'Urgent To do' : 'To do', late, w.mine ? 'yours' : null].filter(Boolean).join(', '), score: base + d + (w.mine ? 10 : 0) + age(w.at, now) });
  }
  for (const a of approvals) {
    const [d, late] = due(a.due_at, now);
    out.push({ type: 'approval', business: a.business, business_name: a.business_name, id: a.id, title: a.title, url: a.url, can_approve: a.can_decide && a.kind !== 'review_reply',
      why: [a.money ? 'Money to approve' : 'To approve', late ?? `waiting ${days(a.raised_at, now)}`].join(', '), score: 60 + d + age(a.raised_at, now) });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, max);
}

/** The line under the greeting on Today: what waits for this person, and which business has old figures. */
export function todayLead({ waiting, approvals, more, stale }: { waiting: number; approvals: number; more: boolean; stale: string[] }): string {
  const parts = [waiting > 0 ? `${waiting} ${waiting === 1 ? 'person is' : 'people are'} waiting for a reply` : null, approvals > 0 ? `${approvals} to approve` : null].filter(Boolean);
  const first = parts.length ? `${parts.join(', ')}.` : more ? 'Some work below needs you.' : 'Nothing is waiting for you.';
  return stale.length ? `${first} ${stale.length === 1 ? `${stale[0]} is` : `${stale.length} businesses are`} not updating.` : first;
}

export const openLead = (l: { status: string }) => !['won', 'lost', 'spam', 'merged'].includes(l.status);

/** The order of the Leads page. Every business scores its leads on its own scale (`heat`), so a lead is compared with the hottest open
 *  lead of its own brand: hot from 70% of it, warm from 35%. HEAT_FLOOR keeps a brand that has only cool leads from calling one hot.
 *  Open leads come hottest first, then who waits longest; open leads without a score follow, then the closed ones, newest first. */
export const HEAT_FLOOR = 60;
export function byHeat<T extends { business: string; status: string; heat?: number | null; created_at: string; last_contact_at: string | null }>(rows: readonly T[]): Array<T & { warmth: 'Hot' | 'Warm' | null }> {
  const heat = (r: T) => (openLead(r) && typeof r.heat === 'number' && Number.isFinite(r.heat) ? Math.max(0, r.heat) : null);
  const top = new Map<string, number>();
  for (const r of rows) top.set(r.business, Math.max(top.get(r.business) ?? HEAT_FLOOR, heat(r) ?? 0));
  const since = (r: T) => Date.parse(r.last_contact_at ?? r.created_at) || 0;
  return rows.map((r) => { const h = heat(r); return { r, open: openLead(r), share: h === null ? -1 : h / top.get(r.business)! }; })
    .sort((a, b) => Number(b.open) - Number(a.open) || b.share - a.share || (a.open ? since(a.r) - since(b.r) : Date.parse(b.r.created_at) - Date.parse(a.r.created_at)))
    .map(({ r, share }) => ({ ...r, warmth: share >= 0.7 ? 'Hot' : share >= 0.35 ? 'Warm' : null }));
}

/** An open lead nobody spoke to for `hours` (since the last contact, or since it came in). */
export function isCold(l: { status: string; created_at: string; last_contact_at: string | null }, hours: number, now: number): boolean {
  if (!openLead(l)) return false;
  const at = Date.parse(l.last_contact_at ?? l.created_at);
  return !Number.isNaN(at) && now - at > hours * H;
}

export function chunks<T>(xs: readonly T[], n: number): T[][] {
  return Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n));
}
