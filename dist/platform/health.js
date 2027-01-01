const withTimeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.then((v) => { clearTimeout(t); res(v); }, (e) => { clearTimeout(t); rej(e); }); });
export async function health(checks, version, budgetMs = 3000) {
    const out = [];
    for (const c of checks) {
        try {
            const r = await withTimeout(c.run(), budgetMs);
            const ok = typeof r === 'boolean' ? r : r.ok;
            out.push({ name: c.name, ok, ...(typeof r === 'object' && r.note ? { note: r.note } : {}) });
        }
        catch {
            out.push({ name: c.name, ok: false });
        }
    }
    const ok = checks.every((c, i) => out[i].ok || c.critical === false);
    return { ok, checks: out, version };
}
export async function healthResponse(checks, version) {
    const r = await health(checks, version);
    return new Response(JSON.stringify(r), { status: r.ok ? 200 : 503, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
