import { clientWebhook, dialWebhook, incomingWebhook, personAcceptWebhook, personEndWebhook, personRingingWebhook, personScreenWebhook, ringEndWebhook } from '@/lib/server/voice';

// Twilio's callbacks for calls in the browser (0011): client (a call placed in the browser, the TwiML App's Voice URL),
// dial (the person's leg ended), incoming (the shared number's Voice URL, when the owner points it here) and ring-end.
// A call to one person (0054): incoming?person=, then person-end, person-ringing, person-screen and person-accept.
// Every one is checked against Twilio's signature with TWILIO_AUTH_TOKEN (fail closed); dial also carries our per-call token.
export const dynamic = 'force-dynamic';
const LEGS: Record<string, (req: Request) => Promise<Response>> = { client: clientWebhook, dial: dialWebhook, incoming: incomingWebhook, 'ring-end': ringEndWebhook,
  'person-end': personEndWebhook, 'person-ringing': personRingingWebhook, 'person-screen': personScreenWebhook, 'person-accept': personAcceptWebhook };

export async function POST(req: Request, ctx: { params: Promise<{ leg: string }> }): Promise<Response> {
  const { leg } = await ctx.params;
  const run = Object.hasOwn(LEGS, leg) ? LEGS[leg] : undefined;
  if (!run) return new Response('not found', { status: 404 });
  try { return await run(req); } catch { return new Response('processing failed', { status: 500 }); }
}
