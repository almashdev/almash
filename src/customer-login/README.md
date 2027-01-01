# @almash/kit/customer-login
One Almash login for customers (REQ-114). The hub proves an email address; the brand opens its own session for it. Steps for each brand: docs/kit/customer-login.md.
Contents: `routes.ts` (`customerLoginRoutes`: `start`, `callback`, `finishApp`; `customerSignInNotice`), `flow.ts` (`beginCustomerSignIn`, `readCustomerFlowCookie`, `exchangeCustomerCode`, `challengeOf`), `verify.ts` (`verifyCustomerAssertion`, type `almash-customer+jwt`), `AlmashSignInButton.tsx` and `button.css` (import by path: `/button`, `/button.css`). Tests use `sso/fake-hub.ts`.
Wire up:
- Env: `hubPublicUrl`, `hubInternalUrl`, `hubIssuer` and the brand's own hub key (the one its staff exchange signs with). Missing: the button answers "does not answer right now".
- A `JtiStore` over `app.sso_jti_remember` (the staff one).
- Routes `/account/almash/start` and `/account/almash/callback`, both let through the proxy's account gate.
- `openCustomerSession({ sub, email })`: the brand's rule. The address is proven, so match on `email`, never on `sub` alone (a closed login that starts again has a new `sub`). An account whose address was never confirmed may have been made by someone else: clear its password and sessions first.
- `hosts`: the main host only. White-label hosts get 404.
