import 'server-only';
import { HubKeys, type JtiStore } from '@kit/sso/verify.ts';
import { call } from './db';
import { env } from './env';

// The hub's public keys (fetched only from the fixed internal address) and the replay store, shared by sign-in and the
// internal API's actor check.
const g = globalThis as unknown as { __hubKeys?: HubKeys };
export const hubKeys = (): HubKeys => (g.__hubKeys ??= new HubKeys(env.hubInternal()));
export const jtiStore: JtiStore = { remember: (jti, expiresAt) => call<boolean>('sso_jti_remember', jti, expiresAt.toISOString()) };
