import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export function safeEqual(a, b) {
    const x = Buffer.from(a), y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
}
/** Bearer token from an Authorization header, or null. */
export function bearer(h) {
    const m = /^Bearer\s+([A-Za-z0-9._~+/=-]{8,2048})$/.exec(h ?? '');
    return m ? m[1] : null;
}
