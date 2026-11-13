import { NextResponse } from 'next/server';
import { call, json } from '@/lib/db/repo';
import { parseQuo, verifyQuo } from '../../../../../../packages/kit/src/comms/quo.ts';
import { isStart, isStop } from '../../../../../../packages/kit/src/comms/messages.ts';

// The shared line's Quo webhook (kit comms): verified on the raw body (fails closed without QUO_WEBHOOK_SECRET), one
// thread per number, no business guessed. A text's body is read only for STOP/START and its length; it is never stored.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 256_000) return NextResponse.json({ error: { code: 'too_large', message: 'Too large.' } }, { status: 413 });
  const v = verifyQuo({ secret: process.env.QUO_WEBHOOK_SECRET, header: req.headers.get('openphone-signature'), rawBody: raw });
  if (!v.ok) return NextResponse.json({ error: { code: v.reason, message: 'Signature check failed.' } }, { status: 401 });
  const e = parseQuo(raw);
  if (!e) return NextResponse.json({ ok: true, ignored: true });
  const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString());
  const event = e.kind === 'call'
    ? { ext_id: e.id, channel: 'call', direction: e.direction, number: e.number, at: iso(e.at), answered_at: iso(e.answeredAt), ended_at: iso(e.endedAt),
        status: e.phase === 'ringing' ? 'ringing' : e.phase === 'answered' ? 'answered' : e.missed ? 'missed' : 'ended' }
    : { ext_id: e.id, channel: 'text', direction: e.direction, number: e.number, at: iso(e.at), status: e.direction === 'in' ? 'received' : 'sent',
        text_length: e.body.length, keyword: e.direction === 'in' ? (isStop(e.body) ? 'stop' : isStart(e.body) ? 'start' : null) : null };
  try {
    return NextResponse.json({ ok: true, data: await call('comms_record', e.line, json(event)) });
  } catch (err) {
    if ((err as { code?: string }).code === 'P0002') return NextResponse.json({ error: { code: 'unknown_line', message: 'Unknown line.' } }, { status: 404 });
    throw err;
  }
}
