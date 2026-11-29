import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';

// The nav counts (0015 app.portal_badges), polled every 30 seconds by the nav and after each decision, so they stay true.
export const dynamic = 'force-dynamic';
export async function GET() {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: { code: 'unauthorized', message: 'Sign in again.' } }, { status: 401 });
  const b = await call<Record<string, number>>('portal_badges', s.staff_id);
  return NextResponse.json(b, { headers: { 'cache-control': 'no-store' } });
}
