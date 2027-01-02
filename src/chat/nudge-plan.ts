// The chat speaks first (REQ-145; reference platform REQ-1501): up to four lines in a visit, each about the page. Pure, so it is unit tested.

/** Never in a portal or while somebody signs in, books, pays or signs. */
const NEVER = /^\/(account|admin|staff|owner|partner|supplier|portal|sign|sign-in|sign-up|login|register|auth|sso|book|booking|cart|checkout|pay|payment|order|offer|quote|app|unsubscribe|subcontractor|shop|host|lister|investor|invoice|tip|po|q|my-request|claim|document|reset-password|update-password|create-account|verify-email|break-glass|review|refer|answer|sizes|notifications|fleet|link-expired)(\/|$)|\/(book|checkout|pay|payment|sign|portal)(\/|$)/;
export const nudgeAllowed = (path: string): boolean => !NEVER.test(path);

/** What this visit has seen (kept for the browser tab). `done`: No thanks, or the visitor opened the chat. */
export interface NudgeVisit { start: number; n: number; last: number; done?: boolean }
export const NUDGES = 4;
/** The first after 45 seconds, then 2, 4 and 6 minutes after the one before. */
const GAPS = [45, 120, 240, 360].map((s) => s * 1000);
/** How long until the next line (ms from now); null: none any more in this visit. */
export function nudgeWait(v: NudgeVisit, now: number): number | null {
  if (v.done || v.n >= NUDGES) return null;
  return Math.max(0, (v.n ? v.last : v.start) + GAPS[v.n]! - now);
}

/** Would a bubble in this place lie over one of these (a field, the button that sends a form)? A box without a size is not on the page. */
export type NudgeBox = { left: number; top: number; right: number; bottom: number };
export const nudgeCovers = (bubble: NudgeBox, others: readonly NudgeBox[]): boolean =>
  others.some((o) => o.right > o.left && o.bottom > o.top && o.left < bubble.right && o.right > bubble.left && o.top < bubble.bottom && o.bottom > bubble.top);

/** A link or button that looks like one: of a button's height, not a whole card, with its own colour or a border. */
export const nudgeButton = (h: number, background: string, border: number): boolean =>
  h >= 40 && h <= 80 && (border > 0 || !/^(transparent|rgba\(.*, 0\)|.*\/ 0\))$/.test(background));
