import { randomToken } from '../crypto/enc.ts';
import { HUB_ISSUER, type SsoClaims } from './claims.ts';

// The business side of SSO after the assertion is verified (6.5): how a business app starts the flow, what its own
// staff session holds, and the rules that keep it honest (5-minute check, 30-minute grace when the hub is down,
// money actions need the hub and a second factor within 15 minutes). Pure, so the kit and the tests share it.

export const CHECK_EVERY_S = 300;
export const GRACE_S = 1800;
export const MONEY_SFA_S = 900;
export const SESSION_S = 12 * 3600;

/** Step 2: the state and nonce cookie, and where to send the browser. */
export function startSso(biz: string, opts: { hub?: string } = {}) {
  const state = randomToken(24); const nonce = randomToken(24);
  const url = `${opts.hub ?? HUB_ISSUER}/sso/authorize?${new URLSearchParams({ biz, state, nonce })}`;
  return { state, nonce, url };
}

/** The page to return to after sign-in: a relative path on this site only (safeNext, 10.6). */
export function safeNext(next: string | null | undefined, fallback = '/staff'): string {
  if (!next || typeof next !== 'string' || next.length > 512) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\') || /[\r\n\t]/.test(next)) return fallback;
  return next;
}

/** The business's staff session (cookie __Host-<biz>_staff, signed with its own secret). Times in seconds. */
export interface BizStaffSession {
  sid: string; staff_id: string; role: string; functions: string[]; aal: string; sfa: number; mv: number;
  /** the last successful check with the hub */
  checked_at: number;
  /** set while checks fail: when the first failure happened */
  hub_down_since: number | null;
  exp: number;
}

export function sessionFromClaims(c: SsoClaims, now: number): BizStaffSession {
  return { sid: c.sid, staff_id: c.sub, role: c.role, functions: c.functions, aal: c.aal, sfa: c.sfa, mv: c.mv, checked_at: now, hub_down_since: null, exp: now + SESSION_S };
}

export const needsCheck = (s: BizStaffSession, now: number) => now - s.checked_at >= CHECK_EVERY_S;

export type CheckAnswer = { active: boolean; role?: string; functions?: string[]; mv?: number; sfa?: number } | 'unreachable';

/** The result of POST /internal/v1/sso/check applied to the session; null means the session ends now. */
export function applyCheck(s: BizStaffSession, now: number, a: CheckAnswer, knownRoles: readonly string[]): BizStaffSession | null {
  if (now >= s.exp) return null;
  if (a === 'unreachable') {
    // 30 minutes past the last good check, then the session ends
    if (now - s.checked_at > GRACE_S) return null;
    return { ...s, hub_down_since: s.hub_down_since ?? now };
  }
  if (!a.active) return null;
  const role = a.role ?? s.role;
  if (!knownRoles.includes(role)) return null;
  const changed = a.mv !== undefined && a.mv !== s.mv;
  return { ...s, role: changed ? role : s.role, functions: changed ? (a.functions ?? []) : s.functions, mv: a.mv ?? s.mv, sfa: a.sfa ?? s.sfa, checked_at: now, hub_down_since: null };
}

export type Gate = { ok: true } | { ok: false; code: 'session_ended' | 'hub_unavailable' | 'step_up' | 'revoked'; message: string };

/**
 * Whether a call may run. `revoked`: the sid is in app.revoked_sessions (pushed by the hub). A call tagged money needs
 * the hub reachable and a second factor within 15 minutes; otherwise the business redirects to the hub's step-up.
 */
export function gate(s: BizStaffSession | null, now: number, call: { money?: boolean }, revoked = false): Gate {
  if (!s || now >= s.exp || now - s.checked_at > GRACE_S) return { ok: false, code: 'session_ended', message: 'Your session has ended. Sign in again.' };
  if (revoked) return { ok: false, code: 'revoked', message: 'Your session has ended. Sign in again.' };
  if (s.aal !== 'aal2') return { ok: false, code: 'session_ended', message: 'Sign in with your second factor.' };
  if (call.money) {
    if (s.hub_down_since !== null) return { ok: false, code: 'hub_unavailable', message: 'Sign-in service is unavailable; try again shortly' };
    if (now - s.sfa > MONEY_SFA_S) return { ok: false, code: 'step_up', message: 'Confirm with your authenticator code to continue.' };
  }
  return { ok: true };
}

/** Where a business sends the browser for a fresh second factor before a money action. */
export function stepUpUrl(biz: string, state: string, nonce: string, hub = HUB_ISSUER) {
  return `${hub}/sso/step-up?${new URLSearchParams({ biz, state, nonce })}`;
}
