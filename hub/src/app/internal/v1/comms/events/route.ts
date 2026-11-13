import { call, json } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// The phone gateway (spec section 9: the provider's webhooks arrive at the hub, are signature-checked there, and are
// passed here signed with key id hub-comms) records each call and text on the shared line. The brand is decided in
// SQL (0007). No message body is accepted.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (r.keyId !== 'hub-comms') return problem(403, 'not_gateway', 'Only the phone gateway records calls.');
  const { line, event } = r.body as { line?: string; event?: Record<string, unknown> };
  if (typeof line !== 'string' || !event || typeof event !== 'object') return problem(422, 'bad_event', 'line and event are required.');
  if ('body' in event || 'text' in event || 'transcript' in event) return problem(422, 'no_bodies', 'Message bodies are not stored in the hub.');
  return envelope(await call('comms_record', line, json(event)));
}
