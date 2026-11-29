import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';

// The pop-up's poll: calls ringing now on the shared line, for the brands this person works.
export const dynamic = 'force-dynamic';
export async function GET() {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: { code: 'signed_out', message: 'Sign in.' } }, { status: 401 });
  return NextResponse.json({ data: await call('comms_ringing', s.staff_id) }, { headers: { 'cache-control': 'no-store' } });
}
