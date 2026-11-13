import { greeting, type Brand } from './brand.ts';
import type { Thread } from './messages.ts';

// The call pop-up (brand-aware). The server builds LiveCall from the phone
// provider's events and the business's own records; the pop-up shows who is calling, which BRAND they called about, that
// brand's greeting/script, and the notes for that brand. Staff can switch the brand in one tap; the choice is stored.

export type CallerKind = 'staff' | 'customer' | 'owner' | 'lead' | 'unknown';
export interface CallerNote { id: string; brand: string | null; body: string; at: string; author: string; role: string; from_call: boolean }
export interface LiveCall {
  id: string; thread_id: string; number: string; display: string; at: string; answered_at: string | null; ended_at: string | null;
  missed: boolean; live: boolean; kind: CallerKind; who: string; lead_id: string | null;
  /** The brand this call is for (null: not resolved yet) and how we know. */
  brand: string | null; brand_how: 'menu' | 'source' | 'history' | 'staff' | 'none'; brand_ambiguous: boolean; other_brands: string[];
  customer: { id: string; name: string; summary: string | null } | null;
  /** The signals: what this visitor did on the brand's site recently (level from track/signals). */
  signals?: { level: 'cold' | 'warm' | 'hot'; top: string[] } | null;
}

export const CALLER_POLL_MS = 10_000;
export const DISMISS_KEEP_MS = 2 * 60 * 60_000;
export const visibleCalls = (calls: readonly LiveCall[], dismissed: Record<string, number>): LiveCall[] => calls.filter((c) => !(c.id in dismissed)).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
export function pruneDismissed(d: Record<string, number>, now: number): Record<string, number> {
  const out: Record<string, number> = {}; for (const [k, v] of Object.entries(d)) if (typeof v === 'number' && now - v < DISMISS_KEEP_MS) out[k] = v; return out;
}
export const callerTitle = (c: LiveCall): string => (c.kind === 'unknown' ? 'Unknown caller' : c.customer?.name ?? c.who);
export function callState(c: LiveCall): string { if (c.live) return c.answered_at ? 'On the phone now' : 'Ringing now'; return c.missed ? 'Missed call' : 'Call ended'; }
export function callTimer(c: Pick<LiveCall, 'at' | 'answered_at' | 'ended_at'>, now: number): string {
  const from = Date.parse(c.answered_at ?? c.at), to = c.ended_at ? Date.parse(c.ended_at) : now;
  const s = Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, Math.floor((to - from) / 1000)) : 0;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}
export function splitCalls(shown: readonly LiveCall[], minimized: Record<string, number>): { open: LiveCall[]; chips: LiveCall[] } {
  return { open: shown.filter((c) => !(c.id in minimized)), chips: shown.filter((c) => c.id in minimized) };
}

/** The badge in the pop-up header: "Zillions Cleaning (from the menu)", "Not sure which company" when unresolved. */
export function brandBadge(c: LiveCall, brands: readonly Brand[]): { label: string; note: string | null; needsPick: boolean } {
  const b = brands.find((x) => x.id === c.brand);
  if (!b) return { label: 'Which company?', note: 'Ask, then tap the company', needsPick: true };
  const note = { menu: 'chose it in the menu', source: 'came from the website', history: 'last spoke with us about it', staff: 'set by you', none: '' }[c.brand_how];
  return { label: b.name, note: c.brand_ambiguous ? `${note}; also ${c.other_brands.length} other` : note || null, needsPick: false };
}

export function callerFirstName(c: LiveCall): string | null {
  if (c.kind === 'unknown') return null;
  const name = (c.customer?.name ?? c.who).trim();
  if (!name || !/\p{L}/u.test(name) || name === c.display) return null;
  return name.split(/\s+/)[0] ?? null;
}
export const greetingKey = (c: LiveCall): string => (!callerFirstName(c) ? 'unknown' : c.kind === 'customer' ? (c.customer?.summary ? 'customer_active' : 'customer') : c.kind);
export function greetingFor(c: LiveCall, brands: readonly Brand[], staff: string, neutral: string): string {
  return greeting(brands.find((b) => b.id === c.brand) ?? null, greetingKey(c), { staff, caller: callerFirstName(c) }, neutral);
}

/** Notes: this brand's notes in full; other brands' notes only as a count (one business's notes are not another's to read). */
export function notesFor(c: Pick<LiveCall, 'brand'>, notes: readonly CallerNote[]): { shown: CallerNote[]; hiddenOtherBrands: number } {
  const mine = notes.filter((n) => n.brand === c.brand || n.brand === null);
  return { shown: [...mine].sort((a, b) => (a.at < b.at ? 1 : -1)), hiddenOtherBrands: notes.length - mine.length };
}
export function noteProblem(body: string): string | null { const s = body.trim(); return !s ? 'Write the note' : s.length > 4000 ? 'Keep a note under 4,000 characters' : null; }

// ---------------------------------------------------------------- scripts (the call helper), per brand
export interface HelpSituation { code: string; title: string; steps: string[] }
export interface HelpFaq { code: string; q: string; a: string; keywords: string }
export interface BrandScripts { situations: HelpSituation[]; faq: HelpFaq[] }
/** The helper shows only the resolved brand's scripts; with no brand it shows the shared ones (key '*'). */
export function scriptsFor(c: Pick<LiveCall, 'brand'>, all: Record<string, BrandScripts>): BrandScripts {
  const own = c.brand ? all[c.brand] : undefined, shared = all['*'];
  return { situations: [...(own?.situations ?? []), ...(shared?.situations ?? [])], faq: [...(own?.faq ?? []), ...(shared?.faq ?? [])] };
}
export function faqSearch(faq: readonly HelpFaq[], q: string, max = 5): HelpFaq[] {
  const words = q.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  if (!words.length) return [];
  const plain = (s: string) => s.toLowerCase().replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  return faq.map((f, i) => { const title = plain(f.q), all = `${title} ${plain(f.a)} ${f.keywords.toLowerCase()}`; return { f, i, hit: words.every((w) => all.includes(w)), inTitle: words.filter((w) => title.includes(w)).length }; })
    .filter((x) => x.hit).sort((a, b) => b.inTitle - a.inTitle || a.i - b.i).slice(0, max).map((x) => x.f);
}

// ---------------------------------------------------------------- who rings, and the missed-call follow-up
export interface Agent { id: string; name: string; brands: string[]; onDuty: boolean; direct?: string }
/** Who the call rings: on-duty staff who work this brand; with no brand yet, everyone on duty (they pick it). A salesperson's own number is `direct`. */
export function ringList(brand: string | null, agents: readonly Agent[]): Agent[] {
  const duty = agents.filter((a) => a.onDuty);
  return brand ? duty.filter((a) => a.brands.includes(brand)) : duty;
}
export interface MissedInput { call: Pick<LiveCall, 'number' | 'brand' | 'missed' | 'at'>; brand: Brand | null; thread: Pick<Thread, 'optedOut'> | null; sentToday: boolean; now: number; quiet: { from: number; until: number; offsetMinutes: number } }
/** The follow-up text for a missed call: once a day per number and brand, never to an opted-out thread, never in quiet hours,
 *  signed as the brand that was called. Null when none should go (an unknown brand gets none: we cannot sign it honestly). */
export function missedCallText(i: MissedInput): string | null {
  if (!i.call.missed || !i.brand || i.thread?.optedOut || i.sentToday) return null;
  const local = new Date(i.now + i.quiet.offsetMinutes * 60_000); const h = local.getUTCHours() + local.getUTCMinutes() / 60;
  const quiet = i.quiet.from > i.quiet.until ? h >= i.quiet.from || h < i.quiet.until : h >= i.quiet.from && h < i.quiet.until;
  if (quiet) return null;
  return `Sorry we missed your call. This is ${i.brand.name}. Reply here and we will get back to you${i.brand.hoursLine ? ` (${i.brand.hoursLine})` : ''}.\n- ${i.brand.signature}`;
}
