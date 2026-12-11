import type { KeyStore } from './index.ts';

/** A KeyStore on the tables and functions of sql/attest.sql.tmpl. `rpc` calls app.<fn> with named arguments through the brand's door/repo. */
export function pgKeyStore(rpc: <T>(fn: string, args: Record<string, unknown>) => Promise<T>): KeyStore {
  return {
    async get(keyId) {
      const r = await rpc<{ public_key: string; counter: number | string } | null>('attest_key_get', { p_key_id: keyId });
      return r ? { publicKeyPem: r.public_key, counter: Number(r.counter) } : null;
    },
    async put(keyId, v) { await rpc('attest_key_put', { p: { key_id: keyId, public_key: v.publicKeyPem } }); },
    async setCounter(keyId, counter) {
      // false means the counter did not rise: another request got there first (a replay)
      if (!(await rpc<boolean>('attest_key_bump', { p: { key_id: keyId, counter } }))) throw new Error('attest: counter did not rise');
    },
    firstUse: (id) => rpc<boolean>('attest_seen', { p_id: id })
  };
}

/** Is attestation required? Setting "on" always; otherwise only when the site is live. A missing or misspelled APP_ENV counts as live (fails closed). */
export function attestRequired(setting: unknown, appEnv: string | undefined): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return !['dev', 'development', 'test', 'staging'].includes(appEnv ?? '');
}
