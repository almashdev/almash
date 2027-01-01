import { call } from '@/lib/db/repo';
import { envelope, problem, signedJson } from '@/lib/server/internal-route';

// Faults the server itself finds (almash health, backups): one hub alert a key, cleared by the server when the fault is gone (0044).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const r = await signedJson(req);
  if (!r.ok) return r.res;
  if (r.keyId !== 'hub-jobs') return problem(403, 'forbidden', 'Only the server reports its own faults.');
  const b = r.body as { key?: unknown; kind?: unknown; message?: unknown };
  const key = typeof b.key === 'string' ? b.key.toLowerCase().replace(/[^a-z0-9_.-]/g, '-') : '';
  if (!/^[a-z0-9][a-z0-9_.-]{1,60}$/.test(key) || (b.kind !== 'fault' && b.kind !== 'clear')) return problem(422, 'bad_alert', 'key and kind (fault or clear) are required.');
  await call('server_alert', key, b.kind === 'fault', typeof b.message === 'string' ? b.message : null);
  return envelope({ ok: true });
}
