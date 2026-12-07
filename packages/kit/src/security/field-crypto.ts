// Field encryption for a value a brand must store but may never show in the clear (a payee's bank account number, kit 0.16.0).
// AES-256-GCM through WebCrypto (Node 22 and the edge alike). The key is a secret on the server: FIELD_KEY_<version> in the
// brand's env, 32 random bytes in base64. A stored value is `v<version>.<iv>.<ciphertext>` (base64url), so a key can be
// replaced: new values use the newest key, old values name the key that made them. The key never reaches a browser or a log.
const b64 = (u: Uint8Array): string => Buffer.from(u).toString('base64url');
const unb64 = (s: string): Uint8Array => new Uint8Array(Buffer.from(s, 'base64url'));

export interface FieldKeys { /** the version new values use */ current: number; /** key bytes in base64, by version */ keys: Record<number, string> }

/** The keys in an environment: FIELD_KEY_1, FIELD_KEY_2 ...; FIELD_KEY_CURRENT names the newest (default: the highest). */
export function fieldKeysFromEnv(env: Record<string, string | undefined>): FieldKeys {
  const keys: Record<number, string> = {};
  for (const [k, v] of Object.entries(env)) { const m = /^FIELD_KEY_(\d+)$/.exec(k); if (m && v) keys[Number(m[1])] = v.trim(); }
  const versions = Object.keys(keys).map(Number);
  if (versions.length === 0) throw new Error('No FIELD_KEY_<n> is set: a bank account number cannot be stored');
  const current = env.FIELD_KEY_CURRENT ? Number(env.FIELD_KEY_CURRENT) : Math.max(...versions);
  if (!keys[current]) throw new Error('FIELD_KEY_CURRENT names a key that is not set');
  return { current, keys };
}

async function importKey(b64key: string, use: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const raw = Buffer.from(b64key, 'base64');
  if (raw.length !== 32) throw new Error('A field key must be 32 bytes in base64');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);
}

export async function encryptField(plain: string, k: FieldKeys): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await importKey(k.keys[k.current]!, 'encrypt');
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)));
  return `v${k.current}.${b64(iv)}.${b64(ct)}`;
}

export async function decryptField(stored: string, k: FieldKeys): Promise<string> {
  const m = /^v(\d+)\.([\w-]+)\.([\w-]+)$/.exec(stored);
  if (!m) throw new Error('Not an encrypted field');
  const keyB64 = k.keys[Number(m[1])];
  if (!keyB64) throw new Error(`The key for version ${m[1]} is not set`);
  const key = await importKey(keyB64, 'decrypt');
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m[2]!) }, key, unb64(m[3]!))); } catch { throw new Error('The field cannot be decrypted (wrong key or changed value)'); }
}

/** The last four digits for display; the rest is never shown. */
export const last4 = (digits: string): string => digits.replace(/\D/g, '').slice(-4);
