import 'server-only';
import { call, json } from '../db/repo.ts';
import { planMissedCall, type MissedCall } from '../phone/missed-reply.ts';
import { sendStaffAlerts } from './notify.ts';
import { quoSendText } from './quo-send.ts';

// Missed calls and voicemails on the shared line (0037). The database says which are due; planMissedCall reads the words in plain
// code; the database tells a person and decides whether a text may go, and to whom. Logs carry the call's id, never the number.
type Send = { id: string; from: string; to: string; body: string };

/** Every missed call that is due. One that fails is taken again later and never stops the others. */
export async function runMissedCalls(): Promise<void> {
  const due = await call<MissedCall[]>('missed_call_due', 10);
  if (!due.length) return;
  for (const c of due) {
    try {
      const { send } = await call<{ send: Send | null }>('missed_call_done', json({ id: c.id, claim: c.claim, ...planMissedCall(c) }));
      if (!send) continue;
      const r = await quoSendText(send.from, send.to, send.body);
      await call('comms_text_done', send.id, r.ok ? r.id : null, r.ok ? null : r.error);
    } catch (e) { console.error('[hub] missed call not handled', c.id, (e as Error).message); }
  }
  await sendStaffAlerts();
}
