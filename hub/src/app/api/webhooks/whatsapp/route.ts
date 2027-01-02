import { after, NextResponse } from 'next/server';
import { readWhatsapp, verifyWhatsapp } from '../../../../../../packages/kit/src/comms/whatsapp.ts';
import { waPublicKey } from '@/lib/server/send-text';
import { waAnswer, waMessage, waStatus, whatsappMinute } from '@/lib/server/whatsapp';

// WhatsApp on the shared line (0068): what people write there, what one of us answers on the phone, and what became of ours. Verified on the raw
// body before anything is read; no key on the server: refused. Everything is stored before the 200: a database failure answers 500 and the provider
// delivers it again.
export const dynamic = 'force-dynamic';
const no = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status });
const later = (what: Promise<void>) => what.catch((e) => console.error('[hub] WhatsApp follow-up failed', (e as Error).message));
export async function POST(req: Request) {
  const key = waPublicKey();
  if (!key) return no(503, 'not_connected', 'WhatsApp is not connected.');
  const raw = await req.text();
  if (raw.length > 256_000) return no(413, 'too_large', 'Too large.');
  if (!(await verifyWhatsapp(raw, req.headers.get('telnyx-signature-ed25519'), req.headers.get('telnyx-timestamp'), key))) return NextResponse.json({ error: { code: 'bad_signature', message: 'Not signed by the provider.' } }, { status: 401 });
  let d: ReturnType<typeof readWhatsapp>;
  try { d = readWhatsapp(JSON.parse(raw)); } catch { return no(400, 'bad_json', 'Not JSON.'); }
  try {
    if (d?.message) { const c = await waMessage(d.ours, d.message); if (c.ask || c.reply) after(() => later(waAnswer(c))); }
    else if (d?.status) { const s = await waStatus(d.status, new URL(req.url).searchParams.get('m')); if (s.failed) after(() => later(whatsappMinute())); }
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error('[hub] WhatsApp webhook failed', (e as Error).message);
    return no(500, 'failed', 'Processing failed.');
  }
}
