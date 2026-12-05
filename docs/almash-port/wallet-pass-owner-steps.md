# Apple Wallet pass: owner steps

The kit `wallet` module and each brand's pass route are built and tested. A pass is signed with a certificate only the brand's Apple Developer account can issue, so the button stays hidden until these steps are done. Nothing here needs code.

Do these once per brand that shows a pass (TokenRocket first). Apple Developer Program membership is required (the brand's own account, or the Almash Corp team where the app decision says so).

1. In the Apple Developer account, Certificates, Identifiers and Profiles, Identifiers: add a **Pass Type ID** (for example `pass.ca.tokenrocket.project`).
2. Open it and **Create Certificate** for that Pass Type ID. Upload a certificate signing request made on any Mac (Keychain Access, Certificate Assistant). Download the `.cer`.
3. Export the certificate and its private key from Keychain as a `.p12`, then convert to PEM: certificate PEM and private key as PKCS#8 PEM (`openssl pkcs12 -in pass.p12 -nodes` then `openssl pkcs8 -topk8 -nocrypt`).
4. Download Apple's **WWDR** intermediate certificate (Apple PKI page, Worldwide Developer Relations, G4) and convert to PEM.
5. Note the **Team ID** (Membership details).
6. Put five values in the brand's server environment (you paste them; nothing is typed by Claude): `WALLET_PASS_CERT`, `WALLET_PASS_KEY`, `WALLET_WWDR_CERT` (PEM text, new lines as `\n`), `WALLET_PASS_TYPE_ID`, `WALLET_TEAM_ID`.
7. Redeploy the brand. The "Add to Apple Wallet" button appears on the client's project page.

Google Wallet is not built. PiggyBank has no pass: a card pass would put card details on a phone, which the issuer agreement does not cover.
