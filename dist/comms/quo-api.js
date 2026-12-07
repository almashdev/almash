import { quoE164 as e164 } from "./quo.js";
// The Quo public API (formerly OpenPhone), from CarmaCars src/features/phone/quo-api.ts (migrations 0085, 0190, r48). No
// imports but the number reader: used by the hub (texts, the webhook setup, contacts, call media) and by the unit tests with a mocked fetch.
//
//   POST /v1/messages                   send a text: {content, from (E.164 or PN id), to: [E.164]}; 202 with data.id
//   GET  /v1/phone-numbers              the workspace's numbers: data[] {id (PN...), number (E.164), name}
//   GET  /webhooks                      (Quo-Api-Version: 2026-03-30) data[] {id, url, events, resourceIds, status}
//   POST /webhooks                      {url, events, resourceIds, label, status}; 201 data.key is the signing secret (whsec_)
//   PATCH /webhooks/{id}                events, resourceIds, url, status, label
//   POST /webhooks/{id}/rotate          data.key, a new signing secret
// The key goes in the Authorization header as it is (no "Bearer"). Errors carry {message, code, status}.
export const QUO_API_VERSION = '2026-03-30';
export const DEFAULT_QUO_BASE = 'https://api.openphone.com';
export class QuoError extends Error {
    status;
    code;
    permanent;
    constructor(message, status, code, permanent) {
        super(message);
        this.name = 'QuoError';
        this.status = status;
        this.code = code;
        this.permanent = permanent;
    }
}
async function call(o, method, path, body, versioned = false) {
    const f = o.fetch ?? fetch;
    const headers = { authorization: o.key, accept: 'application/json' };
    if (body !== undefined)
        headers['content-type'] = 'application/json';
    if (versioned)
        headers['quo-api-version'] = QUO_API_VERSION;
    let r;
    try {
        r = await f(`${(o.base || DEFAULT_QUO_BASE).replace(/\/$/, '')}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(o.timeoutMs ?? 10_000) });
    }
    catch (e) {
        throw new QuoError(`Quo did not answer: ${e instanceof Error ? e.message : String(e)}`.slice(0, 300), 0, null, false);
    }
    const text = await r.text();
    let j = null;
    try {
        j = text ? JSON.parse(text) : null;
    }
    catch { /* not JSON */ }
    if (!r.ok) {
        const e = (j ?? {});
        const msg = e.message ?? e.error?.message ?? e.title ?? text.slice(0, 200) ?? `HTTP ${r.status}`;
        // 400 (bad number, A2P not approved), 401, 402, 403 and 404 will not get better by trying again; 429 and 5xx may
        throw new QuoError(`Quo ${r.status}: ${msg}`.slice(0, 300), r.status, e.code ?? null, r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408);
    }
    return j;
}
export async function sendText(o, p) {
    const content = p.content.trim();
    if (!content)
        throw new QuoError('Empty text', 400, null, true);
    const j = await call(o, 'POST', '/v1/messages', { content: content.slice(0, 1600), from: p.from, to: [p.to], ...(p.userId ? { userId: p.userId } : {}) });
    return { id: j?.data?.id ?? null, status: j?.data?.status ?? null, conversationId: j?.data?.conversationId ?? null };
}
export async function listNumbers(o) {
    const j = await call(o, 'GET', '/v1/phone-numbers');
    return (j?.data ?? []).map((n) => ({ id: n.id, number: n.number ?? n.phoneNumber ?? n.formattedNumber ?? '', name: n.name ?? null }));
}
export async function listWebhooks(o) {
    return (await call(o, 'GET', '/webhooks', undefined, true))?.data ?? [];
}
export async function createWebhook(o, p) {
    const j = await call(o, 'POST', '/webhooks', { ...p, status: 'enabled' }, true);
    return j.data;
}
export async function updateWebhook(o, id, p) {
    return (await call(o, 'PATCH', `/webhooks/${encodeURIComponent(id)}`, p, true)).data;
}
export async function rotateWebhook(o, id) {
    return (await call(o, 'POST', `/webhooks/${encodeURIComponent(id)}/rotate`, undefined, true)).data.key;
}
/** One idempotent setup of our webhook: found by its URL, events and number kept current; created (or its key
 *  rotated when we no longer hold it) only when needed. Returns the key when a new one was issued. */
export async function ensureWebhook(o, p) {
    const all = await listWebhooks(o);
    const mine = all.filter((w) => w.url === p.url);
    const w = mine[0];
    if (!w) {
        const c = await createWebhook(o, { url: p.url, events: p.events, resourceIds: p.resourceIds, label: p.label });
        return { id: c.id, action: 'created', key: c.key ?? null };
    }
    const same = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();
    let action = 'kept';
    if (!same(w.events ?? [], p.events) || !same(w.resourceIds ?? [], p.resourceIds) || w.status !== 'enabled') {
        await updateWebhook(o, w.id, { events: p.events, resourceIds: p.resourceIds, status: 'enabled', label: p.label });
        action = 'updated';
    }
    if (!p.haveKey)
        return { id: w.id, action: 'rotated', key: await rotateWebhook(o, w.id) };
    return { id: w.id, action, key: null };
}
// ---------------------------------------------------------------- contacts (migration 0190)
//   GET   /v1/contacts?maxResults=50&pageToken=...      the workspace's contacts: data[], nextPageToken (no phone filter)
//   GET   /v1/contacts?externalIds=alm-...&maxResults=1  ours, by the external id we gave it
//   GET   /v1/contacts/{id}                             one contact (404: deleted in Quo)
//   POST  /v1/contacts                                  {defaultFields: {firstName, lastName, company, role, emails, phoneNumbers}, externalId, source}
//   PATCH /v1/contacts/{id}                             the same fields
// Quo allows 10 requests a second per key; the sync spaces its calls (throttle below) and stops at a 429.
export const CONTACT_SOURCE = 'almash-hub';
export function readContact(c) {
    const f = c.defaultFields ?? {};
    const list = (xs) => (xs ?? []).filter((x) => typeof x?.value === 'string' && x.value.trim()).map((x) => ({ name: x.name || 'other', value: String(x.value) }));
    return { id: c.id, externalId: c.externalId ?? null, firstName: f.firstName ?? null, lastName: f.lastName ?? null, company: f.company ?? null, role: f.role ?? null,
        phones: list(f.phoneNumbers), emails: list(f.emails) };
}
/** The fields we send: our name, company and role; our number and email added to the ones the contact already has
 *  (a number or email someone added in Quo is kept). */
export function contactFields(p, existing) {
    const phones = [...(existing?.phones ?? [])];
    if (!phones.some((x) => e164(x.value) === p.number))
        phones.unshift({ name: 'mobile', value: p.number });
    const emails = [...(existing?.emails ?? [])];
    const email = p.email?.trim() || null;
    if (email && !emails.some((x) => x.value.trim().toLowerCase() === email.toLowerCase()))
        emails.unshift({ name: 'email', value: email });
    return {
        firstName: p.first_name, lastName: p.last_name ?? null,
        company: p.company ?? existing?.company ?? null, role: p.role ?? existing?.role ?? null,
        phoneNumbers: phones, emails
    };
}
export async function getContact(o, id) {
    try {
        const j = await call(o, 'GET', `/v1/contacts/${encodeURIComponent(id)}`);
        return j?.data?.id ? readContact(j.data) : null;
    }
    catch (e) {
        if (e instanceof QuoError && e.status === 404)
            return null;
        throw e;
    }
}
export async function findContactByExternalId(o, externalId) {
    const q = new URLSearchParams({ externalIds: externalId, sources: o.source ?? CONTACT_SOURCE, maxResults: '1' });
    const j = await call(o, 'GET', `/v1/contacts?${q}`);
    const c = (j?.data ?? []).find((x) => x?.externalId === externalId);
    return c ? readContact(c) : null;
}
export async function listContactsPage(o, pageToken) {
    const q = new URLSearchParams({ maxResults: '50' });
    if (pageToken)
        q.set('pageToken', pageToken);
    const j = await call(o, 'GET', `/v1/contacts?${q}`);
    return { contacts: (j?.data ?? []).filter((c) => c?.id).map(readContact), next: j?.nextPageToken || null };
}
export async function createContact(o, p, externalId) {
    const j = await call(o, 'POST', '/v1/contacts', { defaultFields: contactFields(p), externalId, source: o.source ?? CONTACT_SOURCE });
    if (!j?.data?.id)
        throw new QuoError('Quo answered without a contact id', 502, null, false);
    return readContact(j.data);
}
export async function updateContact(o, id, p, existing) {
    const j = await call(o, 'PATCH', `/v1/contacts/${encodeURIComponent(id)}`, { defaultFields: contactFields(p, existing) });
    return j?.data?.id ? readContact(j.data) : { ...(existing ?? readContact({ id })), id };
}
/** One person into Quo: the contact we hold (read first, so its other numbers and emails are kept), else ours by its
 *  external id (a create whose answer was lost), else a new one. A contact deleted in Quo is made again. */
export async function upsertContact(o, p, quoId, externalId) {
    let existing = quoId ? await getContact(o, quoId) : null;
    if (!existing)
        existing = await findContactByExternalId(o, externalId);
    if (existing)
        return { id: (await updateContact(o, existing.id, p, existing)).id, action: 'updated' };
    try {
        return { id: (await createContact(o, p, externalId)).id, action: 'created' };
    }
    catch (e) {
        // 409: a contact with this source and external id exists (made by a run whose answer was lost): update it
        if (!(e instanceof QuoError && e.status === 409))
            throw e;
        const again = await findContactByExternalId(o, externalId);
        if (!again)
            throw e;
        return { id: (await updateContact(o, again.id, p, again)).id, action: 'updated' };
    }
}
/** A fetch that waits so calls are at least gapMs apart (Quo: 10 a second per key). */
export function throttle(f, gapMs, sleep = (ms) => new Promise((r) => setTimeout(r, ms))) {
    let last = 0;
    return (async (input, init) => {
        const wait = last + gapMs - Date.now();
        if (wait > 0)
            await sleep(wait);
        last = Date.now();
        return f(input, init);
    });
}
const rawObj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const rawArr = (v) => (Array.isArray(v) ? v : []);
const rawStr = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
const rawNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** Reads the three answers (each may be missing) into what the call keeps. */
export function readCallMedia(rec, tr, sum) {
    const recordings = rawArr(rawObj(rec).data).map(rawObj).filter((r) => rawStr(r.url) && (rawStr(r.status) ?? 'completed') === 'completed')
        .map((r) => ({ id: rawStr(r.id), url: rawStr(r.url), duration: rawNum(r.duration) === null ? null : Math.round(rawNum(r.duration)), type: rawStr(r.type) }));
    const t = rawObj(rawObj(tr).data);
    const transcript = (rawStr(t.status) ?? 'completed') === 'completed'
        ? rawArr(t.dialogue).map(rawObj).map((d) => ({ who: (rawStr(d.userId) ? 'us' : 'them'), text: rawStr(d.content) ?? '', start: rawNum(d.start), end: rawNum(d.end) })).filter((d) => d.text)
        : [];
    const s = rawObj(rawObj(sum).data);
    const ok = (rawStr(s.status) ?? 'completed') === 'completed';
    const strings = (v) => rawArr(v).map(rawStr).filter((x) => !!x);
    return { recordings, transcript, summary: ok ? strings(s.summary) : [], next_steps: ok ? strings(s.nextSteps) : [] };
}
/** One call's media from Quo (only the parts asked for). A part Quo does not have (404) is empty. */
export async function quoCallMedia(o, callId, want) {
    if (!/^[A-Za-z0-9_-]{4,64}$/.test(callId))
        throw new QuoError('Not a call id', 400, null, true);
    const id = encodeURIComponent(callId);
    const get = async (path) => {
        try {
            return await call(o, 'GET', path);
        }
        catch (e) {
            if (e instanceof QuoError && (e.status === 404 || e.status === 403))
                return null;
            throw e;
        }
    };
    const [rec, tr, sum] = await Promise.all([want.recording ? get(`/v1/call-recordings/${id}`) : null, want.transcript ? get(`/v1/call-transcripts/${id}`) : null,
        want.summary ? get(`/v1/call-summaries/${id}`) : null]);
    return readCallMedia(rec, tr, sum);
}
