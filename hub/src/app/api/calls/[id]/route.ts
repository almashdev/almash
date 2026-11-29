import { NextResponse } from 'next/server';
import { getSession } from '@/lib/server/session';
import { popupFor } from '@/lib/server/phone';

// One call for the pop-up: the caller as one person across the businesses this person works, looked up live.
export const dynamic = 'force-dynamic';
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: { code: 'signed_out', message: 'Sign in.' } }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
  const p = await popupFor(s, id);
  if (!p) return NextResponse.json({ error: { code: 'not_found', message: 'Not found.' } }, { status: 404 });
  return NextResponse.json({ data: p }, { headers: { 'cache-control': 'no-store' } });
}
