// Conventions of the v1 contract (spec 7.2): JSON envelope, snake_case error codes, integer cents, ISO UTC times,
// opaque string ids, keyset paging with ?limit= (default 50, max 200) and ?cursor=.
export const CONTRACT = 'v1';
export const DEFAULT_LIMIT = 50;
export const MAX_LIMIT = 200;
export const envelope = (data, nextCursor = null, now = new Date()) => ({ data, next_cursor: nextCursor, as_of: now.toISOString() });
export const apiError = (code, message) => ({ error: { code, message } });
export function parseLimit(raw) {
    const n = Number(raw);
    if (!raw || !Number.isInteger(n) || n < 1)
        return DEFAULT_LIMIT;
    return Math.min(n, MAX_LIMIT);
}
/** Cursors are opaque to callers: base64url JSON of the last row's sort key. */
export function encodeCursor(v) { return Buffer.from(JSON.stringify(v)).toString('base64url'); }
export function decodeCursor(raw) {
    if (!raw || raw.length > 512)
        return null;
    try {
        return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    }
    catch {
        return null;
    }
}
/** Fetch limit+1 rows, then page: the extra row only says there is more. */
export function page(rows, limit, cursorOf) {
    if (rows.length <= limit)
        return { rows: [...rows], next: null };
    const keep = rows.slice(0, limit);
    return { rows: keep, next: encodeCursor(cursorOf(keep[keep.length - 1])) };
}
/** Contact details are not allowed in summary or title fields (spec 7.2). */
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /(?:\+?\d[\s().-]?){9,}/;
export function plainSentence(s) { return !EMAIL.test(s) && !PHONE.test(s); }
