import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRepo, DbError } from '../db/repo.ts';
import { postgresClient } from '../db/postgres.ts';
import { sha256Hex } from '../esign/index.ts';
import { MemoryStore } from '../storage/s3.ts';
import type { SignMail } from './emails.ts';
import type { DocView, SignPage } from './model.ts';
import { samplePdf } from './sample.ts';
import { createSignDocs } from './server.ts';

// A document from the upload to the filed copy, through the routes a business serves, against sql/sign-docs.sql.tmpl with
// files in memory. Runs when KIT_TEST_PGURL points at a database that has the kit templates (npm run test:sql runs it).
const url = process.env.KIT_TEST_PGURL;
test('upload, send, two people sign, one copy is filed', { skip: !url && 'KIT_TEST_PGURL is not set' }, async (t) => {
  const sql = await postgresClient(url!, { max: 3, onnotice: () => {} });
  try {
    if (!(await sql.query<{ ok: boolean }>(`select to_regclass('app.sign_doc') is not null as ok`))[0]!.ok) { t.skip('the database has no kit templates'); return; }
    const db = createRepo(sql), store = new MemoryStore(), run = randomUUID().slice(0, 8), admin = randomUUID(), out: Array<SignMail & { url: string }> = [];
    let away = false, down = false;
    const rpc = <T>(fn: string, args: Record<string, unknown>) => db.rpc<T>(fn, args);
    await sql.query(`insert into app.staff (id, email, name, role, owner) values ($1, $2, 'Doc Tester', 'admin', true)`, [admin, `doc-${run}@example.test`]);
    const docs = createSignDocs<string>({ door: (staff, _kind, name, p) => rpc('sign_docs_door', { p_name: name, p, p_staff: staff, p_role: 'admin' }), rpc, store: () => store, mail: async (m) => { if (down || (away && m.to.startsWith('pat'))) return false; out.push(m); return true; },
      isRefusal: (e) => e instanceof DbError, origin: () => 'https://example.test', crossSite: (r) => r.headers.get('sec-fetch-site') === 'cross-site', clientIp: () => `203.0.113.${run}`, salt: 'test', timeZone: 'America/Toronto', base: '/staff/documents' });
    const said = async <T = Record<string, unknown>>(r: Response) => ({ status: r.status, ...((await r.json()) as T) }) as T & { status: number; ok?: boolean; message?: string };
    const post = (body: object, headers: Record<string, string> = {}) => new Request('https://example.test/api', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), get = (q = '') => new Request(`https://example.test/api${q}`);
    const up = (file: Uint8Array) => { const f = new FormData(); f.set('title', 'Delivery agreement'); f.set('file', new File([file as Uint8Array<ArrayBuffer>], 'a.pdf', { type: 'application/pdf' })); f.set('signers', JSON.stringify([{ name: 'Sam Sample', email: `sam-${run}@example.test` }, { name: 'Pat Press', email: `pat-${run}@example.test` }])); return new Request('https://example.test/api', { method: 'POST', body: f }); };

    assert.equal((await docs.staffList(up(await samplePdf()), null)).status, 401);
    assert.equal((await docs.staffList(post({}, { 'sec-fetch-site': 'cross-site' }), admin)).status, 403);
    assert.equal((await said(await docs.staffList(up(Buffer.from('hello')), admin))).status, 415);
    const { id } = await said<{ id: string }>(await docs.staffList(up(await samplePdf()), admin));
    assert.ok(id);
    const place = (fid: string, kind: string, n: number, y: number, more = {}) => ({ id: fid, kind, who: 'signer', n, page: 1, x: 0.2, y, w: 0.4, h: 0.05, ...more });
    const saved = await said<{ updated_at: string }>(await docs.staffDoc(post({ what: 'save', fields: [place('a', 'text', 0, 0.2, { h: 0.02, label: 'Home address', required: true }), place('s', 'signature', 0, 0.5), place('p', 'signature', 1, 0.7), place('u', 'text', 0, 0.3, { who: 'us', value: 'Unit 4' })] }), admin, id));
    // the email to one of them is refused by the mail service: staff hear it, and may send it again at once
    away = true;
    const sent = await said<{ lost: string[] }>(await docs.staffDoc(post({ what: 'send', updated_at: saved.updated_at }), admin, id));
    assert.deepEqual([sent.ok, sent.lost], [true, ['Pat Press']]);
    away = false;
    const view = () => rpc<DocView>('sign_docs_door', { p_name: 'sign_doc', p: { id }, p_staff: admin, p_role: 'admin' });
    const pat = (await view()).signers[1]!;
    assert.equal(pat.can_remind, true);
    assert.deepEqual((await said<{ lost: string[] }>(await docs.staffDoc(post({ what: 'remind', signer: pat.id }), admin, id))).lost, []);
    const link = (who: string) => out.findLast((m) => m.to.startsWith(who))!.url.split('/').pop()!, sam = link('sam');
    assert.match(out[0]!.vars.due_on!, /^[A-Z][a-z]+ \d+, 20\d\d$/);

    // the signer
    assert.equal((await docs.signer(get(), '0'.repeat(64))).status, 404);
    const page = (await docs.open(sam, new Headers())) as Exclude<SignPage, { status: 'expired' }>, file = await docs.signer(get(), sam);
    assert.equal(file.headers.get('content-type'), 'application/pdf');
    assert.equal(await sha256Hex(new Uint8Array(await file.arrayBuffer())), page.file_sha256);
    await docs.signer(post({ what: 'seen' }), sam);
    assert.equal((await view()).state, 'opened');
    const sign = (over = {}) => post({ method: 'typed', signed_name: 'Sam Sample', consent: true, file_sha256: page.file_sha256, values: { a: '12 King St' }, ...over });
    assert.match((await said(await docs.signer(sign({ values: {} }), sam))).message!, /Fill in Home address/);
    assert.match((await said(await docs.signer(sign({ values: { a: 'words '.repeat(80) } }), sam))).message!, /does not fit/);
    assert.match((await said(await docs.signer(sign({ method: 'drawn', drawing: 'data:image/png;base64,AAAA' }), sam))).message!, /Draw your signature/);
    assert.equal((await docs.signer(post({}, { 'sec-fetch-site': 'cross-site' }), sam)).status, 403);
    assert.equal((await said(await docs.signer(sign(), sam))).ok, true);
    assert.equal(await docs.copies(20), 0, 'no copy before everyone has signed');
    assert.equal((await said(await docs.signer(sign({ signed_name: 'Pat Press', values: {} }), link('pat')))).ok, true);

    // the copy: a broken store is tried again, then it is filed once and everyone hears of it
    const real = store.put.bind(store); store.put = async () => { throw new Error('away'); };
    assert.equal(await docs.copies(20), 0);
    store.put = real; await sql.query(`update app.sign_doc set copy_after = now() where id = $1`, [id]);
    // the mail service is away at that moment: the emails are kept and go out later, once
    const before = out.length; down = true;
    assert.equal(await docs.copies(20), 1);
    assert.equal(out.length, before); down = false;
    await docs.copies(20); assert.equal(out.length, before, 'not before their time');
    await sql.query(`update app.sign_doc_notice set try_at = now() where doc_id = $1`, [id]);
    await docs.copies(20); await docs.copies(20);
    assert.equal(out.length, before + 3);
    assert.equal(await docs.check(), 0);
    const done = await docs.staffDoc(get('?what=signed'), admin, id), body = Buffer.from(await done.arrayBuffer());
    assert.equal(done.status, 200); assert.ok(body.length > 2000); assert.match(done.headers.get('content-disposition')!, /DOC-\d+-signed\.pdf/);
    assert.deepEqual(out.slice(-3).map((m) => m.code), ['document_signed', 'document_signed', 'staff_document_signed']);
    assert.equal(out.at(-1)!.url, `https://example.test/staff/documents/${id}`);
    assert.ok(Buffer.from(await (await docs.signer(get(), sam)).arrayBuffer()).equals(body), 'the link of the first email opens the signed copy');
    // a file changed in storage is not shown as the signed one
    for (const [k, f] of store.files) if (k.startsWith('sign/signed/')) store.files.set(k, { ...f, body: Buffer.from('%PDF-1.7 other') });
    const log = console.error; console.error = () => {};
    assert.equal((await docs.staffDoc(get('?what=signed'), admin, id)).status, 409);
    console.error = log;
  } finally { await sql.end(); }
});
