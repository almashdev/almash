import { NextResponse } from 'next/server';
import { dbMessage } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';
import { joinAs, staffJoin, ticket } from '@/lib/server/meet';

// The ticket for a signed-in staff member: the database checks the room and the time, then the token is minted.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  const as = joinAs(await req.json().catch(() => null));
  if (!as) return NextResponse.json({ error: 'That room is not known.' }, { status: 400 });
  try {
    const j = await staffJoin(s.staff_id, as);
    if (!j.in_site) return NextResponse.json({ error: 'This meeting uses the outside call link.' }, { status: 409 });
    return NextResponse.json(ticket(j), { headers: { 'cache-control': 'no-store' } });
  } catch (e) { return NextResponse.json({ error: dbMessage(e) }, { status: 403 }); }
}
