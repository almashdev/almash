'use client';
// The portal's confirmation line: after an action that closes its dialog, a short line in plain words says what happened
// ("Refund sent."). Shown in the one notification pill (ui/pill.ts, Almash REQ-095), for about four seconds.
import { showPill } from './pill.ts';
export function toast(msg: string, tone: 'ok' | 'error' = 'ok', ms = 4200) {
  // only inside a portal frame (the shell marks itself with data-testid="admin-nav")
  if (typeof document === 'undefined' || !msg || !document.querySelector('[data-testid="admin-nav"]')) return;
  showPill({ message: msg, tone, ms });
}
