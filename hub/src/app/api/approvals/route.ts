import { NextResponse } from 'next/server';
import { runAction } from '@/lib/server/actions';
import { getSession } from '@/lib/server/session';

// The decisions of the approval queue. A route, not a server action, so the browser can send it with `keepalive`: a decision still
// inside its Undo time goes out when the person switches app, closes the tab or signs out. Same rules as the action (approval.bulk).
export const dynamic = 'force-dynamic';
const H = { 'cache-control': 'private, no-store' };

export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ ok: false, message: 'Your session has ended. Sign in again.' }, { status: 401, headers: H });
  const p = (await req.json().catch(() => null)) as { items?: Array<{ business: string; id: string }>; approve?: boolean; reason?: string | null } | null;
  if (!p || !Array.isArray(p.items) || !p.items.length) return NextResponse.json({ ok: false, message: 'Nothing to decide.' }, { status: 400, headers: H });
  const one = p.items.length === 1 ? p.items[0] : null;
  const r = one ? await runAction(s, 'approval.decide', { business: one.business, id: one.id, approve: p.approve, reason: p.reason ?? null })
    : await runAction(s, 'approval.bulk', { items: p.items, approve: p.approve, reason: p.reason ?? null });
  return NextResponse.json(r, { headers: H });
}
