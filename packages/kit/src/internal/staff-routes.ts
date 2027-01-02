import { ApiFailure, type Route } from './handler.ts';

// The hub's list of staff, kept by every business (spec 6.5, 7.4). `staffCalls` is what the hub sends, `staffRoutes` is what a
// business answers with, and the conformance test sends the one to the other, so the two cannot drift apart.

export interface HubPerson { staff_id: string; email: string | null; name: string | null; role: string | null; functions: string[]; mv: number | null; status: 'active' | 'ended' }

/** The calls for one person. Somebody who left: the sync, then the revoke of every session. A new authenticator (`before`, when it was
 *  changed): the revoke of the sessions from before it, and they stay staff. */
export function staffCalls(person: Omit<HubPerson, 'functions' | 'mv'> & { functions?: string[]; mv?: number | null }, o: { before?: string | null } = {}): StaffCall[] {
  const { staff_id, email, name, role, functions = [], mv = null, status } = person;
  const sync: StaffCall = { path: '/staff/sync', body: { staff_id, email, name, role, functions, mv, status } };
  if (status === 'ended') return [sync, { path: '/staff/revoke', body: { staff_id } }];
  return o.before ? [endBefore(staff_id, o.before), sync] : [sync];
}
export interface StaffCall { path: '/staff/sync' | '/staff/revoke'; body: Record<string, unknown> }
/** Ends the sessions of one person from before a moment. Sent again later, it never touches a newer one. */
export const endBefore = (staff_id: string, before: string): StaffCall => ({ path: '/staff/revoke', body: { staff_id, before } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (message: string) => new ApiFailure(400, 'bad_request', message);
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** One flat person (what the hub sends), a list of them, or `{ staff: [...] }`. One that cannot be read refuses the whole call: an
 *  answer of 200 always means that it was done. */
export function parseStaffSync(body: unknown): HubPerson[] {
  const list = Array.isArray(body) ? body : body && typeof body === 'object' && Array.isArray((body as { staff?: unknown }).staff) ? (body as { staff: unknown[] }).staff : [body];
  if (!list.length || list.length > 500) throw bad('Send one person, or a list of at most 500.');
  return list.map((x) => {
    const b = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    if (typeof b.staff_id !== 'string' || !UUID.test(b.staff_id)) throw bad('staff_id is required.');
    if (b.status !== 'active' && b.status !== 'ended') throw bad('status is active or ended.');
    return { staff_id: b.staff_id.toLowerCase(), email: text(b.email, 254)?.toLowerCase() ?? null, name: text(b.name, 120), role: text(b.role, 40),
      functions: Array.isArray(b.functions) ? b.functions.filter((f): f is string => typeof f === 'string').slice(0, 20) : [], mv: Number.isInteger(b.mv) ? (b.mv as number) : null, status: b.status };
  });
}

export interface StaffHooks {
  /** The `mv` kept for this person, or null. The hub counts it up with every change, so a message with a lower one is old and is skipped. */
  mv(staffId: string): Promise<number | null>;
  /** Keeps what the hub says: `mv`, and the role (mapped by the business, as at sign-in), name and email of an active person; an ended one is no longer staff (only that changes, never their email). */
  save(person: HubPerson): Promise<unknown>;
  /** Ends the sessions and app sign-ins of one person: every one, or those from before a moment. They can sign in again when the hub lets them. */
  endPerson(staffId: string, before: Date | null): Promise<unknown>;
  /** Ends one hub session. One that is not known is fine. */
  endSession(sid: string): Promise<unknown>;
}

/** `POST /staff/sync` and `POST /staff/revoke` for createInternalHandler: `routes: { ...staffRoutes({ ... }) }`. */
export function staffRoutes(h: StaffHooks): Record<'POST /staff/sync' | 'POST /staff/revoke', Route> {
  return {
    'POST /staff/sync': { async handle(c) {
      const people = parseStaffSync(c.body);
      for (const p of people) {
        const kept = await h.mv(p.staff_id);
        if (kept !== null && p.mv !== null && p.mv < kept) continue;
        await h.save(p);
        if (p.status === 'ended') await h.endPerson(p.staff_id, null);
      }
      return { data: { ok: true, people: people.length } };
    } },
    'POST /staff/revoke': { async handle(c) {
      const b = (c.body ?? {}) as { sid?: unknown; staff_id?: unknown; before?: unknown };
      const before = typeof b.before === 'string' && Number.isFinite(Date.parse(b.before)) ? new Date(b.before) : null;
      const staff = typeof b.staff_id === 'string' && UUID.test(b.staff_id) ? b.staff_id.toLowerCase() : null;
      const sid = typeof b.sid === 'string' && b.sid && b.sid.length <= 100 ? b.sid : null;
      if (!staff && !sid) throw bad('sid or staff_id is required.');
      if (staff) await h.endPerson(staff, before);
      if (sid) await h.endSession(sid);
      return { data: { ok: true } };
    } }
  };
}
