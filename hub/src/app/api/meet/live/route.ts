import { NextResponse } from 'next/server';
import { call, dbMessage } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';

// An Admin's live attendance list: who is in now, who left, who has not joined.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
  const room = new URL(req.url).searchParams.get('room') ?? '';
  if (!/^hub-(meeting|interview)-[a-z0-9-]{4,60}$/.test(room)) return NextResponse.json({ error: 'bad room' }, { status: 400 });
  try { return NextResponse.json(await call('meet_live', s.staff_id, room), { headers: { 'cache-control': 'no-store' } }); }
  catch (e) { return NextResponse.json({ error: dbMessage(e) }, { status: 403 }); }
}
