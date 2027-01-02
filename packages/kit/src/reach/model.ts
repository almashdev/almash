// The order a staff alert reaches its person in: the app, WhatsApp, a text (or the app, then email). No business in here.
export type ReachWait = 'urgent' | 'normal' | 'slow';
export interface ReachSettingsData {
  is_on: boolean; after_app: 'phone' | 'email'; urgent_min: number; normal_min: number; slow_min: number; per_day: number; stale_hours: number;
  kinds: Array<{ code: string; wait: ReachWait; /** what the message says; the alert's own title never leaves the app */ line: string }>;
  week: { app: number; whatsapp: number; text: number; email: number; failed: number };
}
export const minutes = (n: number): string => (n === 0 ? 'at once' : n === 60 ? 'after an hour' : `after ${n} ${n === 1 ? 'minute' : 'minutes'}`);
/** The one sentence on the card. */
export function reachWords(s: Pick<ReachSettingsData, 'is_on' | 'after_app' | 'kinds'>): string {
  const next = s.after_app === 'email' ? 'an email' : 'WhatsApp, and a text when WhatsApp does not arrive';
  if (!s.is_on) return 'Off. Alerts stay in the app and on the website.';
  if (!s.kinds.length) return 'On, but no alert is chosen yet, so every alert stays in the app.';
  return `An alert nobody opened in the app is followed by ${next}.`;
}
/** What the form sends to app.reach_set. kind:<code> is '' (stays in the app) or a wait. */
export function reachForm(fd: FormData): Record<string, unknown> {
  const kinds = [...fd.entries()].filter(([k, v]) => k.startsWith('kind:') && ['urgent', 'normal', 'slow'].includes(String(v))).map(([k, v]) => ({ code: k.slice(5), wait: String(v) }));
  const out: Record<string, unknown> = { is_on: fd.get('is_on') === 'on', kinds };
  for (const k of ['urgent_min', 'normal_min', 'slow_min', 'per_day']) { const v = String(fd.get(k) ?? ''); if (/^\d{1,3}$/.test(v)) out[k] = Number(v); }
  return out;
}
