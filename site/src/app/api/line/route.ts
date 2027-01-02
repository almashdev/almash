import { lineE164 } from '@/lib/line';
import { call } from '@/server/db';

// The shared phone line for a business site that reads it from here: GET /api/line -> { phone_e164: "+1..." | null }.
// Public: it is the number in the footer. Null means no number is set. When the database does not answer it is a 503,
// never null, so a business keeps the number it has.
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const s = await call<{ contact_phone?: string }>('public_settings');
    return Response.json({ phone_e164: lineE164(s.contact_phone) }, { headers: { 'cache-control': 'public, max-age=300' } });
  } catch {
    return Response.json({ error: 'The number could not be read. Try again in a minute.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
