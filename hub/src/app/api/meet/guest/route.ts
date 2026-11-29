import { NextResponse } from 'next/server';
import { guestJoin, ticket } from '@/lib/server/meet';

// A candidate's ticket from their emailed link (no staff account): only while the link is open.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof b?.token === 'string' ? b.token : '';
  const g = await guestJoin(token);
  if (!g.ok) return NextResponse.json({ error: g.error ?? 'This link is not valid.' }, { status: 403 });
  if (!g.open) return NextResponse.json({ error: 'The call opens 15 minutes before your interview.' }, { status: 409 });
  return NextResponse.json(ticket(g), { headers: { 'cache-control': 'no-store' } });
}
