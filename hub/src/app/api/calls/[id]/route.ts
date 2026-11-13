import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';

// One call for the pop-up: caller, brand guess, brand scripts, history and notes (app.call_popup decides visibility).
export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: { code: 'signed_out', message: 'Sign in.' } }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: { code: 'bad_id', message: 'Not found.' } }, { status: 404 });
  const p = await call('call_popup', s.staff_id, id);
  if (!p) return NextResponse.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
  return NextResponse.json({ data: p }, { headers: { 'cache-control': 'no-store' } });
}
