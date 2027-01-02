import { endBefore, staffCalls } from '../../../../packages/kit/src/internal/staff-routes.ts';
import { call } from '../db/repo.ts';
import { callBusiness } from './bizclient.ts';
import { env } from './env.ts';

// What the hub tells the businesses about staff (6.5, 7.4): staff/sync after any change of a role or status, staff/revoke when somebody
// leaves, signs out or gets a new authenticator. The database writes down what each business has to hear in the same transaction as the
// change (0063); this sends it, at once after an action and every minute for what is left, until the business confirms.
// HUB_PUSH_OFF=1 sends nothing (the Done-when test flag).
export interface StaffPerson { business: string; staff_id: string; email: string; name: string; role: string; functions: string[]; mv: number; status: 'active' | 'ended' }
export interface Told { business: string; staff_id: string; sid: string | null; before: string | null; mark: string; person: StaffPerson | null }
type Answer = { ok: boolean; code?: string };

/** The calls for one row. Each is sent whatever the other answered, and the row is done when all are confirmed. No person: the owner, in
 *  a business whose list they are not on. */
export async function sendOne(t: Told, post: (path: string, body: unknown) => Promise<Answer>): Promise<string | null> {
  const calls = t.sid ? [{ path: '/staff/revoke', body: { sid: t.sid } }] : t.person ? staffCalls(t.person, { before: t.before }) : t.before ? [endBefore(t.staff_id, t.before)] : [];
  const errors: string[] = [];
  for (const c of calls) { const r = await post(c.path, c.body); if (!r.ok) errors.push(`${c.path}: ${r.code ?? 'no answer'}`); }
  return errors.length ? errors.join(', ') : null;
}

/** Sends what waits: all of one person's now, or (no person) everything due. Returns the businesses that did not confirm. */
export async function tellBusinesses(staffId: string | null = null): Promise<string[]> {
  if (env.pushOff()) return [];
  const rows = await call<Told[]>('staff_push_take', staffId);
  const missed = new Set<string>();
  await Promise.all(rows.map(async (t) => {
    const error = await sendOne(t, async (path, body) => { const r = await callBusiness(t.business, 'POST', path, { body }); return r.ok ? { ok: true } : { ok: false, code: r.code }; });
    await call('staff_push_done', t.business, t.staff_id, t.sid, t.mark, error);
    if (error) { missed.add(t.business); console.warn(`[hub] ${t.business} has not confirmed a staff change: ${error}`); }
  }));
  return [...missed].sort();
}
