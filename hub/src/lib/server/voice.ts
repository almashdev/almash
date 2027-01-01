import 'server-only';
import { call, json } from '../db/repo.ts';
import { env } from './env.ts';
import { acceptTwiml, LEG_SECONDS, nextStep, phoneLegTwiml, screenTwiml } from '../phone/person-call.ts';
import { TWILIO_API, bridgeTwiml, callToken, dialOutcome, hangupTwiml, identityUser, noAnswerTwiml, ringBrowsersTwiml, signedUrlCandidates, staffIdentity, toE164,
  twilioReady, verifyCallToken, verifyTwilioSignature, voiceAccessToken } from '../../../../packages/kit/src/voice/twilio.ts';

// Calls in the browser on the shared line (0011; ported from the reference platform's src/server/twilio-call.ts, release 44,
// through kit voice 0.1.4). Staff place and take calls in the hub portal with the shared line's number as caller ID. The
// database decides who may call and keeps every call on the number's one thread. A call to one person (0055) rings their
// portal, then the phone on their account; every other call never rings a staff member's own number. Nothing is recorded.

function cfg() {
  const t = (v: string | undefined) => v?.trim() || undefined;
  const callerRaw = t(process.env.TWILIO_CALLER_ID);
  return { accountSid: t(process.env.TWILIO_ACCOUNT_SID), apiKey: t(process.env.TWILIO_API_KEY), apiSecret: t(process.env.TWILIO_API_SECRET),
    authToken: t(process.env.TWILIO_AUTH_TOKEN), appSid: t(process.env.TWILIO_TWIML_APP_SID), callerId: callerRaw ? (toE164(callerRaw) ?? callerRaw) : undefined,
    base: env.publicUrl() };
}
type Cfg = ReturnType<typeof cfg>;
const ourCallerId = (c: Cfg, fromDb: string | null | undefined) => c.callerId || toE164(fromDb) || null;
const basic = (c: Cfg) => `Basic ${Buffer.from(`${c.apiKey}:${c.apiSecret}`).toString('base64')}`;
const words = (e: unknown) => (e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '').slice(0, 200) : 'Not permitted');
const xmlResponse = (body: string, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/xml; charset=utf-8', 'cache-control': 'no-store' } });

export interface VoiceSettings { calls: boolean; seconds: number; forward_to: string | null; message: string | null; caller_id: string | null }
export async function voiceSettings(): Promise<VoiceSettings> {
  return (await call<VoiceSettings | null>('voice_settings').catch(() => null)) ?? { calls: false, seconds: 25, forward_to: null, message: null, caller_id: null };
}

const APP_NAME = 'Almash shared line browser calls';
let appCache: { sid: string; at: number } | null = null;

/** The TwiML App browser calls go through: TWILIO_TWIML_APP_SID, or the app of that name, made or pointed at our client
 *  webhook when needed (one look-up every 6 hours). The shared number itself is never re-pointed here: incoming calls
 *  reach the browsers only when the owner points its voice at /api/webhooks/twilio/incoming. */
async function twimlApp(c: Cfg): Promise<string | null> {
  if (c.appSid) return c.appSid;
  if (appCache && Date.now() - appCache.at < 6 * 3600_000) return appCache.sid;
  const auth = { authorization: basic(c) };
  const acct = `${TWILIO_API}/Accounts/${encodeURIComponent(c.accountSid!)}`;
  const voiceUrl = `${c.base}/api/webhooks/twilio/client`;
  try {
    const list = (await (await fetch(`${acct}/Applications.json?FriendlyName=${encodeURIComponent(APP_NAME)}`, { headers: auth, signal: AbortSignal.timeout(8_000) })).json()) as { applications?: Array<{ sid: string; voice_url: string | null }> };
    let app = list.applications?.[0] ?? null;
    if (!app || app.voice_url !== voiceUrl) {
      const f = new URLSearchParams({ FriendlyName: APP_NAME, VoiceUrl: voiceUrl, VoiceMethod: 'POST' });
      const res = await fetch(app ? `${acct}/Applications/${encodeURIComponent(app.sid)}.json` : `${acct}/Applications.json`, { method: 'POST', body: f, headers: { ...auth, 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(8_000) });
      const j = (await res.json().catch(() => ({}))) as { sid?: string };
      if (!res.ok || !j.sid) return null;
      app = { sid: j.sid, voice_url: voiceUrl };
    }
    appCache = { sid: app.sid, at: Date.now() };
    return app.sid;
  } catch { return null; }
}

export type TokenResult = { ok: true; token: string; ring: boolean; ttl: number } | { ok: false; message: string };

/** A Voice SDK token (an hour; the browser renews it). The database checks the person and marks them online. */
export async function voiceToken(staffId: string): Promise<TokenResult> {
  const c = cfg();
  const r = twilioReady(c);
  if (!r.ready) return { ok: false, message: r.why };
  let p: { calls?: boolean; ring?: boolean; message?: string } | null;
  try { p = await call('voice_presence', staffId, true); } catch (e) { return { ok: false, message: words(e) }; }
  if (!p?.calls) return { ok: false, message: p?.message ?? 'Calls in the browser are off.' };
  const app = await twimlApp(c);
  if (!app) return { ok: false, message: 'The phone service did not accept the API key (Twilio). Ask the owner to check the Twilio account.' };
  const ttl = 3600;
  return { ok: true, ring: !!p.ring, ttl, token: await voiceAccessToken({ accountSid: c.accountSid!, apiKey: c.apiKey!, apiSecret: c.apiSecret!, appSid: app, identity: staffIdentity(staffId), ring: !!p.ring, ttlSeconds: ttl }) };
}

export async function voicePresence(staffId: string, online: boolean): Promise<{ ok: boolean }> {
  try { await call('voice_presence', staffId, online); return { ok: true }; } catch { return { ok: false }; }
}

export type BrowserStart = { ok: true; id: string; t: string; who: string } | { ok: false; message: string };
/** A call from the browser (a number on the hub, or a business's intent): the browser gets only the id and our token. */
export async function startBrowserCall(staffId: string, p: { number?: string | null; intent?: string | null; name?: string | null }): Promise<BrowserStart> {
  const c = cfg();
  const r = twilioReady(c);
  if (!r.ready) return { ok: false, message: r.why };
  const number = p.number ? toE164(p.number) : null;
  if (!p.intent && !number) return { ok: false, message: 'That phone number does not look right.' };
  try {
    const x = await call<{ id: string; who: string }>('voice_call_start', staffId, json({ number, intent: p.intent ?? null, name: p.name ?? null }));
    return { ok: true, id: x.id, t: await callToken(c.apiSecret!, x.id), who: x.who };
  } catch (e) { return { ok: false, message: words(e) }; }
}

/** Twilio's signature against the hub's own address (and the host the request came to). Fail closed. */
async function signed(req: Request, params: Record<string, string>): Promise<boolean> {
  const c = cfg();
  const sig = req.headers.get('x-twilio-signature');
  if (!c.authToken || !sig) return false;
  for (const url of signedUrlCandidates(c.base, req.url, req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) {
    if (await verifyTwilioSignature(c.authToken, url, params, sig)) return true;
  }
  return false;
}
async function formOf(req: Request): Promise<Record<string, string> | null> {
  const raw = await req.text();
  if (raw.length > 20_000) return null;
  return Object.fromEntries(new URLSearchParams(raw));
}

/** The TwiML App's Voice URL: a browser placed a call. Signature, our token, and the browser is the person who started it. */
export async function clientWebhook(req: Request): Promise<Response> {
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  const c = cfg();
  const id = params.call ?? null;
  const staff = identityUser(params.From ?? params.Caller);
  if (!staff || !id || !(await verifyCallToken(c.apiSecret, id, params.t ?? null))) return xmlResponse(hangupTwiml('This call can no longer be connected.'));
  const x = await call<{ to: string; caller_id: string | null } | null>('voice_call_get', id, staff).catch(() => null);
  const callerId = ourCallerId(c, x?.caller_id);
  if (!x?.to || !callerId) return xmlResponse(hangupTwiml('This call can no longer be connected.'));
  await call('voice_call_event', id, json({ kind: 'connected', call_sid: params.CallSid ?? null })).catch(() => null);
  const q = `id=${encodeURIComponent(id)}&t=${await callToken(c.apiSecret!, id)}`;
  return xmlResponse(bridgeTwiml({ to: x.to, callerId, actionUrl: `${c.base}/api/webhooks/twilio/dial?${q}` }));
}

/** The person's leg ended (the Dial's action): its status and length, on the number's thread. */
export async function dialWebhook(req: Request): Promise<Response> {
  const c = cfg();
  const u = new URL(req.url);
  const id = u.searchParams.get('id');
  if (!(await verifyCallToken(c.apiSecret, id, u.searchParams.get('t')))) return xmlResponse(hangupTwiml(), 403);
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  await call('voice_call_event', id!, json({ kind: 'dial', status: params.DialCallStatus ?? '', duration: params.DialCallDuration ?? '0', outcome: dialOutcome(params.DialCallStatus) })).catch(() => null);
  return xmlResponse(hangupTwiml());
}

async function logIncoming(line: string | null, params: Record<string, string>, status: 'ringing' | 'answered' | 'ended' | 'missed', extra: Record<string, unknown> = {}) {
  const sid = params.CallSid ?? '';
  const from = toE164(params.From);
  if (!line || !from || !/^CA[0-9a-f]{32}$/i.test(sid)) return;
  await call('comms_record', line, json({ ext_id: `twilio:${sid}`, channel: 'call', direction: 'in', number: from, status, at: new Date().toISOString(), ...extra })).catch(() => null);
}

/** The shared number's Voice URL, when the owner points it at the hub: the browsers online ring; nobody, the no-answer way. */
export async function incomingWebhook(req: Request): Promise<Response> {
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  const person = new URL(req.url).searchParams.get('person');
  if (person) return personStart(params, person);
  const c = cfg();
  const ring = await call<{ enabled?: boolean; ring?: Array<{ identity: string; who: string }>; seconds?: number; forward_to?: string | null; message?: string | null; caller_id?: string | null } | null>(
    'voice_ring', toE164(params.From) ?? params.From ?? null).catch(() => null);
  const line = ring?.caller_id ?? null;
  await logIncoming(line, params, 'ringing');
  if (!ring?.enabled || !ring.ring?.length) {
    await logIncoming(line, params, 'missed', { ended_at: new Date().toISOString() });
    return xmlResponse(noAnswerTwiml({ forwardTo: toE164(ring?.forward_to), callerId: ourCallerId(c, ring?.caller_id), message: ring?.message, timeoutSeconds: ring?.seconds }));
  }
  return xmlResponse(ringBrowsersTwiml({ ring: ring.ring, callerId: ourCallerId(c, ring.caller_id), actionUrl: `${c.base}/api/webhooks/twilio/ring-end`, timeoutSeconds: ring.seconds }));
}

/** The ring ended: answered in a browser, or a missed call (then the no-answer way). */
export async function ringEndWebhook(req: Request): Promise<Response> {
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  const v = await voiceSettings();
  const s = (params.DialCallStatus ?? '').toLowerCase();
  const now = new Date().toISOString();
  if (s === 'completed' || s === 'answered') {
    await logIncoming(v.caller_id, params, 'ended', { answered_at: new Date(Date.now() - 1000 * (Number(params.DialCallDuration ?? '0') || 0)).toISOString(), ended_at: now });
    return xmlResponse(hangupTwiml());
  }
  await logIncoming(v.caller_id, params, 'missed', { ended_at: now });
  return xmlResponse(noAnswerTwiml({ forwardTo: toE164(v.forward_to), callerId: ourCallerId(cfg(), v.caller_id), message: v.message, timeoutSeconds: v.seconds }));
}

// ---------------------------------------------------------------- a call to one person (0055)
interface PersonCall { ok: boolean; outcome?: string; staff_id?: string; accepted?: boolean; phone?: string | null; who?: string; seconds?: number; forward_to?: string | null; message?: string | null; caller_id?: string | null }
const personCall = (p: Record<string, unknown>) => call<PersonCall>('person_call', json(p)).catch((): PersonCall => ({ ok: false }));
const personUrl = (c: Cfg, leg: string, q: Record<string, string>) => `${c.base}/api/webhooks/twilio/${leg}?${new URLSearchParams(q)}`;
const noAnswer = (c: Cfg, r: VoiceSettings | PersonCall) => xmlResponse(noAnswerTwiml({ forwardTo: toE164(r.forward_to), callerId: ourCallerId(c, r.caller_id), message: r.message, timeoutSeconds: r.seconds }));

/** /incoming?person=<staff id>: the owner points a number, or one choice of a phone menu, at this address (Staff shows it). */
async function personStart(params: Record<string, string>, staff: string): Promise<Response> {
  const c = cfg();
  const r = await personCall({ kind: 'start', call_sid: params.CallSid, staff, from: toE164(params.From) });
  if (!r.ok || !r.staff_id) {
    const v = await voiceSettings();
    await logIncoming(v.caller_id, params, 'missed', { ended_at: new Date().toISOString() });
    return noAnswer(c, v);
  }
  if (r.outcome !== 'ringing') return xmlResponse(hangupTwiml());
  await logIncoming(r.caller_id ?? null, params, 'ringing');
  return xmlResponse(ringBrowsersTwiml({ ring: [{ identity: staffIdentity(r.staff_id), who: r.who ?? 'A caller' }], callerId: ourCallerId(c, r.caller_id), actionUrl: personUrl(c, 'person-end', { leg: 'portal' }), timeoutSeconds: LEG_SECONDS }));
}

/** One of the two rings ended: their phone next, or the call is logged answered or missed. */
export async function personEndWebhook(req: Request): Promise<Response> {
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  const c = cfg();
  const leg = new URL(req.url).searchParams.get('leg') === 'phone' ? 'phone' as const : 'portal' as const;
  const sid = params.CallSid ?? '', from = toE164(params.From), now = new Date().toISOString();
  const r = await personCall({ kind: 'ring_end', call_sid: sid, leg, from, declined: params.DialCallStatus === 'busy' });
  const callerId = ourCallerId(c, r.caller_id);
  const next = nextStep({ outcome: r.outcome, leg, dialStatus: params.DialCallStatus, callStatus: params.CallStatus, accepted: r.accepted === true, phone: callerId ? r.phone ?? null : null });
  if (next === 'over') return xmlResponse(hangupTwiml());
  if (next === 'phone') return xmlResponse(phoneLegTwiml({ phone: r.phone!, callerId: callerId!, actionUrl: personUrl(c, 'person-end', { leg: 'phone' }), screenUrl: personUrl(c, 'person-screen', { sid }), ringingUrl: personUrl(c, 'person-ringing', { sid }) }));
  await personCall({ kind: 'end', call_sid: sid, leg, outcome: next });
  if (next === 'answered') {
    await logIncoming(r.caller_id ?? null, params, 'ended', { answered_at: new Date(Date.now() - 1000 * (Number(params.DialCallDuration ?? '0') || 0)).toISOString(), ended_at: now, answered_by: r.staff_id });
    return xmlResponse(hangupTwiml());
  }
  await logIncoming(r.caller_id ?? null, params, 'missed', { ended_at: now });
  return next === 'hung_up' ? xmlResponse(hangupTwiml()) : noAnswer(c, r);
}

/** The three callbacks of their phone. The caller's own call is `sid` in our address, which the signature covers. */
async function phoneLeg(req: Request, run: (sid: string, params: Record<string, string>) => Promise<string>): Promise<Response> {
  const params = await formOf(req);
  if (!params || !(await signed(req, params))) return xmlResponse(hangupTwiml(), 403);
  return xmlResponse(await run(new URL(req.url).searchParams.get('sid') ?? '', params));
}
export const personRingingWebhook = (req: Request) => phoneLeg(req, async (sid) => { await personCall({ kind: 'ringing', call_sid: sid, leg: 'phone' }); return acceptTwiml(); });
export const personScreenWebhook = (req: Request) => phoneLeg(req, async (sid) => screenTwiml(personUrl(cfg(), 'person-accept', { sid })));
export const personAcceptWebhook = (req: Request) => phoneLeg(req, async (sid, params) => {
  if (params.Digits !== '1') return hangupTwiml();
  const r = await personCall({ kind: 'accepted', call_sid: sid, leg: 'phone' });
  return r.accepted ? acceptTwiml() : hangupTwiml('The caller has hung up.');
});
