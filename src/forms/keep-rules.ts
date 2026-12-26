// What a public form may keep in the visitor's own browser, and how it is stored (REQ-112, reference platform REQ-1287).
// Pure rules: keep.tsx uses them, the tests check them.
export const KEEP_MS = 24 * 3600_000;
export const KEEP_PREFIX = 'kit.kept.';
/** One kept form: when it was typed, and per field what was typed and what the page itself had put there. */
export interface Kept { at: number; f: Record<string, { v: unknown; b: unknown }> }

const NEVER_TYPE = new Set(['password', 'file', 'hidden', 'submit', 'button', 'image', 'reset']);
const NEVER_NAME = /(^|_)(otp|pin|passcode|password|passwd|pwd|secret|token|turnstile|captcha|recaptcha|hcaptcha|cvv|cvc|card|cc|iban|bic|swift|transit|institution|routing|account_(no|num|number)|bank|licen[cs]e(_(no|num|number))?|passport|date_of_birth|birth_?date|dob|tax_id|seed|seed_phrase|mnemonic|private_key|mfa|totp|sin|ssn|honeypot|honey|hp|trap|bot|signature|company_website|one_time|(verification|verify|sign_?in|login|security|auth|sms|email)_code)(_|$)/;
const NEVER_FILL = /(^|\s)(cc-[a-z-]+|one-time-code|current-password|new-password)(\s|$)/;
const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^A-Za-z0-9]+/g, '_').toLowerCase();

/** A field that is never kept: a password or a code, card data, a file, a hidden bot token, a trap field, a signature. */
export function neverKept(f: { name?: string | null; id?: string | null; type?: string | null; autocomplete?: string | null }): boolean {
  if (NEVER_TYPE.has((f.type ?? '').toLowerCase()) || NEVER_FILL.test((f.autocomplete ?? '').toLowerCase())) return true;
  return [f.name, f.id].some((n) => { const s = snake(n ?? ''); return s === 'code' || NEVER_NAME.test(s); });
}
/** A value worth keeping: no picture or file data, nothing very long. */
export const keepable = (v: unknown): boolean => {
  if (typeof v === 'string') return v.length <= 10_000 && !/^data:/i.test(v);
  return v === null || ['number', 'boolean', 'undefined'].includes(typeof v) || (typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype));
};
/** A value with every field that is never kept taken out, at any depth. */
export function cleanKept(v: unknown): unknown {
  if (Array.isArray(v)) return v.filter(keepable).map(cleanKept);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k, x]) => !neverKept({ name: k }) && keepable(x)).map(([k, x]) => [k, cleanKept(x)]));
  return v;
}
export const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What was typed, laid over what the page starts with today. Per field: a start value the page has changed since (a price, a
 *  prefilled name) wins, and a field the form no longer has is dropped. */
export function mergeKept<T>(initial: T, kept: { v: unknown; b: unknown }): T {
  if (!isObj(initial)) return same(initial, kept.b) && Array.isArray(initial) === Array.isArray(kept.v) ? (kept.v as T) : initial;
  if (!isObj(kept.v)) return initial;
  const base = isObj(kept.b) ? kept.b : {}, out: Record<string, unknown> = { ...initial };
  for (const [k, v] of Object.entries(kept.v)) if (k in initial && !same(v, base[k]) && same(initial[k], base[k])) out[k] = v;
  return out as T;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
/** The browser's own store; null in a private window that refuses it, and on the server. */
export function keepStore(): Store | null { try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; } }
export function readKept(key: string, s: Store | null = keepStore(), now = Date.now()): Kept | null {
  try {
    const k = JSON.parse(s?.getItem(KEEP_PREFIX + key) ?? 'null') as Kept | null;
    if (!k) return null;
    if (typeof k.at === 'number' && now - k.at < KEEP_MS && isObj(k.f)) return k;
    s?.removeItem(KEEP_PREFIX + key);
  } catch { /* unreadable: as if nothing was kept */ }
  return null;
}
export function writeKept(key: string, f: Kept['f'], s: Store | null = keepStore(), now = Date.now()): void {
  try { if (Object.keys(f).length) s?.setItem(KEEP_PREFIX + key, JSON.stringify({ at: now, f })); else s?.removeItem(KEEP_PREFIX + key); } catch { /* full or refused: the form still works */ }
}
/** Kept forms older than a day are deleted, also those of pages never opened again. */
export function pruneKept(s: Store | null = keepStore(), now = Date.now()): void {
  try {
    const keys = Array.from({ length: s?.length ?? 0 }, (_, i) => s!.key(i)).filter((k): k is string => !!k?.startsWith(KEEP_PREFIX));
    for (const k of keys) readKept(k.slice(KEEP_PREFIX.length), s, now);
  } catch { /* nothing to prune */ }
}
