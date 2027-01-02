// The brand's route behind the Report a bug button, whole: the report with its pictures in one form (as always), one picture
// ahead of its report (the upload queue), and the report whose pictures are there already. Node only.
import { createHash } from 'node:crypto';
import { isRawDbError } from "../db/friendly.js";
import { MAX_SHOT_BYTES, imageKind } from "./logs.js";
import { bugShotKey, readBugReport } from "./server.js";
import { storeOnce, uploadKey } from "../uploads/server.js";
const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp' };
/** The same person and key always give the same id, and nobody else's key gives it: a retry lands on its own report, and no one can
 *  put a picture in another person's. */
export function bugId(owner, key, more = '') {
    const h = createHash('sha256').update(`bug\n${owner}\n${key}\n${more}`).digest('hex');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
/** The pictures a report names, in its own folder only; the database checks them again. */
export function storedShots(reportId, raw) {
    return (Array.isArray(raw) ? raw : []).slice(0, 6).flatMap((s) => {
        const m = /^bug-reports\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.(png|jpg|webp)$/.exec(String(s?.path ?? '')), bytes = Number(s?.bytes);
        return m && m[1] === reportId && Number.isInteger(bytes) && bytes > 0 && bytes <= MAX_SHOT_BYTES ? [{ path: m[0], mime: MIME[m[3]], bytes, kind: s?.kind === 'auto' ? 'auto' : 'upload' }] : [];
    });
}
class No extends Error {
}
/** The database's written refusals (sql/bug-report.sql.tmpl): final, so the queue tells the person and stops. Anything else is worth another try. */
const refusal = (e) => {
    if (e instanceof No)
        return e.message;
    const { code, message } = (e ?? {});
    return (code === '54000' || code === '22023') && typeof message === 'string' && message && !isRawDbError({ code, message }) ? message : null;
};
const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const no = (message, status) => json({ ok: false, message }, status);
export function createBugReportRoute(d) {
    return async (req) => {
        const who = await d.staff(req);
        if (!who)
            return no('Sign in again to send a report.', 401);
        const form = await req.formData().catch(() => null), report = form?.get('report');
        if (form && report === null)
            return shot(who, form, req);
        const r = await readBugReport(form, { origin: d.origin, portals: d.portals, schema: d.schema, build: d.build, userAgent: req.headers.get('user-agent') });
        if (!r.ok)
            return no(r.message, r.status);
        let sent = {};
        try {
            sent = JSON.parse(String(report));
        }
        catch { /* readBugReport answered */ }
        const group = d.rpc ? uploadKey(typeof sent.group === 'string' ? sent.group : null) : null;
        const id = group ? bugId(who.id, group) : r.report.id, shots = group ? storedShots(id, sent.stored) : [];
        const own = [];
        const save = async () => {
            for (const s of r.shots) {
                const path = bugShotKey(id, s.ext);
                own.push(path);
                await d.put(path, s.bytes, s.mime);
                shots.push({ path, mime: s.mime, bytes: s.bytes.length, kind: s.kind });
            }
            const made = await d.create(who, { ...r.report, id, screenshots: shots.slice(0, 6) });
            if (!made.ok)
                throw new No(made.message);
            return { number: made.number ?? null };
        };
        try {
            const done = d.rpc ? await storeOnce(d.rpc, { owner: who.id, place: 'bug-report', key: group }, save) : { ok: true, answer: await save() };
            return done.ok ? json({ ok: true, data: done.answer }) : no('The report is being saved.', 503);
        }
        catch (e) {
            const why = refusal(e);
            if (!why)
                return no('The report could not be saved just now. Send it again in a minute.', 503);
            if (d.drop)
                await Promise.allSettled(own.map(async (path) => d.drop(path)));
            return no(why, 422);
        }
    };
    async function shot(who, form, req) {
        const f = form.get('shot'), group = uploadKey(String(form.get('group') ?? '')), key = uploadKey(req.headers);
        if (!d.rpc || !group || !key || !f || typeof f === 'string')
            return no('The report is missing.', 400);
        if (f.size > MAX_SHOT_BYTES)
            return no('Each picture must be under 5 MB.', 413);
        if (d.room && !(await d.room(who)))
            return no('That is a lot of pictures. Wait an hour, then add the rest.', 429);
        const bytes = new Uint8Array(await f.arrayBuffer()), k = imageKind(bytes);
        if (!k)
            return no('Pictures must be PNG, JPEG or WebP images.', 400);
        try {
            const done = await storeOnce(d.rpc, { owner: who.id, place: 'bug-shot', key }, async () => {
                const path = `bug-reports/${bugId(who.id, group)}/${bugId(who.id, group, key)}.${k.ext}`;
                await d.put(path, bytes, k.mime);
                return { shot: { path, mime: k.mime, bytes: bytes.length, kind: form.get('kind') === 'auto' ? 'auto' : 'upload' } };
            });
            return done.ok ? json({ ok: true, data: done.answer }) : no('The picture is being saved.', 503);
        }
        catch {
            return no('The picture could not be saved just now.', 503);
        }
    }
}
