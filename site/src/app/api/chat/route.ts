import { NextResponse } from 'next/server';
import { visitorAction } from '@kit/chat/server.ts';
import { call } from '@/server/db';
import { visitorDeps } from '@/server/chat';
import { visitorKey } from '@/server/request';

// Live chat, the visitor's side (0023; kit chat). One JSON request a call. Rate limited by a salted address hash; the
// conversation's secret is the token the browser holds. Never cached.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
export async function POST(req: Request) {
  if (req.headers.get('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin') return NextResponse.json({ ok: false, error: 'origin' }, { status: 403, headers: H });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'body' }, { status: 400, headers: H });
  const action = String(body.action ?? '');
  const key = await visitorKey();
  const [limit, window] = action === 'send' ? [20, '10 minutes'] : action === 'open' ? [20, '1 hour'] : [240, '10 minutes'];
  if (!(await call<boolean>('rate_check', `chat:${action}:${key}`, limit, window).catch(() => false))) return NextResponse.json({ ok: false, error: 'rate' }, { status: 429, headers: H });
  return NextResponse.json(await visitorAction(await visitorDeps(), body), { headers: H });
}
