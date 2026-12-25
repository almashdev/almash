// What the browser's Airwallex card box needs (airwallex-browser.ts), as one opaque string: the intent, its client secret
// (60 minutes), the currency, how it is captured and whether the card is saved for later charges. Nothing secret to the
// site: Airwallex.js needs exactly this. Pure, shared by the server (airwallex.ts) and the browser.

export type CaptureMode = 'auto' | 'manual' | 'preauth';
export interface DropInToken { v: 1; env: 'prod' | 'demo'; intent: string; secret: string; currency: string; mode: CaptureMode; save: boolean; customer: string | null;
  /** How long the form can still be opened when the token was made, in milliseconds (none: not known). The time left and not the
   *  hour it ends, so a wrong clock on the person's device changes nothing. */
  left?: number }

export const dropInToken = (t: Omit<DropInToken, 'v'>): string => `awx:${btoa(JSON.stringify({ v: 1, ...t }))}`;

export function readDropInToken(s: string): DropInToken | null {
  if (!s.startsWith('awx:')) return null;
  try { const t = JSON.parse(atob(s.slice(4))) as DropInToken; return t.v === 1 && t.intent && t.secret ? t : null; } catch { return null; }
}

/** The form opened from this token is over: `seen` is when the page first had the token, on the person's own clock. */
export const dropInLapsed = (t: DropInToken, seen: number, now: number): boolean => t.left !== undefined && now - seen >= t.left;
