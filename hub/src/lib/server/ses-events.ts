import { isSnsUrl, sesEvents, verifySns } from '../../../../packages/kit/src/email/sns.ts';

// What Amazon SES reports about the hub's own email (0060, REQ-141): delivered, came back, or marked as spam. It comes through an
// SNS topic (SES_EVENTS_TOPIC_ARN, or the one the server shares: SES_SNS_TOPIC_ARN). The signature is checked on the raw body and
// only our topic is heard; without a topic the route is shut, and a notice older than an hour is refused. The topic may carry
// the mail of other sites: the database writes only the hub's own message ids (app.mail_event).
export interface MailEvent { kind: 'delivery' | 'bounce' | 'complaint'; message_id: string; at: string | null; detail?: string }
interface Deps { topicArn: string | undefined; save: (events: MailEvent[]) => Promise<unknown>; verify?: typeof verifySns; get?: typeof fetch; now?: number }

/** The events of one SES notice. No address leaves this function. */
export function mailEvents(message: string): MailEvent[] {
  let e: { eventType?: unknown; notificationType?: unknown; mail?: { messageId?: unknown }; delivery?: { timestamp?: unknown } };
  try { e = JSON.parse(message); } catch { return []; }
  const id = e?.mail?.messageId;
  if (typeof id !== 'string' || !id) return [];
  if ((e.eventType ?? e.notificationType) === 'Delivery') return [{ kind: 'delivery', message_id: id, at: typeof e.delivery?.timestamp === 'string' ? e.delivery.timestamp : null }];
  return sesEvents(message).slice(0, 1).map((x) => ({ kind: x.kind, message_id: id, at: null, detail: x.detail }));
}

export async function handleSes(raw: string, d: Deps): Promise<{ status: number; error?: string }> {
  if (!d.topicArn) return { status: 503, error: 'not configured' };
  const v = raw.length < 300_000 ? await (d.verify ?? verifySns)(raw, { topicArn: d.topicArn }) : null;
  if (!v?.ok) return { status: 403, error: 'refused' };
  const m = v.message;
  if (!((d.now ?? Date.now()) - Date.parse(String(m.Timestamp)) < 3_600_000)) return { status: 403, error: 'too old' };
  if (m.Type === 'SubscriptionConfirmation') {
    if (!isSnsUrl(m.SubscribeURL)) return { status: 403, error: 'refused' };
    const r = await (d.get ?? fetch)(m.SubscribeURL, { redirect: 'error', signal: AbortSignal.timeout(8000) });
    return r.ok ? { status: 200 } : { status: 502, error: 'not confirmed' };
  }
  const events = m.Type === 'Notification' ? mailEvents(m.Message) : [];
  if (events.length) await d.save(events);
  return { status: 200 };
}
