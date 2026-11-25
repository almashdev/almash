import 'server-only';
import { call, json } from '../db/repo.ts';
import { open, seal } from '../crypto/enc.ts';
import { env } from './env.ts';
import { quoFake, quoOptions } from './quo-send.ts';
import { parseQuo, quoE164, verifyQuo, QUO_EVENTS, type HeaderGet } from '../../../../packages/kit/src/comms/quo.ts';
import { lineFor, recordPayload } from '../phone/quo-event.ts';
import { ensureWebhook, listContactsPage, listNumbers, throttle, upsertContact, QuoError } from '../../../../packages/kit/src/comms/quo-api.ts';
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

/** The secrets a delivery may be signed with: QUO_WEBHOOK_SECRET (space separated, for a rotation) and the key the hub
 *  received when it registered the webhook. None: every delivery is refused. */
export async function webhookSecrets(): Promise<string[]> {
  const out = (process.env.QUO_WEBHOOK_SECRET ?? '').split(/\s+/).filter(Boolean);
  const s = await quoState();
  if (s.webhook_key_enc) {
    try { out.push(open(env.keyEnc(), Buffer.from(s.webhook_key_enc, 'base64'), KEY_AAD).toString()); } catch { /* a key sealed with another HUB_KEY_ENC: ignored */ }
  }
  return out;
}

export interface WebhookResult { status: number; body: Record<string, unknown> }
/** One delivery: verified, read, recorded (a retry lands on the same row). A database failure answers 500 so Quo retries. */
export async function handleQuoWebhook(raw: string, get: HeaderGet): Promise<WebhookResult> {
  const v = verifyQuo({ rawBody: raw, get, secrets: await webhookSecrets() });
  if (!v.ok) return { status: 401, body: { error: { code: v.reason, message: 'Signature check failed.' } } };
  const { lines } = await quoState();
  const e = parseQuo(raw, v.id ?? get('webhook-id'), lines);
  if (!e) return { status: 200, body: { ok: true, ignored: true } };
  const line = lineFor(e, lines);
  if (!line) return { status: 404, body: { error: { code: 'unknown_line', message: 'Unknown line.' } } };
  const r = await call<{ id: string; new: boolean }>('comms_record', line, json(recordPayload(e)));
  return { status: 200, body: { ok: true, id: r.id, new: r.new } };
}

/** Registers (or keeps current) the hub's one Quo webhook for the shared line's number: every event the hub reads. A new
 *  signing key is sealed into the database at once; it is never shown or logged. Safe to run again. */
export async function connectQuo(actor: string | null): Promise<{ ok: true; action: string } | { ok: false; message: string }> {
  const o = quoOptions();
  if (!o) return { ok: false, message: 'QUO_API_KEY is not set on the hub server.' };
  const s = await quoState(true);
  if (!s.lines.length) return { ok: false, message: 'Set up the line first (its number).' };
  try {
    const nums = await listNumbers(o);
    const ids = nums.filter((n) => s.lines.includes(quoE164(n.number) ?? '')).map((n) => n.id);
    if (!ids.length) return { ok: false, message: 'The line\'s number is not in this Quo workspace. Check the number on Phone, or the key.' };
    const haveKey = !!s.webhook_key_enc || !!process.env.QUO_WEBHOOK_SECRET?.trim();
    const w = await ensureWebhook(o, { url: `${env.publicUrl()}/api/webhooks/quo`, events: [...QUO_EVENTS], resourceIds: ids, label: 'Almash hub', haveKey });
    await call('quo_webhook_save', actor, w.id, w.key ? seal(env.keyEnc(), w.key, KEY_AAD) : null);
    stateCache = null;
    return { ok: true, action: w.action };
  } catch (e) {
    return { ok: false, message: e instanceof QuoError ? e.message : 'Quo could not be reached.' };
  }
}

// Quo contacts (from CarmaCars src/integrations/phone/contacts.ts): Quo allows 10 calls a second per key; 150 ms apart.
function quoBook(): ContactsBook {
  const o = quoOptions();
  const q = o ? { ...o, fetch: throttle(fetch, 150) } : null;
  return {
    name: 'quo', ready: !!q, missing: q ? null : 'QUO_API_KEY is not set',
    async listPage(token) {
      const p = await listContactsPage(q!, token);
      return { contacts: p.contacts.map((c) => ({ id: c.id, phones: c.phones.map((x) => quoE164(x.value)).filter((x): x is string => !!x) })), next: p.next };
    },
    upsert: (p, quoId, externalId) => upsertContact(q!, p, quoId, externalId)
  };
}
const contactsDb: SyncDb = {
  due: async (limit) => call<Due>('comms_contacts_due', limit),
  found: (p) => call('comms_contacts_found', json(p)),
  done: (p) => call('comms_contact_done', json(p)),
  run: (p) => call('comms_contacts_run', json(p))
};

let lastConnect = 0;
/** The minute tick's Quo work: the first webhook registration once a key is set (retried every 10 minutes until it works),
 *  then every caller saved as a Quo contact. A failure is recorded and never stops the tick. */
export async function quoMinute(): Promise<void> {
  if (quoFake() || !quoOptions()) return;
  const s = await quoState();
  if (!s.webhook_id && s.lines.length && Date.now() - lastConnect > 10 * 60_000) {
    lastConnect = Date.now();
    const r = await connectQuo(null);
    if (!r.ok) console.error('[hub] Quo webhook not registered:', r.message);
  }
  await syncContacts(contactsDb, quoBook(), { limit: 30, budgetMs: 40_000 });
}
