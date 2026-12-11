// Literal require calls, so Metro can see them (it refuses a require on a variable); each is optional and fails in plain words.
const load = (name, get) => { try {
    return get();
}
catch {
    throw new Error(`attest: ${name} is not installed`);
} };
const integrity = () => load('@expo/app-integrity', () => require('@expo/app-integrity'));
const crypto = () => load('expo-crypto', () => require('expo-crypto'));
const secure = () => load('expo-secure-store', () => require('expo-secure-store'));
const b64u = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256b64u(s) {
    const C = crypto();
    return b64u(await C.digestStringAsync(C.CryptoDigestAlgorithm.SHA256, s, { encoding: C.CryptoEncoding.BASE64 }));
}
let providerReady = false;
/** Prove this is the real app on a real device for one body (the exact string the form sends). Throws when it cannot. */
export async function attestBody(c, body) {
    const I = integrity();
    if (!I.isSupported)
        throw new Error('attest: this device cannot attest');
    const S = secure();
    const challenge = await c.challenge('form');
    const clientData = `${challenge}.${await sha256b64u(body)}`;
    if (c.platform === 'android') {
        if (!c.cloudProjectNumber)
            throw new Error('attest: cloudProjectNumber is needed on Android');
        if (!providerReady) {
            await I.prepareIntegrityTokenProviderAsync(c.cloudProjectNumber);
            providerReady = true;
        }
        return { platform: 'android', challenge, token: await I.requestIntegrityCheckAsync(await sha256b64u(clientData)) };
    }
    const k = `${c.storeKey}.keyId`;
    let keyId = await S.getItemAsync(k);
    if (!keyId) {
        const id = await I.generateKeyAsync();
        const rc = await c.challenge('register');
        const attestation = await I.attestKeyAsync(id, rc);
        if (!(await c.register({ keyId: id, attestation, challenge: rc })))
            throw new Error('attest: the server refused this device');
        await S.setItemAsync(k, id);
        keyId = id;
    }
    return { platform: 'ios', keyId, challenge, assertion: await I.generateAssertionAsync(keyId, clientData) };
}
