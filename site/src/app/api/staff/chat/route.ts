import { NextResponse } from 'next/server';
import { staffAction } from '@kit/chat/server.ts';
import { staffDb } from '@/server/chat';
import { currentStaff } from '@/server/session';

// Live chat, the staff inbox's side (0023; kit chat): the signed-in staff member only; the database decides what they may do.
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };
export async function POST(req: Request) {
  const st = await currentStaff();
  if (!st) return NextResponse.json({ ok: false, error: 'Sign in again.' }, { status: 401, headers: H });
  if (req.headers.get('sec-fetch-site') && req.headers.get('sec-fetch-site') !== 'same-origin') return NextResponse.json({ ok: false, error: 'origin' }, { status: 403, headers: H });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false, error: 'body' }, { status: 400, headers: H });
  return NextResponse.json(await staffAction(staffDb, st.session.staff_id, body), { headers: H });
}
