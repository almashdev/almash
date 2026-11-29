import { cleanLead } from '@kit/track/leads.ts';
import { TEMPLATES } from '@/emails/templates';
import { call, dbCode, dbMessage } from '@/server/db';
import { asQueued, render } from '@/server/email';
import { env } from '@/server/env';
import { allowedOrigin, cors, relayBrand } from '@/server/relay';
import { visitorKey } from '@/server/request';

// Kept from the existing site: brand sites post their contact and quote forms here until each has its own outbox.
// Hardened: only the brands' own origins, rate limited per address, nothing a visitor typed is logged or echoed, the
// database error never leaves the server, and the only email is the Almash-branded staff notice. The brand's own
// confirmation email now comes from the brand's own app, in its own name.
export const dynamic = 'force-dynamic';
export async function OPTIONS(req: Request) {
  return new Response(null, { status: 204, headers: cors(await allowedOrigin(req.headers.get('origin'))) });
}
export async function POST(req: Request) {
  const origin = await allowedOrigin(req.headers.get('origin'));
  const head = cors(origin);
  if (req.headers.get('origin') && !origin) return Response.json({ error: 'This site may not send forms here.' }, { status: 403 });
  const raw = await req.text();
  if (raw.length > 20_000) return Response.json({ error: 'The form is too large.' }, { status: 413, headers: head });
  let b: Record<string, unknown>; try { b = JSON.parse(raw) as Record<string, unknown>; } catch { return Response.json({ error: 'The form could not be read.' }, { status: 400, headers: head }); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return Response.json({ error: 'The form could not be read.' }, { status: 400, headers: head });
  const brand = relayBrand(b.source ?? b.brand);
  const cleaned = cleanLead({ name: b.name, email: b.email, phone: b.phone, message: b.message ?? b.notes, form: 'relay' });
  if (!cleaned.ok) return Response.json({ error: cleaned.message }, { status: 400, headers: head });
  const lead = cleaned.lead;
  const staff = await render(TEMPLATES.staff_enquiry_new({ name: lead.name, topic: 'relay', brandName: brand, message: null, company: null, hasEmail: !!lead.email, hasPhone: !!lead.phone, staffUrl: `${env.origin()}/staff/enquiries` }), 'staff');
  try {
    const r = await call<{ id: string }>('enquiry_submit', { name: lead.name, email: lead.email, phone: lead.phone, message: lead.message, topic: 'relay', brand, form: 'relay', source: `relay:${brand}`,
      address_key: await visitorKey(req.headers), consent_marketing: false, emails: [asQueued(staff, 'staff_enquiry_new', 'staff')] });
    return Response.json({ success: true, id: r.id }, { headers: head });
  } catch (e) {
    const limited = dbCode(e) === '54000';
    return Response.json({ error: limited ? dbMessage(e) : 'The form could not be saved. Try again.' }, { status: limited ? 429 : 500, headers: head });
  }
}
