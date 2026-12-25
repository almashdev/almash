import { NextResponse } from 'next/server';
import { call } from '@/lib/db/repo';
import { getSession } from '@/lib/server/session';
import { mapParts } from '@/lib/server/live-map';
import { mergeMaps } from '@/lib/live-map';
import type { Me } from '@/app/(portal)/layout';

// The shared live map's data (REQ-112): the businesses this person belongs to, or the one asked for.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const head = { headers: { 'cache-control': 'private, no-store' } };
  const s = await getSession();
  if (!s || s.aal !== 'aal2') return NextResponse.json({ error: 'Sign in again to see the map.' }, { status: 401, ...head });
  const me = await call<Me>('portal_me', s.staff_id), one = new URL(req.url).searchParams.get('business');
  return NextResponse.json(mergeMaps(await mapParts(s.sid, s.staff_id, me.businesses.filter((b) => !one || b.slug === one))), head);
}
