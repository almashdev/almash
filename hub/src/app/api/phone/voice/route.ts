import { NextResponse } from 'next/server';
import { getSession } from '@/lib/server/session';
import { startBrowserCall, voicePresence, voiceToken } from '@/lib/server/voice';

// The browser phone's endpoint (kit voice client): GET ?what=voice_token gives a Voice SDK token; POST voice_presence
// (online or closed) and phone_call (a number on the hub, or a business's call intent). Signed in with the second factor.
export const dynamic = 'force-dynamic';
const out = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'cache-control': 'no-store' } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function staff() { const s = await getSession(); return s && s.aal === 'aal2' ? s : null; }

export async function GET(req: Request) {
  const s = await staff();
  if (!s) return out({ ok: false, message: 'Sign in again to use the phone.' }, 401);
  if (new URL(req.url).searchParams.get('what') !== 'voice_token') return out({ ok: false, message: 'Unknown request.' }, 400);
  return out(await voiceToken(s.staff_id));
}

export async function POST(req: Request) {
  const s = await staff();
  if (!s) return out({ ok: false, message: 'Sign in again to use the phone.' }, 401);
  const b = (await req.json().catch(() => null)) as { action?: unknown; online?: unknown; number?: unknown; intent?: unknown; name?: unknown } | null;
  if (b?.action === 'voice_presence') return out(await voicePresence(s.staff_id, b.online === true));
  if (b?.action === 'phone_call') {
    const intent = typeof b.intent === 'string' && UUID.test(b.intent) ? b.intent : null;
    const number = typeof b.number === 'string' && b.number.length <= 30 ? b.number : null;
    const name = typeof b.name === 'string' ? b.name.slice(0, 80) : null;
    return out(await startBrowserCall(s.staff_id, { number, intent, name }));
  }
  return out({ ok: false, message: 'Unknown request.' }, 400);
}
