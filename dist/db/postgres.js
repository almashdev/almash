import { Jsonb } from "./repo.js";
// jsonb parameters. The driver asks the server for each parameter's type and JSON-encodes whatever it is given for a
// jsonb one, so a value that is ALREADY JSON text was encoded twice and arrived as a jsonb string, not an object.
// Every `$n::jsonb` is therefore sent as text (`$n::text::jsonb`), JSON-encoded here exactly once: a string at that
// position is taken as JSON text, anything else is encoded. Without a cast, a `jsonb(value)` wrapper is unwrapped and
// the driver encodes it once from the type the server describes.
export function jsonbSafe(text, params) {
    const out = params.map((p) => (p instanceof Jsonb ? p.value ?? null : p));
    const fixed = text.replace(/\$(\d+)::jsonb\b/g, (_m, n) => {
        const i = Number(n) - 1;
        if (i < out.length && out[i] !== null && out[i] !== undefined && typeof out[i] !== 'string')
            out[i] = JSON.stringify(out[i]);
        return `$${n}::text::jsonb`;
    });
    return { text: fixed, params: out };
}
const wrap = (pg) => ({
    async query(text, params = []) { const q = jsonbSafe(text, params); return (await pg.unsafe(q.text, q.params)); },
    transaction: (fn) => pg.begin((tx) => fn(wrap(tx)))
});
export async function postgresClient(url, opts = {}) {
    const mod = (await import('postgres'));
    const pg = mod.default(url, { max: 10, idle_timeout: 20, connect_timeout: 10, prepare: false, ...opts });
    return { ...wrap(pg), end: async () => { await pg.end?.(); } };
}
