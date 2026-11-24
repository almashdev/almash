import 'server-only';
import { call } from '../db/repo.ts';
import { sesConfig, sesSend } from '../../../../packages/kit/src/email/ses.ts';
import { parseFcmAccount, sendFcm } from '../../../../packages/kit/src/push/fcm.ts';

// The hub's own staff mail and phone alerts, from the minute tick: the one digest per person across every business
// (0015 app.digest_queue, at the set morning and end-of-day times), the email outbox (Amazon SES only; staff mail is
// never marketing) and the phone alerts beside it (Firebase, once the store app has the person's device). Nothing is
// sent until the server env has the keys; the rows wait, and phone alerts older than a day are not sent.
type OutboxDue = { rows: Array<{ id: string; to: string; subject: string; html: string; text: string; attempts: number }>; suppressed: string[]; ses_today: number; ses_cap: number; from: string };
type PushDue = Array<{ id: number; title: string; body: string; url: string; tokens: string[] }>;

export async function digests(): Promise<void> {
  await call('digest_queue', 'morning');
  await call('digest_queue', 'eod');
}

export async function sendOutbox(env: (k: string) => string | undefined = (k) => process.env[k]): Promise<number> {
  const cfg = sesConfig(env);
  if (!cfg) return 0;
  const due = await call<OutboxDue>('outbox_due', 25);
  let sent = 0;
  for (const m of due.rows) {
    if (due.suppressed.includes(m.to)) { await call('outbox_result', m.id, { status: 'suppressed' }); continue; }
    if (due.ses_today + sent >= due.ses_cap) break;
    const r = await sesSend(cfg, { from: due.from, to: m.to, subject: m.subject, html: m.html, text: m.text });
    if ('id' in r) { sent++; await call('outbox_result', m.id, { status: 'sent', message_id: r.id }); }
    else if (r.kind === 'throttle' || r.kind === 'account') await call('outbox_result', m.id, { status: 'retry', error: r.error, retry_at: new Date(Date.now() + (r.kind === 'account' ? 15 : 1) * 60_000).toISOString() });
    else await call('outbox_result', m.id, { status: m.attempts >= 5 ? 'failed' : 'retry', error: r.error });
  }
  return sent;
}

export async function sendPush(env: (k: string) => string | undefined = (k) => process.env[k]): Promise<number> {
  const acc = parseFcmAccount(env('FCM_SERVICE_ACCOUNT'));
  if (!acc) return 0;
  const due = await call<PushDue>('push_due', 100);
  let sent = 0;
  for (const p of due) {
    if (!p.tokens.length) { await call('push_result', p.id, 'no_device'); continue; }
    let any = false;
    for (const token of p.tokens) {
      const o = await sendFcm({ token, payload: { title: p.title, body: p.body, url: p.url, tag: 'almash-digest' } }, acc);
      if (o.outcome === 'sent') any = true;
      if (o.outcome === 'gone') await call('push_device_drop', token);
    }
    await call('push_result', p.id, any ? 'sent' : 'failed');
    if (any) sent++;
  }
  return sent;
}
