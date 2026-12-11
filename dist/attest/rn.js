const mod = (name) => { try {
    return require(name);
}
catch {
    throw new Error(`attest: ${name} is not installed`);
} };
const b64u = (b64) => b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function sha256b64u(s) {
    const C = mod('expo-crypto');
    return b64u(await C.digestStringAsync(C.CryptoDigestAlgorithm.SHA256, s, { encoding: C.CryptoEncoding.BASE64 }));
}
let providerReady = false;
/** Prove this is the real app on a real device for one body (the exact string the form sends). Throws when it cannot. */
export async function attestBody(c, body) {
    const I = mod('@expo/app-integrity');
    if (!I.isSupported)
        throw new Error('attest: this device cannot attest');
    const S = mod('expo-secure-store');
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
