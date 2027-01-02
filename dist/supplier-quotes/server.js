import { randomUUID } from 'node:crypto';
import { bodyOf, jsonOf } from "../sign-docs/server.js";
import { putChecked } from "../storage/s3.js";
const MAX_MB = 10, HEAD = { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' };
const DO = { item: 'sourcing_item_save', supplier: 'sourcing_supplier_save', quote: 'sourcing_quote_save', confirm: 'sourcing_quote_confirm', aside: 'sourcing_quote_aside' };
const say = (status, message) => Response.json({ ok: false, message }, { status, headers: HEAD });
const TYPE = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };
/** One route, GET and POST /api/staff/supplier-quotes: ?file=<quote> gives its file; a POST saves ({what, ...} as JSON, or a form with `quote` and `file`). */
export function createSupplierQuotes(c) {
    return async function handle(req, staff) {
        if (!staff)
            return say(401, 'Your session ended. Sign in again.');
        if (req.method === 'GET') {
            const r = await c.door(staff, 'staff_read', 'sourcing_file', { id: new URL(req.url).searchParams.get('file') ?? '' }).catch(() => null);
            const f = r && (await (await c.store()).get(r.key).catch(() => null));
            if (!f)
                return say(404, 'That file was not found.');
            return new Response(f.body, { headers: { ...HEAD, 'content-type': TYPE[r.key.split('.').pop()] ?? 'application/octet-stream', 'content-disposition': `inline; filename="quote.${r.key.split('.').pop()}"` } });
        }
        if (c.crossSite(req))
            return say(403, 'This form was sent from another website, so it was not accepted. Open the site and try again.');
        const type = req.headers.get('content-type') ?? '';
        let p, file = null;
        if (type.startsWith('multipart/form-data')) {
            if (Number(req.headers.get('content-length') ?? '0') > (MAX_MB + 1) * 1024 * 1024)
                return say(413, `The file is larger than ${MAX_MB} MB.`);
            const b = await bodyOf(req, (MAX_MB + 1) * 1024 * 1024).catch(() => null), form = b && (await new Response(b, { headers: { 'content-type': type } }).formData().catch(() => null));
            const f = form?.get('file');
            file = f instanceof File && f.size > 0 ? f : null;
            try {
                p = JSON.parse(String(form?.get('quote')));
            }
            catch {
                p = null;
            }
            if (p)
                p.what = 'quote';
        }
        else
            p = await jsonOf(req, 100_000);
        const what = String(p?.what), name = Object.hasOwn(DO, what) ? DO[what] : undefined;
        if (!p || !name)
            return say(400, 'That could not be read. Try again.');
        const { what: _what, file_key: _key, ...rest } = p; // where a file is kept is said by the server only
        let key = null;
        try {
            if (file) {
                if (file.size > MAX_MB * 1024 * 1024)
                    return say(413, `The file is larger than ${MAX_MB} MB.`);
                const bytes = new Uint8Array(await file.arrayBuffer()), ext = bytes[0] === 0x25 ? 'pdf' : bytes[0] === 0x89 ? 'png' : 'jpg', now = new Date().toISOString();
                const at = `quotes/${now.slice(0, 4)}/${now.slice(5, 7)}/${randomUUID()}.${ext}`, put = await putChecked(await c.store(), at, bytes, file.type);
                if (!put.ok)
                    return say(415, put.message);
                key = at;
            }
            return Response.json(await c.door(staff, 'staff_do', name, key ? { ...rest, file_key: key } : rest), { headers: HEAD });
        }
        catch (e) {
            if (c.isRefusal(e)) { // refused, so nothing points at its file; after any other error the save may have worked
                if (key)
                    await (await c.store()).delete(key).catch(() => undefined);
                return say(422, e.message);
            }
            console.error(`supplier quotes: ${e instanceof Error ? e.name : 'error'}`);
            return say(500, 'That did not save. Try again in a moment.');
        }
    };
}
