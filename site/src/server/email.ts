import 'server-only';
import { CATALOGUE, type TemplateName } from '@/emails/templates';
import { renderEmail, type EmailDef, type Rendered } from '@/emails/theme';
import { FakeSender, resendSender, runOutbox, sesSender, type OutboxRow, type Senders } from '@kit/email/outbox.ts';
import { sesConfig } from '@kit/email/ses.ts';
import { call } from './db';
import { env } from './env';
import { publicSettings } from './settings';

const REASON = { transactional: 'You are getting this email because you wrote to Almash.', staff: 'You are getting this email because you are on the Almash team.', marketing: 'You are getting this email because you asked for Almash updates.' } as const;

/** A template rendered in the Almash theme with the footer from settings. */
export async function render(def: EmailDef, category: keyof typeof REASON = 'transactional', unsubscribeUrl?: string): Promise<Rendered> {
  const s = await publicSettings();
  return renderEmail(def, { origin: env.origin(), legalEntity: s.legal_entity, mailingAddress: s.mailing_address, location: s.company_location, reason: REASON[category], unsubscribeUrl });
}
/** A rendered template as the queue takes it, with the category its catalogue entry declares. */
export const asQueued = (r: Rendered, template: TemplateName, to: string) => ({ to, subject: r.subject, html: r.html, text: r.text, template, category: CATALOGUE[template].category });

interface Due { rows: Array<{ id: string; to: string; subject: string; html: string; text: string; category: OutboxRow['category']; attempts: number; unsubscribe_url: string | null; reply_to: string | null }>;
  suppressed: string[]; unsubscribed: string[]; fallback: boolean; ses_today: number; resend_today: number; ses_enabled: boolean; ses_cap: number; resend_cap: number; from: string; reply_to: string | null }

// local development and the smoke run: EMAIL_FAKE=1 records mail in memory instead of calling a provider. It works
// only while the site's own address is not https, so a live site can never swallow its mail.
const fake = new FakeSender();
function senders(): Senders {
  if (process.env.EMAIL_FAKE === '1' && !env.origin().startsWith('https://')) return { ses: fake };
  const ses = sesConfig(env.get);
  const resend = env.resendKey();
  return { ...(ses ? { ses: sesSender(ses) } : {}), ...(resend ? { resend: resendSender(resend) } : {}) };
}

/** The minute tick's email step: due rows out through SES, then the fallback, each outcome written back. */
export async function sendDue(): Promise<{ sent: number; held: number; failed: number }> {
  const due = await call<Due>('outbox_due', 50);
  if (!due.rows.length) return { sent: 0, held: 0, failed: 0 };
  const rows: OutboxRow[] = due.rows.map((r) => ({ id: r.id, to: r.to, subject: r.subject, html: r.html, text: r.text, category: r.category, attempts: r.attempts, unsubscribeUrl: r.unsubscribe_url ?? undefined, replyTo: r.reply_to ?? due.reply_to ?? undefined }));
  const outcomes = await runOutbox(rows, due.from, senders(), {
    now: Date.now(), suppressed: new Set(due.suppressed), unsubscribed: new Set(due.unsubscribed), transactionalFallback: due.fallback, sesUsedToday: due.ses_today, sesDailyCap: due.ses_cap, sesEnabled: due.ses_enabled,
    resendUsedToday: due.resend_today, resendDailyCap: due.resend_cap, quiet: { from: 21, until: 8, offsetMinutes: -300 }
  });
  let sent = 0, held = 0, failed = 0;
  for (const o of outcomes) {
    if (o.status === 'held') { held++; continue; }
    if (o.status === 'sent') { sent++; await call('outbox_result', o.id, { status: 'sent', provider: o.provider, message_id: o.messageId }); }
    else if (o.status === 'retry') await call('outbox_result', o.id, { status: 'retry', error: o.error, retry_at: new Date(o.retryAt).toISOString() });
    else if (o.status === 'failed') { failed++; await call('outbox_result', o.id, { status: 'failed', error: o.error }); }
    else await call('outbox_result', o.id, { status: 'suppressed' });
  }
  return { sent, held, failed };
}
