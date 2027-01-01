import 'server-only';
import { call } from '../db/repo.ts';
import { tidyEmail } from '../../../../packages/kit/src/email/say-one.ts';
import { sesConfig, sesSend } from '../../../../packages/kit/src/email/ses.ts';
import { parseFcmAccount, sendFcm } from '../../../../packages/kit/src/push/fcm.ts';
import { icsAttachment, type IcsEvent } from '../../../../packages/kit/src/calendar/ics.ts';

// The hub's own staff mail and phone alerts, from the minute tick: the one digest per person across every business
// (0015 app.digest_queue, at the set morning and end-of-day times), the email outbox (Amazon SES only; staff mail is
// never marketing) and the phone alerts beside it (Firebase, once the store app has the person's device). Nothing is
// sent until the server env has the keys; the rows wait, and phone alerts older than a day are not sent.
type Invite = Omit<IcsEvent, 'start' | 'end' | 'exdates' | 'organizer'> & { start: string; end: string; exdates?: string[] };
type OutboxDue = { rows: Array<{ id: string; to: string; subject: string; html: string; text: string; attempts: number; invite: Invite | null }>; suppressed: string[]; ses_today: number; ses_cap: number; from: string };
type PushDue = Array<{ id: number; title: string; body: string; url: string; tokens: string[] }>;

export async function digests(): Promise<void> {
  await call('digest_queue', 'morning');
  await call('digest_queue', 'eod');
  await call('weekly_queue');   // 0035: Mondays, to the people who asked for it
}

export async function sendOutbox(env: (k: string) => string | undefined = (k) => process.env[k]): Promise<number> {
  const cfg = sesConfig(env);
  if (!cfg) return 0;
  const due = await call<OutboxDue>('outbox_due', 25);
  let sent = 0;
  for (const raw of due.rows) {
    const m = tidyEmail(raw);
    if (due.suppressed.includes(m.to)) { await call('outbox_result', m.id, { status: 'suppressed' }); continue; }
    if (due.ses_today + sent >= due.ses_cap) break;
    let attachments: ReturnType<typeof icsAttachment>[] | undefined;
    if (m.invite) {
      // 0017: a calendar invite rides on the email as its .ics (kit calendar/ics.ts); a bad one fails this row only
      try { attachments = [icsAttachment(inviteEvent(m.invite, due.from), m.invite.method === 'CANCEL' ? 'cancel.ics' : 'invite.ics')]; }
      catch (e) { await call('outbox_result', m.id, { status: 'failed', error: (e as Error).message }); continue; }
    }
    const r = await sesSend(cfg, { from: due.from, to: m.to, subject: m.subject, html: m.html, text: m.text, attachments });
    if ('id' in r) { sent++; await call('outbox_result', m.id, { status: 'sent', message_id: r.id }); }
    else if (r.kind === 'throttle' || r.kind === 'account') await call('outbox_result', m.id, { status: 'retry', error: r.error, retry_at: new Date(Date.now() + (r.kind === 'account' ? 15 : 1) * 60_000).toISOString() });
    else await call('outbox_result', m.id, { status: m.attempts >= 5 ? 'failed' : 'retry', error: r.error });
  }
  return sent;
}

/** Mail that waited too long expires, and one alert names why mail is not going out (0044). */
export const mailWatch = (): Promise<number> => call<number>('mail_watch', mailReady());
/** Whether the hub can send mail at all. */
export const mailReady = (): boolean => sesConfig((k) => process.env[k]) !== null;
/** Sends customer sign-in codes (0033): the one just asked for (`id`, right after the answer went out), or every one still
 *  waiting (the minute tick's retry). Outside the staff mail's daily cap; the database limits how many codes are made. */
export async function sendCustomerMail(id: string | null = null): Promise<number> {
  const cfg = sesConfig((k) => process.env[k]);
  if (!cfg) return 0;
  const due = await call<{ rows: Array<{ id: string; to: string; subject: string; html: string; text: string }>; from: string }>('customer_mail_take', id);
  const sent = await Promise.all(due.rows.map(async (raw) => {
    const m = tidyEmail(raw);
    const r = await sesSend(cfg, { from: due.from, to: m.to, subject: m.subject, html: m.html, text: m.text });
    await call('outbox_result', m.id, 'id' in r ? { status: 'sent', message_id: r.id } : { status: r.kind === 'email' ? 'failed' : 'retry', error: r.error, retry_at: new Date().toISOString() });
    return 'id' in r;
  }));
  return sent.filter(Boolean).length;
}

/** The stored invite as the kit's event, organized by the outbox's sender address. */
export function inviteEvent(i: Invite, from: string): IcsEvent {
  const email = /<([^>]+)>/.exec(from)?.[1] ?? from;
  return { ...i, start: new Date(i.start), end: new Date(i.end), exdates: (i.exdates ?? []).map((x) => new Date(x)), organizer: { name: 'Almash', email } };
}

/** A phone keeps one alert per tag: a digest never covers a caller who needs somebody now. */
const pushTag = (url: string) => (url === '/inbox' ? 'almash-digest' : `almash-${url}`.slice(0, 80));

const g = globalThis as unknown as { __hubStaffMail?: Promise<unknown> };
/** The waiting staff email and phone alerts, one run at a time: the minute tick and an urgent alert never send a row twice. */
export function sendStaffAlerts(): Promise<void> {
  const run = (g.__hubStaffMail ?? Promise.resolve()).catch(() => undefined).then(async () => {
    // the phone alert first, and one that fails never holds back the other
    const r = await Promise.allSettled([sendPush(), sendOutbox()]);
    const bad = r.find((x) => x.status === 'rejected');
    if (bad) throw (bad as PromiseRejectedResult).reason;
  });
  g.__hubStaffMail = run;
  return run;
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
      const o = await sendFcm({ token, payload: { title: p.title, body: p.body, url: p.url, tag: pushTag(p.url) } }, acc, { name: 'Almash', color: '#0f5bd8' });
      if (o.outcome === 'sent') any = true;
      if (o.outcome === 'gone') await call('push_device_drop', token);
    }
    await call('push_result', p.id, any ? 'sent' : 'failed');
    if (any) sent++;
  }
  return sent;
}
