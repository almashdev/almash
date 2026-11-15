import 'server-only';

// Settings from the env file (/opt/almash/env/almash.env). Read lazily so a build needs none of them; a missing secret
// fails the request that needs it (fail closed), never falls back to a default.
const need = (name: string, min = 16): string => {
  const v = process.env[name];
  if (!v || v.length < min) throw new Error(`${name} is not set`);
  return v;
};
const opt = (name: string): string | undefined => { const v = process.env[name]?.trim(); return v ? v : undefined; };

export const env = {
  origin: () => (opt('SITE_ORIGIN') ?? 'https://almash.ca').replace(/\/+$/, ''),
  version: () => opt('APP_VERSION') ?? 'dev',
  sessionSecret: () => need('SESSION_SECRET', 32),
  ipSalt: () => need('IP_SALT'),
  tickSecret: () => opt('TICK_SECRET'),
  hubInternal: () => need('HUB_INTERNAL_URL', 8).replace(/\/+$/, ''),
  hubInternalOpt: () => opt('HUB_INTERNAL_URL')?.replace(/\/+$/, ''),
  hubPublic: () => (opt('HUB_PUBLIC_URL') ?? 'https://hub.almash.ca').replace(/\/+$/, ''),
  hubIssuer: () => opt('HUB_ISSUER') ?? 'https://hub.almash.ca',
  /** keys the hub signs with when it calls this site (two ids may be live during a rotation) */
  internalKeys: (): Record<string, string | undefined> => {
    const out: Record<string, string | undefined> = {};
    const a = opt('INTERNAL_KEY_ID'), b = opt('INTERNAL_KEY_ID_NEXT');
    if (a) out[a] = opt('INTERNAL_KEY_SECRET');
    if (b) out[b] = opt('INTERNAL_KEY_SECRET_NEXT');
    return out;
  },
  /** the key this site signs with when it calls the hub */
  hubKey: () => { const id = opt('HUB_KEY_ID'), secret = opt('HUB_KEY_SECRET'); return id && secret ? { id, secret } : null; },
  turnstileSecret: () => opt('TURNSTILE_SECRET_KEY'),
  notifySecret: () => opt('NOTIFY_SECRET'),
  resendKey: () => opt('RESEND_API_KEY'),
  snsTopic: () => opt('SES_SNS_TOPIC_ARN'),
  /** PiggyBank's own roles feed; "off" turns the copy off */
  piggybankCareersFeed: (): string | null => { const v = opt('PIGGYBANK_CAREERS_FEED_URL') ?? 'https://piggybank.cards/careers/feed.json'; return v === 'off' || !/^(https:\/\/|http:\/\/127\.0\.0\.1[:/])/.test(v) ? null : v; },
  closed: () => opt('SITE_INDEXING') === 'closed',
  get: (k: string) => opt(k)
};
