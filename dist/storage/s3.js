import { sigV4, sha256Hex } from "../email/ses.js";
import { imageSniff, isPdf } from "../security/file-sniff.js";
/** Keys are plain paths: no dots segments, no leading slash, no backslash. Throws on anything else. */
export function safeKey(k) {
    if (!k || k.startsWith('/') || k.includes('\\') || k.split('/').some((s) => s === '' || s === '.' || s === '..') || k.length > 400)
        throw new Error(`unsafe storage key: ${k.slice(0, 80)}`);
    return k;
}
export function s3Store(c, fetcher = fetch) {
    const url = (k) => `${c.endpoint.replace(/\/$/, '')}/${c.bucket}/${safeKey(k).split('/').map(encodeURIComponent).join('/')}`;
    const signed = async (method, k, body, contentType) => {
        const u = url(k);
        const payload = body ? await sha256Hex(body) : await sha256Hex('');
        const h = await sigV4({ method, url: u, region: c.region ?? 'auto', service: 's3', accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, headers: { 'x-amz-content-sha256': payload, ...(contentType ? { 'content-type': contentType } : {}) } });
        return fetcher(u, { method, headers: h, body: body });
    };
    return {
        async put(k, body, contentType) { const r = await signed('PUT', k, body, contentType); if (!r.ok)
            throw new Error(`storage put answered ${r.status}`); },
        async get(k) { const r = await signed('GET', k); if (r.status === 404)
            return null; if (!r.ok)
            throw new Error(`storage get answered ${r.status}`); return { body: new Uint8Array(await r.arrayBuffer()), contentType: r.headers.get('content-type') ?? 'application/octet-stream' }; },
        async delete(k) { const r = await signed('DELETE', k); if (!r.ok && r.status !== 404)
            throw new Error(`storage delete answered ${r.status}`); }
    };
}
export class MemoryStore {
    files = new Map();
    async put(k, body, contentType) { this.files.set(safeKey(k), { body, contentType }); }
    async get(k) { return this.files.get(safeKey(k)) ?? null; }
    async delete(k) { this.files.delete(safeKey(k)); }
}
/** Check the bytes really are what the name says before storing (a script named .png is refused). Images and PDFs only. */
export async function putChecked(store, key, body, claimedType) {
    const img = imageSniff(body);
    const mime = img.png ? 'image/png' : img.jpg ? 'image/jpeg' : isPdf(body) ? 'application/pdf' : null;
    if (!mime)
        return { ok: false, message: 'That file type is not accepted. Use a PNG, JPG or PDF.' };
    if (claimedType && claimedType !== mime)
        return { ok: false, message: 'The file does not match its type.' };
    await store.put(key, body, mime);
    return { ok: true };
}
