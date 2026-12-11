export const SORT_KEYS = ['newest', 'oldest', 'active', 'az'];
export const SORT_LABEL = { newest: 'Newest first', oldest: 'Oldest first', active: 'Recently active', az: 'A to Z' };
/** The ?sort= value as a sort, or null (anything else is ignored). */
export function parseSort(v) {
    return SORT_KEYS.includes(v) ? v : null;
}
/** The first field of a row that names when it began / when it was last active / what it is called. */
export const CREATED_KEYS = ['created_at', 'joined_at', 'applied_at', 'submitted_at', 'requested_at', 'first_seen_at', 'added_at', 'invited_at', 'started_at', 'asked_at', 'sent_at', 'signed_at', 'since'];
export const ACTIVE_KEYS = ['last_active_at', 'last_activity_at', 'last_sign_in_at', 'last_seen_at', 'last_contact_at', 'last_message_at', 'updated_at', 'last_at'];
export const NAME_KEYS = ['full_name', 'legal_name', 'name', 'title', 'label', 'company', 'vehicle_name', 'car', 'email'];
const has = (r, k) => r[k] !== undefined && r[k] !== null && r[k] !== '';
/** Which fields the rows can be sorted by (the first key that any row carries). */
export function sortFields(rows) {
    const pick = (keys) => keys.find((k) => rows.some((r) => has(r, k))) ?? null;
    return { created: pick(CREATED_KEYS), active: pick(ACTIVE_KEYS), name: pick(NAME_KEYS) };
}
/** The sorts a list offers: Newest/Oldest need a start time (or an activity time), Recently active an activity time, A to Z a name. */
export function sortOptions(f) {
    const out = [];
    if (f.created || f.active)
        out.push('newest', 'oldest');
    if (f.active)
        out.push('active');
    if (f.name && out.length)
        out.push('az');
    return out;
}
const time = (v) => {
    if (typeof v === 'number')
        return v;
    if (typeof v !== 'string' || !v)
        return null;
    const t = Date.parse(v.length === 10 ? `${v}T12:00:00Z` : v);
    return Number.isNaN(t) ? null : t;
};
/** One row's sort values (numbers and a lowercase name, safe to pass to the browser). */
export function valuesOf(r, f) {
    const c = time(f.created ? r[f.created] : null) ?? time(f.active ? r[f.active] : null);
    const a = time(f.active ? r[f.active] : null) ?? time(f.created ? r[f.created] : null);
    const nv = f.name ? r[f.name] : null;
    return { c, a, n: nv === null || nv === undefined || nv === '' ? null : String(nv).toLowerCase() };
}
/** Order items by a sort; rows without the value go last; ties keep their order. */
export function sortItems(items, sort, get) {
    if (!sort)
        return [...items];
    const idx = new Map(items.map((x, i) => [x, i]));
    const cmp = (a, b) => {
        if (sort === 'az') {
            const x = get(a).n, y = get(b).n;
            if (x === null || y === null)
                return x === y ? 0 : x === null ? 1 : -1;
            return x.localeCompare(y, 'en', { numeric: true, sensitivity: 'base' });
        }
        const k = sort === 'active' ? 'a' : 'c';
        const x = get(a)[k], y = get(b)[k];
        if (x === null || y === null)
            return x === y ? 0 : x === null ? 1 : -1;
        return sort === 'oldest' ? x - y : y - x;
    };
    return [...items].sort((a, b) => cmp(a, b) || (idx.get(a) - idx.get(b)));
}
/** Sort plain rows by the fields they carry. */
export function sortRows(rows, sort, f) {
    const fields = f ?? sortFields(rows);
    return sortItems(rows, sort, (r) => valuesOf(r, fields));
}
/** For a list ordered in SQL: the column and direction a sort asks for (the columns this list has), else the default. */
export function sqlOrder(sort, cols, fallback = 'newest') {
    const s = parseSort(sort) ?? fallback;
    if (s === 'az' && cols.name)
        return { order: cols.name, asc: true };
    if (s === 'active' && cols.active)
        return { order: cols.active, asc: false };
    return { order: cols.created, asc: s === 'oldest' };
}
