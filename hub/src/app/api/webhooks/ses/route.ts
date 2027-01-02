import { call } from '@/lib/db/repo';
import { handleSes } from '@/lib/server/ses-events';

// Amazon SES, through its SNS topic: was an email of the hub delivered, or did it come back (0063)? Checked on the raw body first.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const raw = await req.text();
  const r = await handleSes(raw, { topicArn: process.env.SES_EVENTS_TOPIC_ARN || process.env.SES_SNS_TOPIC_ARN, save: (events) => call('mail_event', { events }) });
  return Response.json(r.error ? { error: r.error } : { ok: true }, { status: r.status });
}
