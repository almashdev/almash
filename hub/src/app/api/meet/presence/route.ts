import { NextResponse } from 'next/server';
import { getSession } from '@/lib/server/session';
import { guestJoin, joinAs, meetEvent, staffJoin } from '@/lib/server/meet';

// The page's heartbeat: joined, seen every 30 seconds, left. The person is the signed-in one (or the link's candidate).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { event?: unknown; token?: unknown } | null;
  const event = b?.event === 'joined' || b?.event === 'seen' || b?.event === 'left' ? b.event : null;
  if (!event) return NextResponse.json({ error: 'bad event' }, { status: 400 });
  try {
    if (typeof b?.token === 'string') {
      const g = await guestJoin(b.token);
      if (!g.ok) return NextResponse.json({ error: 'gone' }, { status: 403 });
      await meetEvent(g.room, g.identity, event);
    } else {
      const s = await getSession();
      const as = joinAs(b);
      if (!s || s.aal !== 'aal2' || !as) return NextResponse.json({ error: 'Sign in again.' }, { status: 401 });
      const j = await staffJoin(s.staff_id, as);
      await meetEvent(j.room, j.identity, event);
    }
    return new NextResponse(null, { status: 204 });
  } catch { return NextResponse.json({ error: 'not in this call' }, { status: 403 }); }
}
