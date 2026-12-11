import { parseKey } from '../crypto/enc.ts';
import { HUB_ISSUER } from '../sso/claims.ts';
import { COOKIE } from '../auth/cookie.ts';

// The hub's settings from its env file (/opt/almash/env/hub.env, 0600 root). Read lazily so a build needs none of them;
// a missing secret fails the request that needs it (fail closed), never falls back to a default.
const need = (name: string): string => {
  const v = process.env[name];
  if (!v || v.length < 16) throw new Error(`${name} is not set`);
  return v;
};
let keyCache: Buffer | null = null;
export const env = {
  issuer: () => process.env.HUB_ISSUER ?? HUB_ISSUER,
  publicUrl: () => (process.env.HUB_PUBLIC_URL ?? process.env.HUB_ISSUER ?? HUB_ISSUER).replace(/\/+$/, ''),
  cookieSecret: () => need('HUB_COOKIE_SECRET'),
  ipSalt: () => need('HUB_IP_SALT'),
  keyEnc: (): Buffer => (keyCache ??= parseKey(process.env.HUB_KEY_ENC)),
  /** local development over http only: browsers refuse __Host- cookies without Secure */
  cookieName: () => (process.env.HUB_DEV_INSECURE_COOKIE === '1' ? 'almash_hub_dev' : COOKIE),
  secureCookie: () => process.env.HUB_DEV_INSECURE_COOKIE !== '1',
  /** the test flag of 6.6 Done when: pushes to businesses are not sent */
  /** The App Review demo account's fixed second-step code (6 digits). Unset: the demo account cannot pass the second step. Never in the repo. */
  demoCode: (): string | null => (/^\d{6}$/.test(process.env.HUB_DEMO_2FA_CODE ?? '') ? process.env.HUB_DEMO_2FA_CODE! : null),
  pushOff: () => process.env.HUB_PUSH_OFF === '1',
  syncOff: () => process.env.HUB_SYNC === 'off',
  jobsSecret: () => (process.env.HUB_JOBS_SECRET ? Buffer.from(process.env.HUB_JOBS_SECRET, 'base64') : null)
};
