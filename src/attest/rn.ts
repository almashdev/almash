// The app side of native form attestation. React Native only (Expo): needs @expo/app-integrity, expo-crypto and
// expo-secure-store, all optional peers. Returns the `Proof` for one form body; send it as JSON in the `x-attest` header.
import type { Proof } from './index.ts';

// Literal require calls, so Metro can see them (it refuses a require on a variable); each is optional and fails in plain words.
const load = <T,>(name: string, get: () => T): T => { try { return get(); } catch { throw new Error(`attest: ${name} is not installed`); } };
const integrity = () => load<Integrity>('@expo/app-integrity', () => require('@expo/app-integrity') as Integrity);
const crypto = () => load<typeof import('expo-crypto')>('expo-crypto', () => require('expo-crypto') as typeof import('expo-crypto'));
const secure = () => load<typeof import('expo-secure-store')>('expo-secure-store', () => require('expo-secure-store') as typeof import('expo-secure-store'));
type Integrity = {
  isSupported: boolean;
  generateKeyAsync(): Promise<string>;
  attestKeyAsync(keyId: string, challenge: string): Promise<string>;
  generateAssertionAsync(keyId: string, clientData: string): Promise<string>;
  prepareIntegrityTokenProviderAsync(cloudProjectNumber: string): Promise<void>;
  requestIntegrityCheckAsync(requestHash: string): Promise<string>;
};

export type AttestClientConfig = {
  platform: 'ios' | 'android';
  /** GET the brand's challenge endpoint: purpose 'register' or 'form'. */
  challenge: (purpose: 'register' | 'form') => Promise<string>;
  /** POST the brand's register endpoint. Resolves true when the server accepted the key. */
  register: (p: { keyId: string; attestation: string; challenge: string }) => Promise<boolean>;
  /** Secure store key prefix, for example 'cleanguys.attest'. */
  storeKey: string;
  /** Android only: the Google Cloud project number the Play Integrity API is enabled on. */
  cloudProjectNumber?: string;
};

const b64u = (b64: string) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256b64u(s: string): Promise<string> {
  const C = crypto();
  return b64u(await C.digestStringAsync(C.CryptoDigestAlgorithm.SHA256, s, { encoding: C.CryptoEncoding.BASE64 }));
}

let providerReady = false;
/** Prove this is the real app on a real device for one body (the exact string the form sends). Throws when it cannot. */
export async function attestBody(c: AttestClientConfig, body: string): Promise<Proof> {
  const I = integrity();
  if (!I.isSupported) throw new Error('attest: this device cannot attest');
  const S = secure();
  const challenge = await c.challenge('form');
  const clientData = `${challenge}.${await sha256b64u(body)}`;
  if (c.platform === 'android') {
    if (!c.cloudProjectNumber) throw new Error('attest: cloudProjectNumber is needed on Android');
    if (!providerReady) { await I.prepareIntegrityTokenProviderAsync(c.cloudProjectNumber); providerReady = true; }
    return { platform: 'android', challenge, token: await I.requestIntegrityCheckAsync(await sha256b64u(clientData)) };
  }
  const k = `${c.storeKey}.keyId`;
  let keyId = await S.getItemAsync(k);
  if (!keyId) {
    const id = await I.generateKeyAsync();
    const rc = await c.challenge('register');
    const attestation = await I.attestKeyAsync(id, rc);
    if (!(await c.register({ keyId: id, attestation, challenge: rc }))) throw new Error('attest: the server refused this device');
    await S.setItemAsync(k, id);
    keyId = id;
  }
  return { platform: 'ios', keyId, challenge, assertion: await I.generateAssertionAsync(keyId, clientData) };
}
