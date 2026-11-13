import { createHmac, randomBytes } from 'node:crypto';

// RFC 6238 time-based one-time codes (SHA-1, 30-second step, 6 digits), the kind every authenticator app reads.
// Adapted from the shared local TOTP pattern. The hub accepts one step of drift either way and tells the database which
// step matched, so a used code (that step or an earlier one) is refused (6.3).
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP_MS = 30_000;

export function newSecret(): string {
  const b = randomBytes(20); let bits = ''; let out = '';
  for (const x of b) bits += x.toString(2).padStart(8, '0');
  for (let i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

export function decodeB32(s: string): Buffer {
  let bits = '';
  for (const c of s.replace(/=+$/, '').toUpperCase()) { const v = B32.indexOf(c); if (v < 0) continue; bits += v.toString(2).padStart(5, '0'); }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function codeForStep(key: Buffer, step: number, digits = 6): string {
  const c = Buffer.alloc(8); c.writeBigUInt64BE(BigInt(step));
  const h = createHmac('sha1', key).update(c).digest();
  const o = h[h.length - 1]! & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}

export const stepAt = (t = Date.now()) => Math.floor(t / STEP_MS);
export const codeAt = (secret: string, t = Date.now()) => codeForStep(decodeB32(secret), stepAt(t));

/** The time step a code matches (now, one before or one after), or null. The caller refuses steps already used. */
export function matchStep(secret: string, code: string, t = Date.now()): number | null {
  const c = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const key = decodeB32(secret); const now = stepAt(t);
  for (const k of [0, -1, 1]) if (codeForStep(key, now + k) === c) return now + k;
  return null;
}

export const otpauthUri = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`Almash:${email}`)}?secret=${secret}&issuer=Almash&algorithm=SHA1&digits=6&period=30`;
