// The investor portal's server side (kit investor/; reference platform release 50, 4300 and 4301). Framework-free:
// the business passes `call` (its server's call of app.investor(p_name, p), service role), its branding and a file
// link secret; the routes take a Request and return a Response, the page helpers take the session cookie's value.
// Every rule is in the database (sql/investor-portal.sql.tmpl); this module renders emails and signs links.
import { signFileUrl, checkFileUrl } from "../storage/links.js";
import { investorEmail } from "./email.js";
import { downloadName, isPdf, LIBRARY_MAX_BYTES, validLink } from "./library.js";
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha256Hex = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
/** A random token for a link or a session (32 bytes, base64url) and its SHA-256, the only part the database keeps. */
export async function newToken() {
    const b = crypto.getRandomValues(new Uint8Array(32));
    const token = btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return { token, sha256: await sha256Hex(token) };
}
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const base = (d) => (d.base ?? '/investor').replace(/\/$/, '');
/** The session cookie's name: __Host- (secure, whole site, no domain) outside local development. */
export const investorCookie = (d) => `${d.secure === false ? '' : '__Host-'}${d.slug.replace(/[^a-z0-9]/gi, '')}-investor`;
export const SESSION_MAX_AGE = 14 * 24 * 3600;
export function cookieFrom(req, d) {
    const name = investorCookie(d);
    for (const part of (req.headers.get('cookie') ?? '').split(';')) {
        const i = part.indexOf('=');
        if (i > 0 && part.slice(0, i).trim() === name) {
            const v = part.slice(i + 1).trim();
            return TOKEN.test(v) ? v : null;
        }
    }
    return null;
}
const setCookie = (d, v, maxAge) => `${investorCookie(d)}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${d.secure === false ? '' : '; Secure'}`;
const noStore = { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow' };
const redirect = (to, extra = {}) => new Response(null, { status: 303, headers: { ...noStore, location: to, ...extra } });
const abs = (d, path) => new URL(path, d.brand.origin).toString();
// ------------------------------------------------------------------ pages
/** The signed-in investor, or null (no cookie, or the session ended, expired or the investor was paused). */
export async function investorMe(d, cookie) {
    if (!cookie || !TOKEN.test(cookie))
        return null;
    return d.call('me', { session: await sha256Hex(cookie) }).catch(() => null);
}
export async function investorLibrary(d, cookie) {
    return d.call('library', { session: await sha256Hex(cookie) });
}
export async function investorNoticesRead(d, cookie) {
    await d.call('notices_read', { session: await sha256Hex(cookie) }).catch(() => undefined);
}
// ------------------------------------------------------------------ routes (Request in, Response out)
/** POST sign-in form (email): always "check your email", whether or not the address is an investor's. */
export async function signInPost(d, req) {
    const f = await req.formData().catch(() => null);
    const email = String(f?.get('email') ?? '').trim().slice(0, 254);
    if (!/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(email))
        return redirect(`${base(d)}/sign-in?error=email`);
    const t = await newToken();
    const m = investorEmail(d.brand, { kind: 'sign_in', link: abs(d, `${base(d)}/in/${t.token}`) });
    await d.call('sign_in_request', { email, link_sha256: t.sha256, subject: m.subject, html: m.html, text: m.text }).catch(() => undefined);
    return redirect(`${base(d)}/sign-in?sent=1`);
}
/** GET the emailed link: a used, expired or unknown link goes back to sign-in; a good one starts a 14-day session. */
export async function linkGet(d, token) {
    if (!TOKEN.test(token))
        return redirect(`${base(d)}/sign-in?error=link`);
    const s = await newToken();
    const r = await d.call('sign_in_use', { link_sha256: await sha256Hex(token), session_sha256: s.sha256 }).catch(() => ({ ok: false }));
    if (!r.ok)
        return redirect(`${base(d)}/sign-in?error=link`);
    return redirect(base(d), { 'set-cookie': setCookie(d, s.token, SESSION_MAX_AGE) });
}
export async function signOutPost(d, req) {
    const c = cookieFrom(req, d);
    if (c)
        await d.call('sign_out', { session: await sha256Hex(c) }).catch(() => undefined);
    return redirect(`${base(d)}/sign-in?out=1`, { 'set-cookie': setCookie(d, '', 0) });
}
/** GET a document: the database checks the session; a PDF gets a 5-minute signed link, a deck its own https link. */
export async function documentGet(d, req, item) {
    const c = cookieFrom(req, d);
    if (!c)
        return redirect(`${base(d)}/sign-in`);
    if (!UUID.test(item))
        return new Response('Not found', { status: 404, headers: noStore });
    const f = await d.call('library_file', { session: await sha256Hex(c), item }).catch(() => null);
    if (!f)
        return new Response('Not found', { status: 404, headers: noStore });
    if (f.file_kind === 'link')
        return f.link_url && validLink(f.link_url) ? redirect(f.link_url) : new Response('Not found', { status: 404, headers: noStore });
    return redirect(await signFileUrl(d.fileSecret, 'GET', f.version_id, { ttlSeconds: 300, filename: downloadName(f.title, f.version), base: `${base(d)}/file` }));
}
/** GET the signed file link: the signature (version, expiry, name) is checked before the database is asked. */
export async function fileGet(d, req, version) {
    const q = new URL(req.url).searchParams;
    if (!UUID.test(version) || !(await checkFileUrl(d.fileSecret, 'GET', version, q)))
        return new Response('This link has expired. Open the document again from your portal.', { status: 403, headers: noStore });
    const f = await d.call('file_signed', { version }).catch(() => null);
    if (!f)
        return new Response('Not found', { status: 404, headers: noStore });
    const bytes = Uint8Array.from(atob(f.b64), (ch) => ch.charCodeAt(0));
    const name = q.get('fn') || downloadName(f.title, f.version);
    return new Response(bytes, { status: 200, headers: { ...noStore, 'content-type': 'application/pdf', 'content-length': String(bytes.length), 'content-disposition': `inline; filename="${name.replace(/[^\w.-]/g, '-')}"`, 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' } });
}
// ------------------------------------------------------------------ Admin (the staff id comes from the verified staff session)
export const adminRead = (d, staff) => d.call('admin', { staff });
const said = (e) => (e instanceof Error ? e.message.replace(/^.*?ERROR:\s*/, '') : 'That did not work. Try again.');
async function sendLink(d, staff, id, name) {
    const t = await newToken();
    const m = investorEmail(d.brand, { kind: 'invite', name, link: abs(d, `${base(d)}/in/${t.token}`) });
    await d.call('investor_link', { staff, id, link_sha256: t.sha256, subject: m.subject, html: m.html, text: m.text });
}
/** Add an investor (and email the portal link), or change one (name, email, status, note). */
export async function adminSaveInvestor(d, staff, form) {
    try {
        const id = String(form.get('id') ?? '');
        const p = { staff };
        for (const k of ['name', 'email', 'status', 'note']) {
            const v = form.get(k);
            if (v !== null)
                p[k] = String(v).trim().slice(0, k === 'note' ? 500 : 254);
        }
        if (id) {
            if (!UUID.test(id))
                return { ok: false, message: 'Unknown investor.' };
            p.id = id;
        }
        const r = await d.call('investor_save', p);
        if (!id && r.status === 'active') {
            await sendLink(d, staff, r.id, r.name);
            return { ok: true, message: 'The investor was added and sent a sign-in link.' };
        }
        return { ok: true, message: 'Saved.' };
    }
    catch (e) {
        return { ok: false, message: said(e) };
    }
}
export async function adminSendLink(d, staff, form) {
    try {
        const id = String(form.get('id') ?? ''), name = String(form.get('name') ?? '');
        if (!UUID.test(id))
            return { ok: false, message: 'Unknown investor.' };
        await sendLink(d, staff, id, name);
        return { ok: true, message: 'Sign-in link sent.' };
    }
    catch (e) {
        return { ok: false, message: said(e) };
    }
}
/** Add a document or a new version of one (a PDF under 20 MB, or an https link); every active investor is emailed. */
export async function adminSaveDocument(d, staff, form) {
    try {
        const item = String(form.get('item') ?? '');
        const p = { staff };
        if (item) {
            if (!UUID.test(item))
                return { ok: false, message: 'Unknown document.' };
            p.item = item;
        }
        const title = String(form.get('title') ?? '').trim().slice(0, 120);
        const kind = String(form.get('kind') ?? '').trim();
        const kindLabel = String(form.get('kind_label') ?? '').trim().slice(0, 60);
        const note = String(form.get('note') ?? '').trim().slice(0, 500);
        if (title)
            p.title = title;
        if (!item) {
            if (title.length < 3)
                return { ok: false, message: 'Give the document a title.' };
            if (kind === '_new') {
                if (kindLabel.length < 2)
                    return { ok: false, message: 'Name the new section.' };
                p.kind_label = kindLabel;
            }
            else
                p.kind = kind;
        }
        if (note)
            p.note = note;
        const file = form.get('file');
        const link = String(form.get('link_url') ?? '').trim();
        if (file && typeof file === 'object' && 'arrayBuffer' in file && file.size > 0) {
            const blob = file;
            if (blob.size > LIBRARY_MAX_BYTES)
                return { ok: false, message: 'The PDF must be under 20 MB.' };
            const bytes = new Uint8Array(await blob.arrayBuffer());
            if (!isPdf(bytes))
                return { ok: false, message: 'Upload a PDF, or give a link to the deck.' };
            p.file_kind = 'pdf';
            p.b64 = Buffer.from(bytes).toString('base64');
        }
        else if (link) {
            if (!validLink(link))
                return { ok: false, message: 'The link must start with https://' };
            p.file_kind = 'link';
            p.link_url = link;
        }
        else
            return { ok: false, message: 'Choose a PDF or give a link to the deck.' };
        const r = await d.call('library_save', p);
        const date = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
        const rows = r.told.map((t) => ({ investor: t.id, ...investorEmail(d.brand, { kind: 'document_updated', name: t.name, title: r.title, section: r.kind, version: r.version, date, link: abs(d, `${base(d)}/documents`) }) }));
        if (rows.length)
            await d.call('mail', { staff, rows: rows.map((x) => ({ investor: x.investor, subject: x.subject, html: x.html, text: x.text })) });
        return { ok: true, message: `Version ${r.version} of ${r.title} is in the library${rows.length ? `; ${rows.length} investor${rows.length === 1 ? '' : 's'} told` : ''}.` };
    }
    catch (e) {
        return { ok: false, message: said(e) };
    }
}
export async function adminArchive(d, staff, form) {
    try {
        const item = String(form.get('item') ?? '');
        if (!UUID.test(item))
            return { ok: false, message: 'Unknown document.' };
        const archived = String(form.get('archived') ?? 'true') !== 'false';
        await d.call('library_archive', { staff, item, archived });
        return { ok: true, message: archived ? 'Hidden from investors.' : 'Shown to investors again.' };
    }
    catch (e) {
        return { ok: false, message: said(e) };
    }
}
/** GET any version for an Admin (the business checks the staff session first and passes its id). */
export async function adminVersionGet(d, staff, version) {
    if (!UUID.test(version))
        return new Response('Not found', { status: 404, headers: noStore });
    const v = await d.call('admin_version', { staff, version }).catch(() => null);
    if (!v)
        return new Response('Not found', { status: 404, headers: noStore });
    if (v.file_kind === 'link')
        return v.link_url && validLink(v.link_url) ? redirect(v.link_url) : new Response('Not found', { status: 404, headers: noStore });
    return redirect(await signFileUrl(d.fileSecret, 'GET', v.version_id, { ttlSeconds: 300, base: `${base(d)}/file` }));
}
