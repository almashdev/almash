import type { HubCallConfig } from '../comms/hub-call.ts';
import { callOffStaffMessages, sendStaffMessage, staffMessageFates, type StaffMessage } from '../comms/hub-staff.ts';

// The minute job's step: what is due goes to the hub, the answer is written down. With after_app 'email' the database queues the emails itself and
// nothing is due here, so a business with no phone line passes hub: null.
export type ReachRpc = <T>(name: 'reach_due' | 'reach_done' | 'reach_called_off' | 'reach_waiting' | 'reach_settle', args?: Record<string, unknown>) => Promise<T>;
export async function runReach(rpc: ReachRpc, hub: HubCallConfig | null, fetcher: typeof fetch = fetch): Promise<{ sent: number; failed: number }> {
  const due = await rpc<StaffMessage[]>('reach_due');
  let sent = 0;
  for (const m of due) {
    const r = hub?.base && hub.keyId && hub.secret ? await sendStaffMessage(hub, m, fetcher) : { ok: false as const, error: 'The hub connection is missing.', final: true };
    if (r.ok) sent++; else console.warn(`reach ${m.id}: ${r.error}`);
    await rpc('reach_done', { p: { id: m.id, ...r } });
  }
  if (hub?.base) { const ids = await rpc<string[] | null>('reach_called_off'); if (ids?.length) await callOffStaffMessages(hub, ids, fetcher); }
  // what became of those the hub took before: one that never arrived goes by email. A hub that does not answer is asked again, and not for ever
  const open = await rpc<string[] | null>('reach_waiting');
  if (open?.length) await rpc('reach_settle', { p: hub?.base ? await staffMessageFates(hub, open, fetcher) ?? [] : [] });
  return { sent, failed: due.length - sent };
}
