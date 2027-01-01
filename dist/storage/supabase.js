import { safeKey } from "./s3.js";
export function supabaseStore(c, fetcher = fetch) {
    const base = c.url.replace(/\/$/, ''), auth = { authorization: `Bearer ${c.serviceKey}`, apikey: c.serviceKey };
    const object = (k) => `${base}/object/${encodeURIComponent(c.bucket)}/${safeKey(k).split('/').map(encodeURIComponent).join('/')}`;
    // Storage answers a missing file or bucket with 400 or 404 and says which in the body
    const missing = async (r) => (r.status === 400 || r.status === 404) && /not.?found/i.test(await r.text());
    const makeBucket = async () => {
        const r = await fetcher(`${base}/bucket`, { method: 'POST', headers: { ...auth, 'content-type': 'application/json' }, body: JSON.stringify({ id: c.bucket, name: c.bucket, public: false }) });
        if (!r.ok && !/duplicate|already exists/i.test(await r.text()))
            throw new Error(`storage bucket answered ${r.status}`);
    };
    return {
        async put(k, body, contentType) {
            const send = () => fetcher(object(k), { method: 'POST', headers: { ...auth, 'content-type': contentType, 'x-upsert': 'true' }, body: body });
            let r = await send();
            if (!r.ok && await missing(r)) {
                await makeBucket();
                r = await send();
            }
            if (!r.ok)
                throw new Error(`storage put answered ${r.status}`);
        },
        async get(k) {
            const r = await fetcher(object(k), { headers: auth });
            if (r.ok)
                return { body: new Uint8Array(await r.arrayBuffer()), contentType: r.headers.get('content-type') ?? 'application/octet-stream' };
            if (await missing(r))
                return null;
            throw new Error(`storage get answered ${r.status}`);
        },
        async delete(k) {
            const r = await fetcher(object(k), { method: 'DELETE', headers: auth });
            if (!r.ok && !await missing(r))
                throw new Error(`storage delete answered ${r.status}`);
        }
    };
}
