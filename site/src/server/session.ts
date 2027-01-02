import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect, unstable_rethrow } from 'next/navigation';
import { applyCheck, cookieName, open, seal, standing, SESSION_LIFETIME_S, type CheckReply, type StaffSession } from '@kit/sso/session.ts';
import { call, dbMessage } from './db';
import { env } from './env';
import { hubPost } from './hub';

// The staff session after hub sign-in (hub spec 6.5). Staff have no password here: the hub signs them in, this site
// keeps a signed cookie for 12 hours, asks the hub every 5 minutes whether the person is still active, and checks its
// own revoked list on every request.
export const SLUG = 'almash';
export const ROLES = ['admin', 'staff'] as const;
export const sessionCookie = () => cookieName(SLUG);

export interface Staff { session: StaffSession; grace: boolean }

/** The signed-in staff member, or null. Cached for the request. Never writes cookies (pages cannot). */
export const currentStaff = cache(async (): Promise<Staff | null> => {
  const jar = await cookies();
  const s = await open(jar.get(sessionCookie())?.value, env.sessionSecret()).catch(() => null);
  if (!s) return null;
  const revoked = await call<boolean>('staff_session_ended', s.sid, s.staff_id, new Date((s.exp - SESSION_LIFETIME_S) * 1000).toISOString()).catch(() => false);
  let st = standing(s, revoked);
  if (st.state === 'check') {
    const r = await hubPost<CheckReply>('/internal/v1/sso/check', { sid: s.sid, biz: SLUG });
    if (r.ok) {
      const next = applyCheck(s, r.data);
      if (!next) { await call('session_revoke', s.sid, 'hub_inactive').catch(() => undefined); return null; }
      checked.set(s.sid, next);
      return { session: next, grace: false };
    }
    st = standing(s, false, undefined, false);
  }
  if (st.state === 'ended') return null;
  return { session: checked.get(s.sid) ?? s, grace: st.state === 'grace' };
});
// the latest hub check per session, so a page render does not ask the hub again before the cookie is rewritten at the next action
const checked = new Map<string, StaffSession>();

export async function requireStaff(next = '/staff'): Promise<Staff> {
  const s = await currentStaff();
  if (!s) redirect(`/sso/start?next=${encodeURIComponent(next)}`);
  return s;
}

/** A sealed cookie value for a fresh or refreshed session. */
export const sealSession = (s: StaffSession) => seal(s, env.sessionSecret());
export { SESSION_LIFETIME_S };

export type DoorCall = 'staff_read' | 'staff_do' | 'admin_read' | 'admin_do';
/** One call through the staff door: the database checks the person and the role, and audits every write. */
export async function door<T = unknown>(s: Staff, kind: DoorCall, name: string, p: Record<string, unknown> = {}): Promise<T> {
  try { return await call<T>('door', s.session.staff_id, s.session.aal, kind, name, p); }
  catch (e) {
    // switched off here since the session began: back to sign-in, where the hub decides
    if ((e as { code?: string }).code === '42501' && /do not have access/.test((e as Error).message)) redirect('/sso-refused?why=unknown_role');
    throw e;
  }
}
export async function tryDoor<T = unknown>(s: Staff, kind: DoorCall, name: string, p: Record<string, unknown> = {}): Promise<{ ok: true; data: T } | { ok: false; message: string }> {
  try { return { ok: true, data: await door<T>(s, kind, name, p) }; } catch (e) { unstable_rethrow(e); return { ok: false, message: dbMessage(e) }; }
}
