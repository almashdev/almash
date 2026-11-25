import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';
import { guideMeBody } from '../../../../../packages/kit/src/guide-me/server.ts';

// Guide me (0016; kit guide-me) for the signed-in staff member: GET the preference and the run to resume; POST pref,
// start, step and end (kit guide-me/server.ts says the shapes).
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
export async function GET() {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  return NextResponse.json((await call('guide_me_state', 'staff', s.staff_id).catch(() => null)) ?? { on: false, run: null }, { headers: H });
}
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  const p = guideMeBody(await req.json().catch(() => null));
  if (!p) return NextResponse.json({ error: 'Unknown operation' }, { status: 400, headers: H });
  const r = await call('guide_me_do', 'staff', s.staff_id, p).catch(() => null);
  return r ? NextResponse.json(r, { headers: H }) : NextResponse.json({ ok: false }, { status: 400, headers: H });
}
