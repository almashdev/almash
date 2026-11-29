import { NextResponse } from 'next/server';
import { call } from '@/server/db';
import { currentStaff } from '@/server/session';
import { guideMeBody } from '@kit/guide-me/server.ts';

// Guide me (0019; kit guide-me) for the signed-in staff member: GET the preference and the run to resume; POST pref,
// start, step and end (kit guide-me/server.ts says the shapes).
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'no-store' };
export async function GET() {
  const st = await currentStaff();
  if (!st) return NextResponse.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  const s = { staff_id: st.session.staff_id };
  return NextResponse.json((await call('guide_me_state', 'staff', s.staff_id).catch(() => null)) ?? { on: false, run: null }, { headers: H });
}
export async function POST(req: Request) {
  const st = await currentStaff();
  if (!st) return NextResponse.json({ error: 'Sign in again.' }, { status: 401, headers: H });
  const s = { staff_id: st.session.staff_id };
  const p = guideMeBody(await req.json().catch(() => null));
  if (!p) return NextResponse.json({ error: 'Unknown operation' }, { status: 400, headers: H });
  const r = await call('guide_me_do', 'staff', s.staff_id, p).catch(() => null);
  return r ? NextResponse.json(r, { headers: H }) : NextResponse.json({ ok: false }, { status: 400, headers: H });
}
