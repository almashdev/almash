import { sesEvents, verifySns } from '@kit/email/sns.ts';
import { call } from '@/server/db';
import { env } from '@/server/env';

// Amazon SES bounces and complaints through SNS. The signature is verified on the raw body and the topic must be ours;
// anything else is refused. A bounced or complaining address gets no more mail.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const raw = await req.text();
  const topic = env.snsTopic();
  if (!topic || raw.length > 200_000) return new Response('refused', { status: 400 });
  const v = await verifySns(raw, { topicArn: topic });
  if (!v.ok) return new Response('invalid signature', { status: 400 });
  const m = v.message;
  if (m.Type === 'SubscriptionConfirmation' && typeof m.SubscribeURL === 'string' && /^https:\/\/sns\.[a-z0-9-]+\.amazonaws\.com\//.test(m.SubscribeURL)) {
    await fetch(m.SubscribeURL, { signal: AbortSignal.timeout(5000) }).catch(() => undefined);
    return new Response('ok');
  }
  for (const e of sesEvents(m.Message ?? '')) await call('email_suppress', e.email, e.kind);
  return new Response('ok');
}
