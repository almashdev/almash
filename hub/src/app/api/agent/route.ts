import { NextResponse } from 'next/server';
import { call, json } from '@/lib/db/repo';
import { SCHEMA_MARKER } from '@/lib/schema-marker';

// The role agents' runner on the office PC (0019, REQ-067): POST {op, args} with the agent's own key as a Bearer token.
// The database checks the key (only its hash is kept), the role, the training gate and the hourly cap; this route only
// carries the call. Never cached. The key is never logged.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store', 'x-almash-schema': SCHEMA_MARKER };
const OPS = new Set(['alive', 'pack', 'pass', 'next', 'thread', 'finish', 'spend']);

export async function POST(req: Request) {
  const key = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  const raw = await req.text();
  if (raw.length > 400_000) return NextResponse.json({ ok: false, error: 'Too large' }, { status: 413, headers: H });
  let body: { op?: unknown; args?: unknown };
  try { body = raw ? JSON.parse(raw) : {}; } catch { return NextResponse.json({ ok: false, error: 'Bad JSON' }, { status: 400, headers: H }); }
  if (typeof body.op !== 'string' || !OPS.has(body.op)) return NextResponse.json({ ok: false, error: 'Unknown step' }, { status: 400, headers: H });
  const out = await call<{ ok: boolean; status?: number }>('agent_op', key, body.op, json(body.args && typeof body.args === 'object' ? body.args : {})).catch(() => null);
  if (!out) return NextResponse.json({ ok: false, error: 'The hub could not answer' }, { status: 503, headers: H });
  return NextResponse.json(out, { status: out.ok ? 200 : out.status ?? 400, headers: H });
}
