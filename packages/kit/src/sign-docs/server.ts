import { CONSENT_TEXT, appendCertificate, sha256Hex } from '../esign/index.ts';
import { addressKey, checkUpload, storageKey } from '../security/index.ts';
import type { Store } from '../storage/s3.ts';
import type { SignMail } from './emails.ts';
import { cannotPrint, cleanText, MAX_MB, MAX_PAGES, MAX_SIGNERS, notPrintable, readFields, signDay, type DocView, type Field, type SignPage } from './model.ts';
import { drawnSignature, openUpload, PdfRefusal, sentPdf, signedPages, type Signed } from './stamp.ts';

// Documents to sign, the server's part over sql/sign-docs.sql.tmpl. The database keeps the rules, the links' hashes, the states
// and the evidence; this file moves the PDFs, sends the emails and answers the requests. A business gives its own door,
// database call, storage and mailer, and points five small routes at the handlers (README.md).
export interface SignDocsConfig<S> {
  /** the staff door of the business: refuses in plain words. `kind` tells a read from a write. */
  door<T>(staff: S, kind: 'staff_read' | 'staff_do', name: string, p: Record<string, unknown>): Promise<T>;
  rpc<T>(fn: string, args: Record<string, unknown>): Promise<T>;
  store(): Promise<Store | null> | Store | null;
  /** one email with the address of its page in `url`; false when it will not go out */
  mail(m: SignMail & { url: string }): Promise<boolean>;
  /** a refusal of the database, written for people: its message is shown */
  isRefusal(e: unknown): boolean;
  /** the site's own address, https://example.test, or null while it has none */
  origin(): Promise<string | null> | string | null;
  /** true when this write comes from another website */
  crossSite(req: Request): boolean;
  clientIp(headers: Headers): string | null;
  salt: string;
  timeZone: string;
  /** the staff page of the documents, for the link in the email to staff: /staff/documents */
  base: string;
  /** runs work after the answer (next/server `after`); the tick does it when this is left out or fails */
  later?(work: () => Promise<void>): void;
}
type Answer<T = object> = ({ ok: true } & T) | { ok: false; status: number; message: string };
const TOKEN = /^[0-9a-f]{64}$/, ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const no = (status: number, message: string) => ({ ok: false as const, status, message });
const AWAY = 'File storage is not available right now. Try again in a few minutes.', FAILED = 'That did not save. Try again in a moment.', GONE = 'This link does not work any more. Ask us for a new one.';
const LIMIT = { view: 200, file: 200, act: 30 } as const;
const PRIVATE = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...PRIVATE, 'content-type': 'application/json; charset=utf-8' } });
const answer = (r: Answer) => (r.ok ? json(r) : json({ ok: false, message: r.message }, r.status));
const utc = (iso: string) => `${new Date(iso).toISOString().replace('T', ' ').slice(0, 19)} UTC`;

/** The body, never more than `max` bytes of it in memory, whatever its header says. */
export async function bodyOf(req: Request, max: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get('content-length') ?? '0') > max || !req.body) return null;
  const parts: Uint8Array[] = []; let size = 0;
  const reader = req.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) { await reader.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  const all = new Uint8Array(size); let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
export async function jsonOf(req: Request, max: number): Promise<Record<string, unknown> | null> {
  try {
    const b = await bodyOf(req, max), v: unknown = b && JSON.parse(new TextDecoder().decode(b));
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch { return null; }
}
const signersIn = (v: unknown): Array<Record<string, string>> | null => (Array.isArray(v) && v.length <= MAX_SIGNERS + 1
  ? v.map((s: Record<string, unknown> | null) => ({ name: cleanText(s?.name, 200), email: cleanText(s?.email, 300), party_kind: cleanText(s?.party_kind, 30) || 'other', party_id: cleanText(s?.party_id, 40) })) : null);

interface FileRef { key: string; sha256: string; name: string }
interface Job {
  id: string; number: string; title: string; sent_key: string; sent_sha256: string; signed_at: string; fields: Field[];
  signers: Array<{ place: number; name: string; email: string; opened_at: string | null; signed_at: string; method: string; signed_name: string; drawn_key: string | null; drawn_sha256: string | null; answers: Record<string, string>; consent_text: string; ip: string | null; user_agent: string | null; evidence_sha256: string }>;
}

export function createSignDocs<S>(c: SignDocsConfig<S>) {
  const refused = (e: unknown) => e instanceof PdfRefusal || c.isRefusal(e);
  const said = (e: unknown) => (refused(e) ? no(422, (e as Error).message) : (console.error(`sign-docs failed: ${(e as Error).name}`), no(503, FAILED)));
  // after a clear no nothing was saved, so the new file may go; after a lost connection it stays, because the save may stand
  const tidy = async (store: Store, key: string, e: unknown) => { if (key && refused(e)) await store.delete(key).catch(() => undefined); };
  const dayOf = (iso: string) => signDay(iso, c.timeZone);

  /** Hands the emails to the business's mailer; true for each one that is on its way. */
  async function post(list: SignMail[]): Promise<boolean[]> {
    const own = await c.origin();
    return Promise.all(list.map(async (m) => {
      const v: Record<string, string> = { ...m.vars, ...(m.vars.due_on ? { due_on: dayOf(m.vars.due_on) } : {}) };
      const path = v.path ?? (v.id ? `${c.base}/${v.id}` : '');
      return own ? c.mail({ ...m, vars: { ...v, url: `${own}${path}` }, url: `${own}${path}` }).catch(() => false) : false;
    }));
  }
  /** The emails with a link to sign: those that do not go out are taken back, so staff can send them again at once. */
  async function send(list: SignMail[]): Promise<string[]> {
    const sent = await post(list), lost = list.filter((_, i) => !sent[i]), back = lost.map((m) => m.signer).filter((s): s is string => !!s);
    if (back.length) await c.rpc('sign_doc_untold', { p_signers: back }).catch(() => undefined);
    return lost.map((m) => m.vars.name ?? m.to);
  }
  /** The emails that must arrive (a signed copy, a withdrawal): the database keeps each until it is on its way. */
  async function tell(): Promise<void> {
    const due = await c.rpc<Array<SignMail & { notice: number }>>('sign_notices_take', { p_limit: 20 });
    if (!due.length) return;
    const sent = await post(due), ids = due.filter((_, i) => sent[i]).map((m) => m.notice);
    if (ids.length) await c.rpc('sign_notices_sent', { p_ids: ids });
  }
  /** One address may open 200 pages and files and send 30 answers an hour, whatever link it holds. */
  async function allowed(what: keyof typeof LIMIT, headers: Headers): Promise<boolean> {
    const key = await addressKey(c.clientIp(headers) ?? 'unknown', c.salt);
    return (await c.rpc<boolean>('rate_check', { p_key: `sign_${what}:${key}`, p_max: LIMIT[what], p_window: '1 hour' }).catch(() => false)) === true;
  }
  async function download(f: FileRef | null): Promise<Response> {
    const store = f && (await c.store()), got = store && f ? await store.get(f.key).catch(() => null) : null;
    if (!got || !f) return new Response('This file is not available.', { status: 404, headers: PRIVATE });
    // a file changed in storage is not the one that was sent or signed: it is not shown as if it were
    if ((await sha256Hex(got.body)) !== f.sha256) { console.error('sign-docs: a stored file does not match its hash'); return new Response('This file could not be checked. Ask us for a new one.', { status: 409, headers: PRIVATE }); }
    return new Response(got.body as Uint8Array<ArrayBuffer>, { headers: { ...PRIVATE, 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${f.name.replace(/[^\w-]/g, '')}.pdf"`, 'content-security-policy': "default-src 'none'; sandbox" } });
  }

  // ---------------------------------------------------------------- staff
  async function upload(staff: S, form: FormData): Promise<Answer<{ id: string }>> {
    const file = form.get('file');
    if (!(file instanceof File) || !file.size) return no(400, 'Pick a PDF to upload.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!checkUpload(bytes, { kind: 'pdf', maxBytes: MAX_MB * 1024 * 1024 }).ok) return no(415, bytes.length > MAX_MB * 1024 * 1024 ? `The file is larger than ${MAX_MB} MB.` : 'That file is not a PDF. Save it as a PDF and upload that one.');
    let signers: ReturnType<typeof signersIn> = null;
    try { signers = signersIn(JSON.parse(String(form.get('signers') ?? ''))); } catch { /* said below */ }
    if (!signers) return no(400, 'Name the people who sign.');
    const store = await c.store();
    if (!store) return no(503, AWAY);
    let key = '';
    try {
      const { pages } = await openUpload(bytes);
      if (pages > MAX_PAGES) return no(422, `A document takes up to ${MAX_PAGES} pages. This one has ${pages}.`);
      key = storageKey('sign', 'pdf');
      await store.put(key, bytes, 'application/pdf');
      const r = await c.door<{ id: string }>(staff, 'staff_do', 'sign_doc_new', { title: cleanText(form.get('title'), 200), signers, file_key: key, file_sha256: await sha256Hex(bytes), bytes: bytes.length, pages });
      return { ok: true, id: r.id };
    } catch (e) { await tidy(store, key, e); return said(e); }
  }
  async function save(staff: S, id: string, b: Record<string, unknown>): Promise<Answer<{ updated_at: string }>> {
    const p: Record<string, unknown> = { id };
    if ('title' in b) p.title = cleanText(b.title, 200);
    if ('after_note' in b) p.after_note = cleanText(b.after_note, 200);
    if ('signers' in b) { p.signers = signersIn(b.signers); if (!p.signers) return no(400, 'Name the people who sign.'); }
    if ('fields' in b) { p.fields = readFields(b.fields); if (!p.fields) return no(400, 'The places on the page could not be read. Reload the page and try again.'); }
    try { return { ok: true, updated_at: (await c.door<{ updated_at: string }>(staff, 'staff_do', 'sign_doc_save', p)).updated_at }; } catch (e) { return said(e); }
  }
  /** Prints our values on the PDF, stores that copy with its SHA-256, and emails each signer their link. */
  async function sendDoc(staff: S, id: string, updatedAt: unknown): Promise<Answer<{ lost: string[] }>> {
    const store = await c.store();
    if (!store) return no(503, AWAY);
    if (!(await c.origin())) return no(409, 'The site has no address of its own yet, so a link would not work.');
    let key = '';
    try {
      const [d, f] = await Promise.all([c.door<DocView>(staff, 'staff_read', 'sign_doc', { id }), c.door<FileRef | null>(staff, 'staff_read', 'sign_doc_file', { id, what: 'upload' })]);
      if (d.state !== 'draft' || !f) return no(409, 'This document is sent already.');
      for (const w of [...d.signers.map((s) => s.name), ...d.fields.map((x) => (x.who === 'us' && x.value) || '')]) { const letter = notPrintable(w); if (letter) return no(422, cannotPrint(letter)); }
      const got = await store.get(f.key);
      if (!got || (await sha256Hex(got.body)) !== f.sha256) return no(409, 'The uploaded PDF could not be read from storage. Upload it again.');
      const now = new Date(), pdf = await sentPdf(got.body, d.fields, now);
      // every name, date and signature must fit its place before anyone is asked to sign
      await signedPages(pdf, d.fields, d.signers.map((s) => ({ n: s.place, name: s.name, signedName: s.name, date: signDay('2027-09-30', c.timeZone), answers: {} })), { title: d.title, at: now });
      key = storageKey('sign', 'pdf');
      await store.put(key, pdf, 'application/pdf');
      const r = await c.door<{ mail: SignMail[] }>(staff, 'staff_do', 'sign_doc_send', { id, updated_at: String(updatedAt ?? ''), sent_key: key, sent_sha256: await sha256Hex(pdf) });
      return { ok: true, lost: await send(r.mail) };
    } catch (e) { await tidy(store, key, e); return said(e); }
  }
  async function act(staff: S, id: string, b: Record<string, unknown>): Promise<Answer<{ lost?: string[]; url?: string; id?: string }>> {
    const own = await c.origin();
    if (!own && (b.what === 'link' || b.what === 'remind')) return no(409, 'The site has no address of its own yet, so a link would not work.');
    try {
      const r = await c.door<{ mail?: SignMail[]; path?: string; id?: string }>(staff, 'staff_do', 'sign_doc_act', { id, what: cleanText(b.what, 20), signer: cleanText(b.signer, 40), note: cleanText(b.note, 300) });
      if (b.what === 'withdraw') await tell().catch(() => undefined);   // the tick tries again
      return { ok: true, ...(r.mail ? { lost: await send(r.mail) } : {}), ...(r.path ? { url: `${own}${r.path}` } : {}), ...(r.id ? { id: r.id } : {}) };
    } catch (e) { return said(e); }
  }

  // ---------------------------------------------------------------- the signer
  const page = (token: string): Promise<SignPage | null> => (TOKEN.test(token) ? c.rpc<SignPage | null>('sign_page', { p_token: token }) : Promise.resolve(null));
  /** Their answers and signature. The PDF is made once before anything is saved, so nothing is signed that does not fit. */
  async function sign(token: string, b: Record<string, unknown>, headers: Headers): Promise<Answer> {
    const store = await c.store();
    if (!store) return no(503, AWAY);
    let key = '';
    try {
      const d = await page(token);
      if (!d || d.status === 'expired') return no(404, GONE);
      if (d.status === 'signed') return { ok: true };
      const signedName = cleanText(b.signed_name, 120), given = (b.values && typeof b.values === 'object' ? b.values : {}) as Record<string, unknown>, answers: Record<string, string> = {};
      for (const f of d.fields) { const v = f.kind === 'text' || f.kind === 'check' ? cleanText(Object.hasOwn(given, f.id) ? given[f.id] : '') : ''; if (v) answers[f.id] = v; }
      for (const w of [signedName, ...Object.values(answers)]) { const letter = notPrintable(w); if (letter) return no(422, cannotPrint(letter)); }
      let drawn: Uint8Array | null = null;
      if (b.method === 'drawn') {
        const m = /^data:image\/png;base64,([A-Za-z0-9+/=]{100,})$/.exec(typeof b.drawing === 'string' ? b.drawing : '');
        drawn = m ? drawnSignature(new Uint8Array(Buffer.from(m[1]!, 'base64'))) : null;
        if (!drawn) return no(422, 'Draw your signature to continue.');
      }
      const f = await c.rpc<FileRef | null>('sign_page_file', { p_token: token }), sent = f ? await store.get(f.key) : null;
      if (!f || !sent) return no(503, FAILED);
      if ((await sha256Hex(sent.body)) !== f.sha256) { console.error('sign-docs: a stored file does not match its hash'); return no(503, FAILED); }
      const now = new Date();
      await signedPages(sent.body, d.fields, [{ n: d.place, name: d.name, signedName, date: signDay(now.toISOString(), c.timeZone), drawn, answers }], { title: d.title, at: now });
      if (drawn) { key = storageKey('sign', 'png'); await store.put(key, drawn, 'image/png'); }
      const r = await c.rpc<{ repeat?: boolean }>('sign_sign', { p_token: token, p: { method: b.method === 'drawn' ? 'drawn' : 'typed', signed_name: signedName, drawn_key: key || null, drawn_sha256: drawn && (await sha256Hex(drawn)), consent: b.consent === true, consent_text: CONSENT_TEXT, file_sha256: cleanText(b.file_sha256, 64), values: answers, ip: c.clientIp(headers), user_agent: headers.get('user-agent')?.slice(0, 300) ?? null } });
      if (r.repeat && key) await store.delete(key).catch(() => undefined);
      return { ok: true };
    } catch (e) { await tidy(store, key, e); return said(e); }
  }

  // ---------------------------------------------------------------- the tick
  async function make(store: Store, j: Job): Promise<Uint8Array> {
    const sent = await store.get(j.sent_key);
    if (!sent || (await sha256Hex(sent.body)) !== j.sent_sha256) throw new Error('The stored PDF is not the one that was sent.');
    const signers = await Promise.all(j.signers.map(async (s): Promise<Signed> => {
      const drawn = s.drawn_key ? await store.get(s.drawn_key) : null;
      if (s.drawn_key && (!drawn || (await sha256Hex(drawn.body)) !== s.drawn_sha256)) throw new Error('The stored drawing is not the one that was signed with.');
      return { n: s.place, name: s.name, signedName: s.signed_name, date: dayOf(s.signed_at), drawn: drawn?.body, answers: s.answers };
    }));
    const at = new Date(j.signed_at);
    return appendCertificate(await signedPages(sent.body, j.fields, signers, { title: j.title, at }), { document: `${j.number}, ${j.title}`, contentSha256: j.sent_sha256, at,
      signers: j.signers.map((s) => ({ name: s.name, email: s.email, method: s.method, signedAt: utc(s.signed_at), ip: s.ip, userAgent: s.user_agent, consentText: s.consent_text, openedAt: s.opened_at ? utc(s.opened_at) : null, evidenceSha256: s.evidence_sha256 })) });
  }
  /** Every minute: makes the signed copies that are due, and sends the emails that must arrive. The same signatures give the same bytes. */
  async function copies(limit = 3): Promise<number> {
    const store = await c.store();
    if (!store) return 0;
    let made = 0;
    for (const j of await c.rpc<Job[]>('sign_copies_take', { p_limit: limit })) {
      try {
        const pdf = await make(store, j), sha = await sha256Hex(pdf), key = `sign/signed/${j.id}/${sha.slice(0, 16)}.pdf`;
        await store.put(key, pdf, 'application/pdf');
        if (await c.rpc<boolean>('sign_copy_filed', { p_id: j.id, p_key: key, p_sha256: sha })) made++;
      } catch (e) {
        console.error(`sign-docs: the signed copy of ${j.number} was not made: ${(e as Error).name}`);
        await c.rpc('sign_copy_failed', { p_id: j.id, p_error: (e as Error).message.slice(0, 200) }).catch(() => undefined);
      }
    }
    await tell();
    return made;
  }
  /** Every hour: the PDFs of a document nobody signed, when the account of its signer was deleted. */
  async function clearFiles(): Promise<number> {
    const due = await c.rpc<Array<{ id: string; keys: string[] }>>('sign_files_due', {}), store = due.length ? await c.store() : null;
    if (!store) return 0;
    const gone: string[] = [];
    for (const d of due) try { for (const k of d.keys) await store.delete(k); gone.push(d.id); } catch { /* the next hour tries again */ }
    if (gone.length) await c.rpc('sign_files_gone', { p_ids: gone });
    return gone.length;
  }

  /** Once a day, in the morning: who has not signed yet gets a reminder by itself (sql/sign-docs-chase.sql.tmpl). */
  async function chase(): Promise<number> {
    const due = await c.rpc<SignMail[]>('sign_docs_chase', {});
    return due.length - (await send(due)).length;
  }

  /** Once a day: is every signature still what it was? If not, an Admin gets a To do. */
  async function check(): Promise<number> {
    const bad = await c.rpc<number | null>('sign_docs_chain_watch', {});
    if (bad !== null) console.error(`sign-docs: signature ${bad} does not match its evidence`);
    return bad === null ? 0 : 1;
  }

  // ---------------------------------------------------------------- the routes
  const ENDED = no(401, 'Your session ended. Sign in again.'), FOREIGN = no(403, 'This form was sent from another website, so it was not accepted. Open the site and try again.'), UNREAD = no(400, 'That could not be read. Try again.');
  return {
    page, copies, clearFiles, check, chase,
    /** Remind, link, withdraw, reopen or copy, for a caller that is not a browser form (a business's phone app). */
    act,
    /** The signer's page: `limited` after too many tries from one address, null when the link opens nothing. */
    async open(token: string, headers: Headers): Promise<SignPage | 'limited' | null> { return (await allowed('view', headers)) ? page(token) : 'limited'; },
    /** GET and POST /api/staff/sign-doc: the search of the signer (?q=) and the upload. */
    async staffList(req: Request, staff: S | null): Promise<Response> {
      if (!staff) return answer(ENDED);
      if (req.method === 'GET') return json({ people: await c.door(staff, 'staff_read', 'sign_people', { q: (new URL(req.url).searchParams.get('q') ?? '').slice(0, 60) }).catch(() => []) });
      if (c.crossSite(req)) return answer(FOREIGN);
      const max = MAX_MB * 1024 * 1024 + 64 * 1024;
      if (Number(req.headers.get('content-length') ?? '0') > max) return answer(no(413, `The file is larger than ${MAX_MB} MB.`));
      const b = await bodyOf(req, max).catch(() => null), form = b && (await new Response(b as Uint8Array<ArrayBuffer>, { headers: { 'content-type': req.headers.get('content-type') ?? '' } }).formData().catch(() => null));
      return answer(form ? await upload(staff, form) : no(400, 'The file could not be read. Try again.'));
    },
    /** GET and POST /api/staff/sign-doc/[id]: the PDF (?what=signed), and save, send, remind, link, withdraw, reopen, copy. */
    async staffDoc(req: Request, staff: S | null, id: string): Promise<Response> {
      if (!staff) return answer(ENDED);
      if (!ID.test(id)) return answer(no(404, 'That document was not found.'));
      if (req.method === 'GET') return download(await c.door<FileRef | null>(staff, 'staff_read', 'sign_doc_file', { id, what: new URL(req.url).searchParams.get('what') === 'signed' ? 'signed' : 'now' }).catch(() => null));
      if (c.crossSite(req)) return answer(FOREIGN);
      const b = await jsonOf(req, 200_000);
      return answer(!b ? UNREAD : b.what === 'save' ? await save(staff, id, b) : b.what === 'send' ? await sendDoc(staff, id, b.updated_at) : await act(staff, id, b));
    },
    /** GET and POST /api/sign/[token]: the PDF to read or the signed copy; that they saw it; the signature. */
    async signer(req: Request, token: string): Promise<Response> {
      if (!TOKEN.test(token)) return answer(no(404, GONE));
      if (req.method === 'GET') return (await allowed('file', req.headers)) ? download(await c.rpc<FileRef | null>('sign_page_file', { p_token: token })) : new Response('Too many downloads. Wait a little and try again.', { status: 429, headers: PRIVATE });
      if (c.crossSite(req)) return answer(FOREIGN);
      if (!(await allowed('act', req.headers))) return answer(no(429, 'Too many tries. Wait a little and try again.'));
      const b = await jsonOf(req, 900_000);
      if (!b) return answer(UNREAD);
      if (b.what === 'seen') { await c.rpc('sign_page', { p_token: token, p_seen: true }).catch(() => undefined); return json({ ok: true }); }
      const r = await sign(token, b, req.headers);
      if (r.ok) c.later?.(async () => { await copies().catch(() => undefined); });
      return answer(r);
    }
  };
}
