import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'data', 'place-data');
const cache = new Map();
/** Read one dataset file; null when the file is not there yet (the blocks that need it stay hidden). */
export function dataset(id, dir = DIR) {
    const key = `${dir}:${id}`;
    if (cache.has(key))
        return cache.get(key);
    const f = path.join(dir, `${id}.json`);
    let d = null;
    if (existsSync(f)) {
        d = JSON.parse(readFileSync(f, 'utf8'));
        if (!d.source?.name || !d.source.url)
            throw new Error(`dataset ${id} has no source`);
    }
    cache.set(key, d);
    return d;
}
/** The row for a place, or its parent's row (flagged) when the place has none. */
export function rowOf(c, id) {
    const d = c.data(id);
    if (!d)
        return null;
    const own = d.rows[c.place.slug];
    if (own)
        return { row: own, source: d.source, fallback: false };
    const p = c.place.parent ? d.rows[c.place.parent] : undefined;
    return p ? { row: p, source: d.source, fallback: true } : null;
}
export const makeCtx = (place, nearby, dir) => ({ place, nearby, data: (id) => dataset(id, dir) });
