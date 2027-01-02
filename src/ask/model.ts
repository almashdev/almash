// A question an agent asks a person, as the website and the phone app read it (app.ask_read, sql/ask.sql.tmpl). No import of a business: both draw from this one model.
import { weekdayClockTo } from '../time/clock.ts';

export interface AskOption { key: string; label: string; note?: string | null; recommended?: boolean }
export interface Ask {
  id: string; agent_name?: string | null; /** the audience, in words */ for?: string | null; who?: string | null; title: string; body?: string | null; advice?: string | null;
  options: readonly AskOption[]; allow_text?: boolean; urgent?: boolean; asked_at?: string | null; needed_by?: string | null;
  /** it only points to a To do: opened there, not answered here */ todo?: boolean;
  /** the page of the record, for this person */ url?: string | null; url_label?: string | null;
  /** it covers this person's screen; false: only listed (a question for staff, on an Admin's page) */ opens?: boolean;
  /** put off by this person until then */ off_until?: string | null;
  status?: 'open' | 'answered' | 'ended'; answered_by?: string | null; answer_text?: string | null; ended_why?: string | null; /** this person answered it */ mine?: boolean | null; /** and takes it over */ own?: boolean | null;
}
/** What app.ask_read(staff, 'list') answers. */
export interface AskList { on: boolean; questions: Ask[]; /** minutes */ later?: number[]; /** 08:00 */ morning?: string }
export interface AskCountData { on: boolean; today: number; open: number; days: Array<{ day: string; asked: number; unread: number }>; agents: Array<{ agent: string; name: string; asked: number; answer_minutes: number | null }> }
export const NO_ASK: AskList = { on: false, questions: [] };

/** A tap already on its way to the page below, or a second tap on the last answer, answers nothing. */
export const ASK_GUARD_MS = 700;
/** Signed out: how often it tries again by itself. Coming back to the page, or news, tries at once. */
export const ASK_OUT_MS = 60_000;
/** May it read now? `out`: when the server last said "sign in" (0: it did not). `woke`: the person came back to the page, or something changed. */
export const askReads = (out: number, now: number, woke: boolean): boolean => !out || woke || now - out >= ASK_OUT_MS;
/** How often a screen looks whether the person became free. */
export const ASK_LOOK_MS = 1500;

const hours = (m: number): string => (m % 60 === 0 ? `${m / 60} ${m === 60 ? 'hour' : 'hours'}` : `${m} minutes`);
/** The choices of "ask me again": what goes to the server, and the words. */
export function laterChoices(l: Pick<AskList, 'later' | 'morning'>): Array<{ in: string; label: string }> {
  const m = /^(\d\d):(\d\d)$/.exec(l.morning ?? '08:00'), h = Number(m?.[1] ?? 8), min = m?.[2] ?? '00';
  return [...(l.later ?? [30, 120]).map((x) => ({ in: String(x), label: `In ${hours(x)}` })), { in: 'morning', label: `At ${h % 12 || 12}${min === '00' ? '' : `:${min}`} ${h < 12 ? 'am' : 'pm'}` }];
}
export const askHead = (q: Ask): string => `${q.agent_name || 'An agent'} needs your answer`;
export const neededBy = (q: Ask): string | null => (q.needed_by ? `Needed by ${weekdayClockTo(q.needed_by)}` : null);
/** The question an address names: /admin/ask?q=<id>. */
export function askInAddress(search: string): string | null {
  const v = new URLSearchParams(search.includes('?') ? search.slice(search.indexOf('?')) : search).get('q');
  return v && /^[0-9a-f-]{36}$/i.test(v) ? v.toLowerCase() : null;
}
/** The page of the questions itself: nothing opens over it. */
export const isAskPage = (path: string): boolean => /\/ask\/?([?#].*)?$/.test(path);

/** What the full-screen page does now. `full` covers the screen; `bar` waits in one line (something is being typed, a call is on, or the record is
 *  open beside it); `none` when every question is settled or put off. The one on screen stays on screen while it is open: a newer one waits its
 *  turn. `hold`: somebody signs or hands something over, maybe with the customer at the screen: nothing shows until that is done. */
export type AskBusy = boolean | 'hold';
export function askView(list: readonly Ask[], now: number, s: { busy: AskBusy; aside: readonly string[]; onPage: boolean; shown?: string | null }): { mode: 'none' | 'bar' | 'full'; q: Ask | null; more: number } {
  const due = list.filter((q) => q.opens !== false && q.status !== 'answered' && q.status !== 'ended' && (!q.off_until || Date.parse(q.off_until) <= now));
  const ready = due.filter((q) => !s.aside.includes(q.id));
  const q = ready.find((x) => x.id === s.shown) ?? ready[0] ?? due[0] ?? null;
  if (!q || s.onPage || s.busy === 'hold') return { mode: 'none', q: null, more: 0 };
  return { mode: s.busy || !ready.length ? 'bar' : 'full', q, more: due.length - 1 };
}

/** What became of the question that was on screen, in one line. Null: it is still open for this person. */
export function askOutcome(list: readonly Ask[], id: string, now: number): string | null {
  const q = list.find((x) => x.id === id);
  if (!q) return 'This question is no longer needed.';
  if (q.status === 'answered') return q.mine ? (q.own ? 'It is on your To do list now.' : 'Sent. The agent gets on with it now.') : `${q.answered_by || 'Somebody else'} answered this first${q.answer_text ? `: ${q.answer_text}` : '.'}`;
  if (q.status === 'ended') return q.ended_why ? `No answer is needed any more: ${q.ended_why.charAt(0).toLowerCase()}${q.ended_why.slice(1)}.` : 'This question is no longer needed.';
  if (q.off_until && Date.parse(q.off_until) > now) return 'Put off for you. The others can still answer.';
  return null;
}
/** The words of the count line for an Admin. */
export const countWords = (c: AskCountData): string => `The agents asked ${c.today === 1 ? 'one question' : `${c.today} questions`} today${c.open ? `, ${c.open} still ${c.open === 1 ? 'waits' : 'wait'}` : ''}.`;
