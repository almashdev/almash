// Phone alerts in the App Store and Google Play app: Firebase Cloud Messaging, HTTP v1. One Firebase
// project sends to both platforms (Android directly, iPhone through APNs with the key the owner uploads to Firebase).
// The server signs in as the project's service account (a JWT signed RS256 with WebCrypto, exchanged for a one-hour
// access token, kept for the run) and posts one message per device. The service account JSON lives only in the
// server env file (FCM_SERVICE_ACCOUNT); never in the repository. No imports: the server and the unit tests share it.
// Ported from carmacars web/src/lib/push/fcm.ts. The one copy for every brand (REQ-078): a brand passes its name and colour.

export type FcmOutcome = { outcome: 'sent' | 'gone' | 'refused' | 'retry'; error?: string };
export interface FcmAccount { project_id: string; client_email: string; private_key: string; private_key_id?: string; token_uri: string }
/** The brand on the alert: its name when the alert has no title, its colour on Android. */
export interface FcmBrand { name: string; color: string; /** REQ-120: the alert also wakes the closed app for a moment, so its widget is read again (the app needs the remote-notification background mode, which the glance plugin adds) */ refresh?: boolean }
export interface FcmDue { token: string; urgent?: boolean; platform?: string | null; payload: { title?: unknown; body?: unknown; url?: unknown; tag?: unknown; code?: unknown } }

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const TOKEN_URI = 'https://oauth2.googleapis.com/token';

// The key is checked by its structure, not by its text markers: the armor lines are read generically, the body is
// decoded and must be an unencrypted PKCS #8 RSA key (SEQUENCE, version 0, the rsaEncryption algorithm, the key).
const RSA_ALG = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];

function pemBody(pem: string): string | null {
  const lines = pem.replace(/\\n/g, '\n').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 3) return null;
  const armor = (l: string) => /^-{5}(BEGIN|END) ([A-Z0-9 ]+)-{5}$/.exec(l);
  const head = armor(lines[0]!), tail = armor(lines[lines.length - 1]!);
  if (!head || !tail || head[1] !== 'BEGIN' || tail[1] !== 'END' || head[2] !== tail[2]) return null;
  const body = lines.slice(1, -1).join('');
  return /^[A-Za-z0-9+/]+={0,2}$/.test(body) ? body : null;
}

function derLength(d: Uint8Array, i: number): [number, number] | null {
  const b = d[i];
  if (b === undefined) return null;
  if (b < 0x80) return [b, i + 1];
  const n = b & 0x7f;
  if (n < 1 || n > 3 || i + n >= d.length) return null;
  let len = 0;
  for (let k = 1; k <= n; k++) len = len * 256 + d[i + k]!;
  return [len, i + 1 + n];
}

/** The DER bytes of an unencrypted PKCS #8 RSA private key in PEM form, or null when the text is anything else. */
function pkcs8Der(pem: string): Uint8Array<ArrayBuffer> | null {
  const body = pemBody(pem);
  if (!body) return null;
  let bin: string;
  try { bin = atob(body); } catch { return null; }
  const d = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) d[i] = bin.charCodeAt(i);
  if (d[0] !== 0x30) return null;
  const outer = derLength(d, 1);
  if (!outer || outer[1] + outer[0] !== d.length) return null;
  let i = outer[1];
  if (d[i] !== 0x02 || d[i + 1] !== 0x01 || d[i + 2] !== 0x00) return null;
  i += 3;
  for (let k = 0; k < RSA_ALG.length; k++) if (d[i + k] !== RSA_ALG[k]) return null;
  i += RSA_ALG.length;
  if (d[i] !== 0x04) return null;
  const key = derLength(d, i + 1);
  return key && key[0] > 64 && key[1] + key[0] <= d.length ? d : null;
}

function b64url(bytes: ArrayBuffer | Uint8Array | string): string {
  const u = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of u) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The service account, from its JSON (as downloaded from Firebase) or that JSON in base64. Null when unusable. */
export function parseFcmAccount(raw: string | null | undefined): FcmAccount | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  let j: Record<string, unknown>;
  try {
    j = JSON.parse(s.startsWith('{') ? s : atob(s)) as Record<string, unknown>;
  } catch { return null; }
  const str = (k: string) => (typeof j[k] === 'string' ? (j[k] as string).trim() : '');
  const acc = { project_id: str('project_id'), client_email: str('client_email'), private_key: str('private_key'), private_key_id: str('private_key_id') || undefined,
    token_uri: str('token_uri') || TOKEN_URI };
  if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(acc.project_id) || !/^[^@\s]+@[^@\s]+\.gserviceaccount\.com$/.test(acc.client_email)
    || !pkcs8Der(acc.private_key) || !/^https:\/\/[^\s]+$/.test(acc.token_uri)) return null;
  return acc;
}

function pkcs8(pem: string): Uint8Array<ArrayBuffer> {
  const der = pkcs8Der(pem);
  if (!der) throw new Error('the service account key is not an unencrypted PKCS #8 RSA key');
  return der;
}

/** The signed request for an access token (RFC 7523 JWT bearer), valid one hour. */
export async function fcmAssertion(acc: FcmAccount, now = Date.now()): Promise<string> {
  const iat = Math.floor(now / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', ...(acc.private_key_id ? { kid: acc.private_key_id } : {}) }));
  const claims = b64url(JSON.stringify({ iss: acc.client_email, scope: SCOPE, aud: acc.token_uri, iat, exp: iat + 3600 }));
  const key = await crypto.subtle.importKey('pkcs8', pkcs8(acc.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${head}.${claims}`));
  return `${head}.${claims}.${b64url(sig)}`;
}

let cached: { email: string; token: string; until: number } | null = null;

/** A one-hour access token for the FCM API, reused while it has more than a minute left. */
export async function fcmAccessToken(acc: FcmAccount, f: typeof fetch = fetch, now = Date.now()): Promise<string> {
  if (cached && cached.email === acc.client_email && cached.until > now + 60_000) return cached.token;
  const r = await f(acc.token_uri, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${await fcmAssertion(acc, now)}`,
    signal: AbortSignal.timeout(10_000)
  });
  const j = (await r.json().catch(() => null)) as { access_token?: string; expires_in?: number; error?: string } | null;
  if (!r.ok || !j?.access_token) throw new Error(`Firebase sign-in refused (${r.status}${j?.error ? ` ${j.error}` : ''})`);
  cached = { email: acc.client_email, token: j.access_token, until: now + Math.max(60, Math.min(j.expires_in ?? 3600, 3600)) * 1000 };
  return j.access_token;
}

/** Forget the access token (tests, and a run after the service account changed). */
export function resetFcmToken(): void { cached = null; refused.clear(); }

const text = (v: unknown, n: number) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n);

/** The FCM v1 message for one device: a visible alert, its page in data.url (the app opens it on a tap). */
export function fcmMessage(d: FcmDue, brand: FcmBrand): Record<string, unknown> {
  const p = d.payload ?? {};
  const tag = text(p.tag, 64);
  const data: Record<string, string> = { url: text(p.url, 500) || '/', tag, code: text(p.code, 80) };
  return {
    message: {
      token: d.token,
      notification: { title: text(p.title, 120) || brand.name, ...(text(p.body, 240) ? { body: text(p.body, 240) } : {}) },
      data,
      // user-visible alerts go at high priority on both platforms (Firebase's guidance); an urgent one also cuts through
      android: { priority: 'HIGH', ttl: d.urgent ? '3600s' : '86400s',
        notification: { channel_id: 'alerts', color: brand.color, ...(tag ? { tag } : {}), default_sound: true } },
      apns: { headers: { 'apns-priority': '10', 'apns-push-type': 'alert', ...(tag ? { 'apns-collapse-id': tag } : {}) },
        payload: { aps: { sound: 'default', ...(brand.refresh ? { 'content-available': 1 } : {}), ...(d.urgent ? { 'interruption-level': 'time-sensitive' } : {}) } } }
    }
  };
}

/** What Firebase's answer means for the device (gone removes it, refused counts, retry tries again). */
export function fcmOutcomeOf(status: number, body?: unknown): FcmOutcome {
  if (status >= 200 && status < 300) return { outcome: 'sent' };
  const e = (body as { error?: { status?: string; message?: string; details?: Array<{ errorCode?: string }> } } | null)?.error;
  const code = e?.details?.find((x) => x?.errorCode)?.errorCode ?? e?.status ?? '';
  const error = `${status} ${code}${e?.message ? `: ${e.message}` : ''}`.slice(0, 300);
  // the app was removed or its token replaced, or the token belongs to another Firebase project
  if (status === 404 || code === 'UNREGISTERED' || code === 'SENDER_ID_MISMATCH') return { outcome: 'gone', error };
  // a token Firebase cannot read: counted (three in a row end the device)
  if (status === 400) return { outcome: 'refused', error };
  // our side (the service account, the APNs key in Firebase), Firebase's quota or an outage: again in 5 minutes
  return { outcome: 'retry', error };
}

// What Firebase or Apple refuses because of our own keys, since when, until an alert goes through again. Kept by the running
// server: after a restart the next refused alert says it again.
const refused = new Map<'apple' | 'firebase', { at: number; answer: string }>();
const DAY = 86_400_000;

function note(o: FcmOutcome, iphone: boolean, now = Date.now()): FcmOutcome {
  if (o.outcome === 'sent') { refused.delete('firebase'); if (iphone) refused.delete('apple'); }
  else if (o.outcome === 'retry' && /^40[13] |^Firebase sign-in refused \(40/.test(o.error ?? '')) {
    // only the code: the rest of Firebase's answer can name the project
    refused.set(/THIRD_PARTY_AUTH_ERROR/.test(o.error!) ? 'apple' : 'firebase', { at: now, answer: /^\d{3} [A-Z_]+|\(\d{3}/.exec(o.error!)?.[0].replace('(', '') ?? '' });
  }
  return o;
}

/** REQ-120: null, or what refuses the phone alerts and what to do. The minute job that sends them ends with
 *  `const why = phoneAlertsRefused(); if (why) throw new Error(why);`, also on a minute with nothing due: a failed job is what
 *  self-healing brings to an Admin (alert, To do), and it closes by itself with the first alert that goes. */
export function phoneAlertsRefused(now = Date.now()): string | null {
  const says = { apple: 'Apple refuses alerts to iPhones: check the Apple push key in Firebase, Project settings, Cloud Messaging', firebase: 'Firebase refuses our sign-in: check the service account in the server settings' };
  const out = [...refused].filter(([, r]) => now - r.at < DAY).map(([k, r]) => `${says[k]} (${r.answer}).`);
  return out.length ? out.sort().join(' ') : null;
}

async function post(acc: FcmAccount, message: Record<string, unknown>, f: typeof fetch): Promise<FcmOutcome> {
  try {
    const token = await fcmAccessToken(acc, f);
    const r = await f(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(acc.project_id)}/messages:send`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(message), signal: AbortSignal.timeout(10_000)
    });
    return fcmOutcomeOf(r.status, await r.json().catch(() => null));
  } catch (e) {
    return { outcome: 'retry', error: (e instanceof Error ? e.message : 'network').slice(0, 300) };
  }
}
export const sendFcm = async (d: FcmDue, acc: FcmAccount, brand: FcmBrand, f: typeof fetch = fetch): Promise<FcmOutcome> => note(await post(acc, fcmMessage(d, brand), f), d.platform === 'ios');

/** REQ-120: starts, updates or ends a Live Activity (Lock Screen, Dynamic Island) through Firebase, which already holds Apple's push key:
 *  https://firebase.google.com/docs/cloud-messaging/customize-messages/live-activity. `token` is the phone's Firebase token;
 *  `live` is Apple's token of the running card, or the phone's push-to-start token; `payload` is made by glance/live-push.ts. */
export interface FcmLive { token: string; live: string; payload: Record<string, unknown> }
export const fcmLiveMessage = (d: FcmLive): Record<string, unknown> =>
  ({ message: { token: d.token, apns: { live_activity_token: d.live, headers: { 'apns-priority': '10' }, payload: d.payload } } });
export const sendFcmLive = async (d: FcmLive, acc: FcmAccount, f: typeof fetch = fetch): Promise<FcmOutcome> => note(await post(acc, fcmLiveMessage(d), f), true);

export interface PushSender { name: 'fcm' | 'fake'; send(d: FcmDue): Promise<FcmOutcome>; sendLive(d: FcmLive): Promise<FcmOutcome> }

/** Phone alerts: Firebase when the service account (FCM_SERVICE_ACCOUNT) is set. Without it, where `fake` is allowed (not
 *  production) a fake accepts every alert, a token starting "gone-" answers gone and "refuse-" refused, so the outcomes can
 *  be tested; otherwise null and the queue waits (docs/apps/native-publish.md says what to add). */
export function pushSender(serviceAccount: string | null | undefined, brand: FcmBrand, opts: { fake: boolean }): PushSender | null {
  const acc = parseFcmAccount(serviceAccount);
  if (acc) return { name: 'fcm', send: (d) => sendFcm(d, acc, brand), sendLive: (d) => sendFcmLive(d, acc) };
  if (!opts.fake) return null;
  const answer = async (token: string): Promise<FcmOutcome> => (token.startsWith('gone-') ? { outcome: 'gone' } : token.startsWith('refuse-') ? { outcome: 'refused', error: '400 INVALID_ARGUMENT' } : { outcome: 'sent' });
  return { name: 'fake', send: (d) => answer(d.token), sendLive: (d) => answer(d.live) };
}
