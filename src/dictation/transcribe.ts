// REQ-112 (CarmaCars REQ-745/1190): speech to text for browsers with no speech recognition of their own. Server side only.
// The clip goes to the paid API's speech model (same AI_API_* settings as the kit ai module) and is thrown away at once.
import { apiConfFrom } from '../ai/index.ts';
import { MAX_VOICE_BYTES, audioKind, maskNumbers } from './core.ts';

type Fetch = typeof fetch;
type Env = Record<string, string | undefined> | ((k: string) => string | undefined);
export type Transcript = { ok: true; text: string; usd: number } | { ok: false; message: string };
const STT_DEFAULT = '@cf/openai/whisper-large-v3-turbo';
const STT_USD_MINUTE = 0.0005;

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Turns one recording into masked text. Every failure is an answer, never a throw. */
export async function transcribeAudio(env: Env, audio: Uint8Array, seconds: number, f: Fetch = fetch): Promise<Transcript> {
  const conf = apiConfFrom(env);
  if (!conf) return { ok: false, message: 'Speech to text is not ready on the server. Type it instead.' };
  const e = (k: string) => (typeof env === 'function' ? env(k) : env[k])?.trim() || undefined;
  const model = e('AI_STT_MODEL') ?? STT_DEFAULT;
  const kind = audioKind(audio);
  if (!kind) return { ok: false, message: 'That is not an audio recording.' };
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), Math.max(120_000, Math.ceil(Math.max(seconds, 1) * 500)));
  try {
    let r: Response;
    if (conf.provider === 'workers_ai') {
      r = await f(`${conf.base.replace(/\/v1$/, '')}/run/${model}`, {
        method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', authorization: `Bearer ${conf.key}` },
        body: JSON.stringify({ audio: base64(audio), language: 'en', vad_filter: true })
      });
    } else {
      const form = new FormData();
      form.append('file', new Blob([audio as BlobPart], { type: kind.mime }), `audio.${kind.ext}`);
      form.append('model', model); form.append('language', 'en');
      r = await f(`${conf.base}/audio/transcriptions`, { method: 'POST', body: form, signal: ctl.signal, headers: { authorization: `Bearer ${conf.key}` } });
    }
    const j = (await r.json().catch(() => null)) as { text?: unknown; result?: { text?: unknown } } | null;
    if (!r.ok) return { ok: false, message: `Speech to text answered ${r.status}.` };
    const text = j?.result?.text ?? j?.text;
    if (typeof text !== 'string') return { ok: false, message: 'Speech to text returned no text.' };
    return { ok: true, text: maskNumbers(text.replace(/\s+/g, ' ').trim()), usd: Math.round((Math.max(seconds, 1) / 60) * STT_USD_MINUTE * 1e6) / 1e6 };
  } catch (err) {
    return { ok: false, message: err instanceof Error && err.name === 'AbortError' ? 'Speech to text took too long.' : 'Speech to text is not reachable.' };
  } finally { clearTimeout(t); }
}

export type VoiceReply = { status: number; body: { ok: boolean; text?: string; message?: string } };

/** The whole route body for POST /api/voice/transcribe. The brand checks sign-in, same origin and its daily cap first
 *  (VOICE_DAILY_CAP), passes the form here, and sends the reply back as JSON with cache-control private, no-store. */
export async function handleVoiceUpload(form: FormData | null, env: Env, f: Fetch = fetch): Promise<VoiceReply> {
  const file = form?.get('audio');
  if (!(file instanceof File) || file.size === 0) return { status: 400, body: { ok: false, message: 'The recording is missing.' } };
  if (file.size > MAX_VOICE_BYTES) return { status: 413, body: { ok: false, message: 'The recording must be under 10 MB.' } };
  const audio = new Uint8Array(await file.arrayBuffer());
  if (!audioKind(audio)) return { status: 400, body: { ok: false, message: 'That is not an audio recording.' } };
  const seconds = Math.min(Math.max(Number(form?.get('seconds')) || 30, 1), 300);
  const t = await transcribeAudio(env, audio, seconds, f);
  return t.ok ? { status: 200, body: { ok: true, text: t.text } } : { status: 503, body: { ok: false, message: t.message } };
}

export type AppVoiceReply = { status: number; body: { ok: true; data: { on: boolean } | { text: string } } | { ok: false; error: string; code: 'auth' | 'rate' | 'bad_request' | 'refused' } };
/** The phone app's /voice (native-app/rn/Speak.tsx). GET says whether voice is on, POST turns a clip into words. The brand finds
 *  the person from the app's own sign-in (`who`, null when signed out) and counts the clips of a day (`within`). */
export async function appVoice(req: Request, o: { who: string | null; within: (who: string) => Promise<boolean>; env: Env }, f: Fetch = fetch): Promise<AppVoiceReply> {
  if (!o.who) return { status: 401, body: { ok: false, code: 'auth', error: 'Sign in again to continue.' } };
  if (req.method === 'GET') return { status: 200, body: { ok: true, data: { on: apiConfFrom(o.env) !== null } } };
  if (Number(req.headers.get('content-length') ?? '0') > MAX_VOICE_BYTES + 10_000) return { status: 413, body: { ok: false, code: 'bad_request', error: 'The recording must be under 10 MB.' } };
  if (!(await o.within(o.who))) return { status: 429, body: { ok: false, code: 'rate', error: "You have used today's voice limit. Type it, or try again tomorrow." } };
  const r = await handleVoiceUpload(await req.formData().catch(() => null), o.env, f);
  return r.body.ok ? { status: 200, body: { ok: true, data: { text: r.body.text ?? '' } } } : { status: r.status, body: { ok: false, code: r.status === 503 ? 'refused' : 'bad_request', error: r.body.message ?? 'The words could not be made. Type it instead.' } };
}
