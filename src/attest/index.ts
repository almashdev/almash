// Native form attestation (App Attest on iOS, Play Integrity on Android) for signed-out forms in the brand apps.
// Flow: GET challenge -> (iOS, first time) register the key with an attestation -> every form: the app signs
// `${challenge}.${sha256(body)}` and the server checks it with `checkRequest`. See README.md.
import { createHash } from 'node:crypto';
import { readChallenge } from './challenge.ts';
import { verifyAssertion, verifyAttestation, AttestError } from './appattest.ts';
import { checkVerdict, decodeToken, type ServiceAccount, type Verdict } from './playintegrity.ts';

export { makeChallenge, readChallenge, CHALLENGE_SECONDS } from './challenge.ts';
export { verifyAttestation, verifyAssertion, nonceFromCert, AttestError } from './appattest.ts';
export { checkVerdict, decodeToken } from './playintegrity.ts';

/** What the brand keeps per iOS key: made by `register`, read and advanced by `checkRequest`. */
export interface KeyStore {
  get(keyId: string): Promise<{ publicKeyPem: string; counter: number } | null>;
  put(keyId: string, v: { publicKeyPem: string; counter: number }): Promise<void>;
  setCounter(keyId: string, counter: number): Promise<void>;
  /** True the first time `id` is seen; false for a challenge already used. Keep ids for at least CHALLENGE_SECONDS. */
  firstUse(id: string): Promise<boolean>;
}
export type Config = { secret: string; iosAppId: string; appleRootPem: string; allowDevelopment?: boolean; androidPackage: string; androidCerts?: string[]; serviceAccount?: ServiceAccount; store: KeyStore };

/** What the app sends with a form (header `x-attest`, JSON). */
export type Proof = { platform: 'ios'; keyId: string; assertion: string; challenge: string } | { platform: 'android'; token: string; challenge: string };
export const bodyHash = (body: string) => createHash('sha256').update(body).digest('base64url');
/** The string the app signs: its challenge and the hash of the request body, so a proof cannot be reused for another body. */
export const clientDataFor = (challenge: string, body: string) => `${challenge}.${bodyHash(body)}`;

/** iOS, once per install: verify the attestation and keep the key. */
export async function register(c: Config, p: { keyId: string; attestation: string; challenge: string }): Promise<{ ok: true } | { ok: false; code: string }> {
  const ch = readChallenge(c.secret, p.challenge, 'register');
  if (!ch || !(await c.store.firstUse(ch.id))) return { ok: false, code: 'challenge' };
  try {
    const a = verifyAttestation({ attestation: p.attestation, challenge: p.challenge, keyId: p.keyId, appId: c.iosAppId, rootPem: c.appleRootPem, allowDevelopment: c.allowDevelopment });
    await c.store.put(p.keyId, { publicKeyPem: a.publicKeyPem, counter: a.counter });
    return { ok: true };
  } catch (e) { return { ok: false, code: e instanceof AttestError ? e.code : 'attestation' }; }
}

/** Every protected form: `body` is the exact request body string. */
export async function checkRequest(c: Config, proof: Proof, body: string): Promise<{ ok: true } | { ok: false; code: string }> {
  const ch = readChallenge(c.secret, proof.challenge, 'form');
  if (!ch || !(await c.store.firstUse(ch.id))) return { ok: false, code: 'challenge' };
  const clientData = clientDataFor(proof.challenge, body);
  try {
    if (proof.platform === 'ios') {
      const k = await c.store.get(proof.keyId);
      if (!k) return { ok: false, code: 'unknown_key' };
      const r = verifyAssertion({ assertion: proof.assertion, clientData, publicKeyPem: k.publicKeyPem, appId: c.iosAppId, lastCounter: k.counter });
      await c.store.setCounter(proof.keyId, r.counter);
      return { ok: true };
    }
    if (!c.serviceAccount) return { ok: false, code: 'not_set_up' };
    const v: Verdict = await decodeToken(proof.token, { packageName: c.androidPackage, serviceAccount: c.serviceAccount });
    return checkVerdict(v, { packageName: c.androidPackage, requestHash: createHash('sha256').update(clientData).digest('base64url'), certDigests: c.androidCerts });
  } catch (e) { return { ok: false, code: e instanceof AttestError ? e.code : 'attestation' }; }
}
