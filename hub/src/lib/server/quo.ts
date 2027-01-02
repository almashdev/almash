import 'server-only';
import { call, json } from '../db/repo.ts';
import { open, seal } from '../crypto/enc.ts';
import { env } from './env.ts';
import { forgetQuoKey, lineCheck, quoFake, quoOptions, quoOptionsFor } from './quo-send.ts';
import { parseQuo, quoE164, verifyQuo, QUO_EVENTS, type HeaderGet } from '../../../../packages/kit/src/comms/quo.ts';
import { isMilestoneText, lineFor, permanentDbError, recordPayload } from '../phone/quo-event.ts';
import { checkWebhook } from '../phone/webhook-check.ts';
import { LINE_WORDS } from '../phone/line-check.ts';
import { keepQuoKey, QUO_KEY_AAD } from '../phone/quo-key.ts';
import { ensureWebhook, listContactsPage, listWebhooks, throttle, upsertContact, QuoError, type QuoOptions } from '../../../../packages/kit/src/comms/quo-api.ts';
import { syncContacts, type ContactsBook, type Due, type SyncDb } from '../../../../packages/kit/src/comms/quo-contacts.ts';

// Quo on the shared line (0018; from CarmaCars src/server/phone.ts and src/integrations/phone): the webhook (verified on
// the raw body against QUO_WEBHOOK_SECRET and the key the hub registered itself), the one-time webhook registration and
// the Quo contacts sync. The database decides everything else (routing, what is kept, who sees what).

type QuoState = { webhook_id: string | null; webhook_key_enc: string | null; webhook_at: string | null; lines: string[] };
let stateCache: { at: number; v: QuoState } | null = null;
async function quoState(fresh = false): Promise<QuoState> {
  if (fresh || !stateCache || Date.now() - stateCache.at > 60_000) stateCache = { at: Date.now(), v: await call<QuoState>('quo_state') };
  return stateCache.v;
}
const KEY_AAD = 'quo-webhook-key';

/** The key the hub registered, or null when there is none or it cannot be opened (HUB_KEY_ENC changed): then the hub
 *  registers again and seals the new key. */
function storedKey(s: QuoState): string | null {
  if (!s.webhook_key_enc) return null;
  try { return open(env.keyEnc(), Buffer.from(s.webhook_key_enc, 'base64'), KEY_AAD).toString(); } catch { return null; }
}
const envSecrets = (): string[] => (process.env.QUO_WEBHOOK_SECRET ?? '').split(/\s+/).filter(Boolean);

/** The secrets a delivery may be signed with: QUO_WEBHOOK_SECRET (space separated, for a rotation) and the key the hub
 *  received when it registered the webhook. None: every delivery is refused. */
export async function webhookSecrets(): Promise<string[]> {
  const k = storedKey(await quoState());
  return k ? [...envSecrets(), k] : envSecrets();
}

export interface WebhookResult { status: number; body: Record<string, unknown>; /** a call was recorded */ call?: boolean }
/** One delivery: verified, read, recorded (a retry lands on the same row). A database failure answers 500 so Quo retries. */
export async function handleQuoWebhook(raw: string, get: HeaderGet): Promise<WebhookResult> {
  const v = verifyQuo({ rawBody: raw, get, secrets: await webhookSecrets() });
  if (!v.ok) return { status: 401, body: { error: { code: v.reason, message: 'Signature check failed.' } } };
  const { lines } = await quoState();
  const e = parseQuo(raw, v.id ?? get('webhook-id'), lines);
  if (!e) return { status: 200, body: { ok: true, ignored: true } };
  const line = lineFor(e, lines);
  if (!line) return { status: 200, body: { ok: true, ignored: 'not_our_line' } };
  if (isMilestoneText(recordPayload(e))) return { status: 200, body: { ok: true, ignored: 'own_alert' } };
  let r: { id: string; new: boolean };
  try {
    r = await call<{ id: string; new: boolean }>('comms_record', line, json(recordPayload(e)));
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (!permanentDbError(code)) throw err;
    console.error('[hub] Quo event refused by the database, not retried', code, e.type);
    return { status: 200, body: { ok: true, ignored: 'bad_data' } };
  }
  return { status: 200, body: { ok: true, id: r.id, new: r.new }, call: e.kind === 'call' };
}

/** Why no text can go from the shared line now, or null (0059). 403: it is not connected, so a business stops and its email stands
 *  in. 503: a later try may work. Asked before a text is recorded, so an unconnected line leaves no failed text behind. */
export async function lineClosed(): Promise<{ status: 403 | 503; message: string } | null> {
  if (quoFake()) return null;
  const [o, { lines }] = await Promise.all([quoOptions(), quoState()]);
  if (!o || !lines.length) return { status: 403, message: 'The shared line is not connected yet.' };
  const { state } = await lineCheck(o, lines);
  return state === 'held' ? null : { status: state === 'other_account' ? 403 : 503, message: 'The shared line cannot send now.' };
}

/** Registers (or keeps current) the hub's one Quo webhook for the shared line's number: every event the hub reads. A new
 *  signing key is sealed into the database at once; it is never shown or logged. Safe to run again. */
export async function connectQuo(actor: string | null): Promise<{ ok: true; action: string } | { ok: false; message: string }> {
  const o = await quoOptions();
  if (!o) return { ok: false, message: 'There is no Quo key yet. Press Add the Quo key and paste it.' };
  const s = await quoState(true);
  if (!s.lines.length) return { ok: false, message: 'Set up the line first (its number).' };
  try {
    const line = await lineCheck(o, s.lines, !!actor);
    if (line.state !== 'no_answer') await call('quo_line_checked', line.state);
    if (line.state !== 'held') return { ok: false, message: LINE_WORDS[line.state] };
    const haveKey = !!storedKey(s) || envSecrets().length > 0;
    const w = await ensureWebhook(o, { url: `${env.publicUrl()}/api/webhooks/quo`, events: [...QUO_EVENTS], resourceIds: line.ids, label: 'Almash hub', haveKey });
    await call('quo_webhook_save', actor, w.id, w.key ? seal(env.keyEnc(), w.key, KEY_AAD) : null);
    stateCache = null;
    if (actor) await call('quo_webhook_checked', 'on', null);      // pressed by a person: the alert about it clears
    return { ok: true, action: w.action };
  } catch (e) {
    return { ok: false, message: e instanceof QuoError ? e.message : 'Quo could not be reached.' };
  }
}

/** The owner's key from Phone: checked, sealed and kept only when it is ours, then the webhook is registered at once. */
export async function saveQuoKey(actor: string, key: string): Promise<{ ok: boolean; message: string }> {
  return keepQuoKey({
    check: async () => { const { lines } = await quoState(true); return lines.length ? (await lineCheck(quoOptionsFor(key), lines, true)).state : 'no_line'; },
    save: async () => { await call('quo_api_key_save', actor, seal(env.keyEnc(), key, QUO_KEY_AAD)); forgetQuoKey(); },
    connect: () => connectQuo(actor)
  });
}
export async function removeQuoKey(actor: string): Promise<void> {
  await call('quo_api_key_save', actor, null);
  forgetQuoKey();
  if (!(await quoOptions())) await call('quo_line_checked', 'no_key');
}

// Quo contacts (from CarmaCars src/integrations/phone/contacts.ts): Quo allows 10 calls a second per key; 150 ms apart.
function quoBook(o: QuoOptions): ContactsBook {
  const q = { ...o, fetch: throttle(fetch, 150) };
  return {
    name: 'quo', ready: true, missing: null,
    async listPage(token) {
      const p = await listContactsPage(q, token);
      return { contacts: p.contacts.map((c) => ({ id: c.id, phones: c.phones.map((x) => quoE164(x.value)).filter((x): x is string => !!x) })), next: p.next };
    },
    upsert: (p, quoId, externalId) => upsertContact(q, p, quoId, externalId)
  };
}
const contactsDb: SyncDb = {
  due: async (limit) => call<Due>('comms_contacts_due', limit),
  found: (p) => call('comms_contacts_found', json(p)),
  done: (p) => call('comms_contact_done', json(p)),
  run: (p) => call('comms_contacts_run', json(p))
};

let lastConnect = 0, lastCheck = 0, lastLine = 0;
/** The minute tick's Quo work: whose account the key is (0059; nothing else runs until it is ours), the webhook registration once a key is set (and again if its key is lost) (retried every 10 minutes until it works),
 *  then a look every 30 minutes that it is still on (0057),
 *  then every caller saved as a Quo contact. A failure is recorded and never stops the tick. */
export async function quoMinute(): Promise<void> {
  if (quoFake()) return;
  const o = await quoOptions();
  if (!o) {
    if (Date.now() - lastLine > 30 * 60_000) { lastLine = Date.now(); await call('quo_line_checked', 'no_key'); }
    return;
  }
  const s = await quoState();
  if (!s.lines.length) return;
  const line = await lineCheck(o, s.lines);
  if (line.state === 'no_answer') return;      // nothing is known, so nothing changes
  if (line.at !== lastLine) { lastLine = line.at; await call('quo_line_checked', line.state); }
  if (line.state !== 'held') return;
  // not registered yet, or the key it holds can no longer be opened (HUB_KEY_ENC changed): register again (Quo rotates the key)
  const missing = !s.webhook_id || (!storedKey(s) && !envSecrets().length);
  if (missing && Date.now() - lastConnect > 10 * 60_000) {
    lastConnect = Date.now();
    const r = await connectQuo(null);
    if (!r.ok) console.error('[hub] Quo webhook not registered:', r.message);
  }
  if (!missing && Date.now() - lastCheck > 30 * 60_000) {
    lastCheck = Date.now();
    const r = await checkWebhook({ url: `${env.publicUrl()}/api/webhooks/quo`, list: () => listWebhooks(o), connect: () => connectQuo(null) });
    if (r) await call('quo_webhook_checked', r.state, r.note ?? null);
  }
  await syncContacts(contactsDb, quoBook(o), { limit: 30, budgetMs: 40_000 });
}
