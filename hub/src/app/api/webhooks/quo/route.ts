import { after, NextResponse } from 'next/server';
import { handleQuoWebhook } from '@/lib/server/quo';
import { runMissedCalls } from '@/lib/server/missed-calls';

// The shared line's Quo webhook (0018, kit comms quo.ts): every call, text, recording, transcript, summary and voicemail.
// Verified on the raw body before anything is read (current and legacy schemes; fails closed with no secret). Quo wants a
// 2xx within 10 seconds: the work is one database call. A failure answers 500 and Quo retries the delivery.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 256_000) return NextResponse.json({ error: { code: 'too_large', message: 'Too large.' } }, { status: 413 });
  try {
    const r = await handleQuoWebhook(raw, (n) => req.headers.get(n));
    // a voicemail that needs a person is read as soon as Quo has its answer, not at the next minute tick (0037)
    if (r.call) after(() => runMissedCalls().catch((e) => console.error('[hub] missed calls failed', (e as Error).message)));
    return NextResponse.json(r.body, { status: r.status });
  } catch (err) {
    if ((err as { code?: string }).code === 'P0002') return NextResponse.json({ error: { code: 'unknown_line', message: 'Unknown line.' } }, { status: 404 });
    console.error('[hub] Quo webhook failed', (err as Error).message);
    return NextResponse.json({ error: { code: 'failed', message: 'Processing failed.' } }, { status: 500 });
  }
}
