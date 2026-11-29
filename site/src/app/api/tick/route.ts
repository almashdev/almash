import { timingSafeEqual } from 'node:crypto';
import { env } from '@/server/env';
import { runTick } from '@/server/tick';

// The same tick on demand, for the host scheduler or a deploy check: bearer TICK_SECRET, refused without one.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const secret = env.tickSecret();
  const a = Buffer.from((req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')), w = Buffer.from(secret ?? '');
  if (!secret || a.length !== w.length || !timingSafeEqual(a, w)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const results = await runTick(new Date(), new URL(req.url).searchParams.get('all') === '1');
  return Response.json({ ok: results.every((r) => r.ok), jobs: results.map((r) => ({ name: r.name, ok: r.ok, ms: r.ms })) }, { headers: { 'cache-control': 'no-store' } });
}
