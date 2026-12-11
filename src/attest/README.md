# attest: native form attestation

Proves a signed-out form post comes from the real brand app on a real device (App Attest on iOS, Play Integrity on Android). Pure Node crypto on the server, no dependencies.

Status: unit tested with a fake Apple chain made by openssl and fake Play verdicts. NOT yet checked against a real device or Apple's and Google's live services. Test it on a TestFlight and an internal Play build before turning enforcement on, and run it in log-only mode first.

## Server (brand)

```ts
import { makeChallenge, register, checkRequest, type Config } from '@almash/kit/attest';
const cfg: Config = {
  secret: process.env.ATTEST_SECRET!,         // 32+ random bytes, server only
  iosAppId: 'TEAMID.ca.brand.app',            // Apple Team ID . bundle id
  appleRootPem: process.env.APPLE_APP_ATTEST_ROOT_PEM!, // Apple App Attestation Root CA, a deploy setting
  androidPackage: 'ca.brand.app',
  androidCerts: ['<base64url sha256 of the Play signing cert>'],
  serviceAccount: JSON.parse(process.env.PLAY_INTEGRITY_SA!), // Play Integrity API enabled on the app's Google Cloud project
  store,                                      // KeyStore: a key table (key id, public key pem, counter) and a seen-challenge table
};
```

- `GET /api/m/v1/attest/challenge?purpose=register|form` returns `makeChallenge(cfg.secret, purpose)`.
- `POST /api/m/v1/attest/register` with `{keyId, attestation, challenge}` calls `register(cfg, ...)`.
- Each protected form route reads the raw body string and the `x-attest` header (a JSON `Proof`) and calls `checkRequest(cfg, proof, rawBody)`. Refuse when `ok` is false. Rate limit the challenge route.
- `firstUse` must make a challenge single use: insert its id with a unique key and keep it at least `CHALLENGE_SECONDS`.
- Use `allowDevelopment: true` only for TestFlight and debug builds.

## App

```ts
import { attestBody } from '@almash/kit/attest/rn';
const proof = await attestBody({ platform: Platform.OS as 'ios'|'android', challenge, register, storeKey: 'brand.attest', cloudProjectNumber }, body);
fetch(url, { method: 'POST', body, headers: { 'x-attest': JSON.stringify(proof) } });
```

Optional peers: `@expo/app-integrity`, `expo-crypto`, `expo-secure-store`. The body string passed to `attestBody` must be the exact string sent.

## What it checks

iOS: Apple chain to the root, nonce, key id, app id, environment, counter 0 at registration; on every request the assertion signature over the challenge and body hash, and a rising counter. Android: package, request hash (SHA-256 of `challenge.bodyhash`), freshness (2 min), `PLAY_RECOGNIZED`, signing cert digest, `MEETS_DEVICE_INTEGRITY`.

## Storage and policy (kit 0.26)

Apply `sql/attest.sql.tmpl` as a migration, then `store: pgKeyStore(rpc)` from `@almash/kit/attest/pg` (rpc calls `app.<fn>` with named arguments). `attestRequired(setting, process.env.APP_ENV)` decides whether forms need a proof: setting `on` always, `off` never, `auto` (default) on unless APP_ENV is dev, development, test or staging, so an unset APP_ENV fails closed. Boook (PR 81) built the same flow first; it should move onto this module, keeping its migration 0076 tables or replacing them with this template.
