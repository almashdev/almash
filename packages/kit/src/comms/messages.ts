import { type Brand } from './brand.ts';

// Texts on the shared line. One thread is one phone number AND one brand: the same person texting two brands has two
// threads, each with its own signature, opt-out state and notes. The shared inbox shows a brand tag on every thread and
// can be filtered by brand; unread counts are per brand so a salesperson who works one brand sees only theirs.

export interface Thread { id: string; phone: string; brand: string | null; lastAt: number; unread: number; optedOut: boolean }
export interface Msg { id: string; brand: string | null; direction: 'in' | 'out'; at: number; body: string }

export const STOP_WORDS = ['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit'];
export const START_WORDS = ['start', 'unstop', 'yes'];
/** CTIA keywords: the whole message, any case. START (not YES, which is an answer) lifts a stop. */
export const isStop = (body: string): boolean => STOP_WORDS.includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));
export const isStart = (body: string): boolean => ['start', 'unstop'].includes(body.trim().toLowerCase().replace(/[.!]+$/, ''));

/** A STOP applies to the brand the person was replying to (the thread's brand). Other brands' threads are unaffected. */
export function applyKeyword(threads: readonly Thread[], phone: string, brand: string | null, body: string): Thread[] {
  const flip = isStop(body) ? true : isStart(body) ? false : null;
  if (flip === null) return [...threads];
  return threads.map((t) => (t.phone === phone && t.brand === brand ? { ...t, optedOut: flip } : t));
}

/** The text with the brand's signature; marketing also carries that brand's opt-out line. Transactional texts to an opted-out thread still must not send. */
export function composeText(brand: Brand, body: string, kind: 'transactional' | 'marketing'): string {
  const parts = [body.trim(), `- ${brand.signature}`];
  if (kind === 'marketing') parts.push(brand.optOutLine);
  return parts.join('\n');
}
export function maySend(thread: Pick<Thread, 'optedOut'> | null, kind: 'transactional' | 'marketing', marketingConsent: boolean): { ok: true } | { ok: false; reason: 'opted_out' | 'no_consent' } {
  if (thread?.optedOut) return { ok: false, reason: 'opted_out' };
  if (kind === 'marketing' && !marketingConsent) return { ok: false, reason: 'no_consent' };
  return { ok: true };
}

export function inbox(threads: readonly Thread[], brand: string | 'all' | 'untagged' = 'all'): Thread[] {
  return threads.filter((t) => (brand === 'all' ? true : brand === 'untagged' ? t.brand === null : t.brand === brand)).sort((a, b) => b.lastAt - a.lastAt);
}
export function unreadByBrand(threads: readonly Thread[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const t of threads) out[t.brand ?? 'untagged'] = (out[t.brand ?? 'untagged'] ?? 0) + t.unread;
  return out;
}
