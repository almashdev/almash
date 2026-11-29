import { callBusiness } from './bizclient.ts';
import { env } from './env.ts';

// The hub's pushes to businesses (6.5, 7.4): staff/sync after any membership or status change, staff/revoke on
// suspend, end, sign-out and second-factor reset. Best effort in parallel; a business that misses a push still ends
// the session within 5 minutes at its next /sso/check. HUB_PUSH_OFF=1 blocks pushes (the Done-when test flag).
export interface StaffPayload { business: string; staff_id: string; email: string; name: string; role: string; functions: string[]; mv: number; status: 'active' | 'ended' }

export async function pushStaff(payloads: StaffPayload[], o: { revokeAll?: boolean } = {}): Promise<Array<{ business: string; ok: boolean }>> {
  if (env.pushOff()) return payloads.map((p) => ({ business: p.business, ok: false }));
  return Promise.all(payloads.map(async (p) => {
    const { business, ...body } = p;
    const a = await callBusiness(business, 'POST', '/staff/sync', { body });
    const b = o.revokeAll || p.status === 'ended' ? await callBusiness(business, 'POST', '/staff/revoke', { body: { staff_id: p.staff_id } }) : { ok: true };
    if (!a.ok || !b.ok) console.warn(`[hub] push to ${business} failed`);
    return { business, ok: a.ok && b.ok };
  }));
}

export async function pushRevoke(businesses: string[], target: { sid: string } | { staff_id: string }): Promise<void> {
  if (env.pushOff()) return;
  await Promise.all(businesses.map(async (b) => {
    const r = await callBusiness(b, 'POST', '/staff/revoke', { body: target });
    if (!r.ok) console.warn(`[hub] revoke push to ${b} failed: ${r.code}`);
  }));
}
