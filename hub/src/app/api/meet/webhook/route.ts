import { NextResponse } from 'next/server';
import { verifyWebhook, webhookEvent } from '../../../../../../packages/kit/src/calls/token.ts';
import { calls, meetEvent } from '@/lib/server/meet';

// The shared LiveKit's webhook (joined, left): checked on the raw body with this hub's key and secret, fails closed.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const c = calls();
  const body = await req.text();
  if (c.provider !== 'livekit' || !verifyWebhook(c.key!, c.secret!, body, req.headers.get('authorization'))) return new NextResponse(null, { status: 401 });
  let parsed: unknown = null;
  try { parsed = JSON.parse(body); } catch { return new NextResponse(null, { status: 400 }); }
  const ev = webhookEvent(parsed);
  if (ev && ev.room.startsWith('hub-')) await meetEvent(ev.room, ev.identity, ev.event, ev.at).catch(() => undefined);
  return new NextResponse(null, { status: 204 });
}
