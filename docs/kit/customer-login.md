# One Almash login for customers: how a brand turns it on (REQ-114)

The hub proves that a customer owns an email address. The brand decides what that address opens and starts its own session, in its own database. Nothing else is shared. Kit 0.52.0 or later, hub 0033 or later.

Checked against each brand's code on Dec 24 2026. Line numbers move: read the function named, not the number.

## The same for every brand

1. **Kit.** Set `@almash/kit` to `kit-v0.52.0`.
2. **Settings.** Nothing new: `HUB_PUBLIC_URL`, `HUB_INTERNAL_URL`, the brand-to-hub key and secret (the ones its staff code exchange signs with) and the `JtiStore` over `app.sso_jti_remember` are there for staff sign-in.
3. **One file for the rule**, `src/server/almash-login.ts`:

```ts
import { customerLoginRoutes } from '@almash/kit/customer-login';

export const almash = customerLoginRoutes({
  slug: SLUG,
  env: { hubPublicUrl, hubInternalUrl, keyId, keySecret },   // hubIssuer only when it is not https://hub.almash.ca
  jti: jtiStore,
  hosts: ['zillions.ink'],                 // the brand's main host, never a white-label host
  signInPath: '/account/login',
  openCustomerSession: async ({ sub, email }, req) => { /* the brand's part, below */ }
});
```

4. **Two routes**, both `export const dynamic = 'force-dynamic'`:

```ts
// src/app/account/almash/start/route.ts
export const GET = (req: Request) => almash.start(req);
// src/app/account/almash/callback/route.ts
export const GET = (req: Request) => almash.callback(req);
```

5. **Proxy.** Let `/account/almash/` through the "no session, go to sign-in" gate. Without this the callback never runs. Test it signed out.
6. **Button** on the customer sign-in page, next to the brand's own way in: `<AlmashSignInButton next={next} />` from `@almash/kit/customer-login/button`, with `button.css` or the brand's own button class. Never put it on a white-label page.
7. **Words.** Show `customerSignInNotice(searchParams.almash)` above the form (`role="status"`). It answers null for anything it does not know.
8. **Test** against the fake hub (`@almash/kit/src/sso/fake-hub.ts`, `customer` and `customerRedirects`): signed in, no account, closed account, an unconfirmed account made by someone else, a white-label host.
9. **Try it for real** before the switch: the built hub against the brand's build, `hub/scripts/e2e/login-brands.mjs`.
10. **Deploy, then switch on** in the hub under Businesses. In the other order customers reach a page that does not exist.

### Rules for `openCustomerSession`

- An admin can stop one person's Almash login in the hub (0060): the hub then gives the brand no code. A session the brand already opened is the brand's own; suspend the account there to end it.
- Match on `email`. It is proven, lower case and plain ASCII. Do not match on `sub` alone: a person who closes the Almash login and starts again has a new one.
- **Somebody else's password.** Where a form can make an account for an address nobody proved, an attacker can make one for the victim's address first and keep the password. So when the account found was never confirmed: remove its password, end all its sessions, delete its open links, then confirm the address, all in one transaction, before the new session. A confirmed account keeps its password.
- Closed or suspended: `{ ok: false, reason: 'closed' }`. No account where the brand does not make them: `no_account`. The brand's own setting is off: `switched_off`.
- Opening a session is a write. Do it in one SQL function with a fixed `search_path`, granted by name to the server role only.
- Return whole `Set-Cookie` values in `setCookies`. When the brand's helper sets the cookie through `cookies()` of `next/headers`, call it and return `setCookies: []`: Next adds that cookie to the response of a route.

## Brand by brand

| Brand | Slug | Sign-in page | Proxy gate | Opens the session with | No account |
|---|---|---|---|---|---|
| zillions | `zillions` | `/account/login` | `src/proxy.ts:30`: add `almash` to `(login\|verify)` | new SQL function | made |
| cleanguys | `cleanguys` | `/account/login` | `src/proxy.ts:82` | Supabase one-time link, used on the server | made |
| boook.ca | `boook` | `/account/sign-in` | `src/proxy.ts`, the guest gate | new SQL function | `no_account` |
| ajar | `ajar` | `/sign-in` | `src/proxy.ts:24` | new SQL function, then `startSession` | brand's choice: `no_account` to start |
| adrunners | `adrunners` | `/sign-in` | none for `/account` | auth service one-time link, then `startAccountSession` | made |
| buybackprogram.ca | `buyback` | `/account/sign-in` | none for `/account` | new SQL function, then `openSellerSession` | as its Google sign-in |
| tokenrocket.ca | `tokenrocket` | `/account/sign-in` | `src/proxy.ts:40`: add `almash` to the list | new SQL function, then `startClientSession` | `no_account` |

### zillions
New `app.almash_signin(p_email text, p_session_hash text)`, a copy of `app.signin_verify` (`db/migrations/0010_accounts_staff.sql:39`) from `customer_upsert` on, without the link token: upsert, `email_verified = true`, insert into `zil.customer_sessions`, the same welcome or security email. In TypeScript: `newToken()`, `sha256()`, and the cookie `CUSTOMER_COOKIE` with the options of `src/app/account/verify/route.ts`. There are no passwords, so nothing to clear.

### cleanguys
- `createServiceClient().auth.admin.generateLink({ type: 'magiclink', email })`, then on the request's own client `(await createClient()).auth.verifyOtp({ type: 'magiclink', token_hash })`. The link is never sent. `verifyOtp` sets the Supabase cookies, so return `setCookies: []`.
- `generateLink` makes a user for a new address: for that first time the type to verify is the one in `properties.verification_type`.
- Before `verifyOtp`, read the user. `email_confirmed_at` empty and the user not made by this very call: set a random password with `auth.admin.updateUserById` and sign out its sessions.
- Proxy: the gate at line 82 compares `path !== login`; add `&& !path.startsWith('/account/almash/')`. Partner hosts are rewritten above it; `hosts` refuses them as well.

### boook.ca
Built Jan 2 2027: `app.account_almash(p_email text)`, a copy of `app.account_link_use` that finds `app.customer` by email with `deleted_at is null`; none is answered as `no_account` (a guest account starts with a request, so there is no sign-up). It returns the raw session: `setCookies: [guestCookie(session)]` (`src/server/guest.ts`). No passwords. An owner with payout details on file is refused (`own_way_in`, the site's own notice) and keeps the emailed link. The button follows the hub's switch (`src/lib/customer-login-local/on.ts`).

### ajar
- `app.account_register` (`db/migrations/0008_accounts.sql:73`) stores a password for an address nobody proved, so the clean-up is **required**. New function: find by email; suspended or deleted: closed; `email_verified_at is null`: clear `password_hash`, delete its rows in `app.account_session` and its unused `app.account_token`, set `email_verified_at`. Then `startSession(id)` (`src/server/account.ts:50`) and `setCookies: []`.
- The existing sign-in link has the same gap: `app.account_token_use` confirms the address and leaves the first password in place. Fix both together.
- Store hosts (`isStoreHost`) get 404 from `hosts`.

### adrunners
- `src/integrations/auth/gotrue.ts`: `magicLink(email)` (makes the user when there is none), then `verify(tokenHash, kind)`, then `startAccountSession(session)` (`src/server/account.ts:66`) and `setCookies: []`. `startAccountSession` throws a refusal for a blocked advertiser: catch it and answer `closed`.
- Sign-up takes a password before the address is proven, so an unconfirmed user needs the clean-up. `setPassword(accessToken, random)` right after `verify` does it, and the adapter must say that the user was unconfirmed before `verify` (it does not today).

### buybackprogram.ca
- The Google callback (`src/app/account/sign-in/google/callback/route.ts`) is the pattern: new `app.seller_almash(p_email text)` on the model of `app.seller_oauth` (`db/migrations/0040_access_usage.sql:310`, patched by `0057`), found with `app.seller_for_email`, `email_verified_at` set, `app.seller_attach_earlier`, then `openSellerSession(id, ua)` and `setCookies: []`.
- `seller_for_email` also follows merged addresses. Keep that: it is the brand's own rule.
- Sellers can have a password (`app.seller.password_hash`). `email_verified_at is null`: clear it and end the open sessions first. The Google sign-in function does not do this today; fix both together.

### tokenrocket.ca
New `app.client_for_almash(p_email text)`: the id where the email matches, `closed_at is null` **and** `activated_at is not null`, the same test as `app.client_link_begin` (`db/migrations/0024_projects.sql:1169`), and it sets `last_sign_in_at`. No row: `no_account`. Then `startClientSession(id)`; false means `closed`.

## Native apps

The same PKCE hand-back as the staff sign-in, with two other paths:

1. The app makes a verifier and opens `startUrl(site, challenge, '/account/almash/start')` in the system browser.
2. After the hub, the brand's callback sends the browser to the app link `/app/account-callback?code=...` (or `?error=...`); `readReturn(url, site, '/app/account-callback')` reads it. The app link files must list that path, and the website needs a small page there for a phone without the app.
3. The app posts the code and the verifier to the brand's native API within 60 seconds. That route calls `almash.finishApp({ code, verifier })`, gets `{ sub, email }` or null, and opens the brand's own app session under the same rules as `openCustomerSession`.

The code is of no use without the verifier, works once, and the proof is tied to the challenge, so the brand stores nothing between the steps.

## What the customer sees when it does not work

`?almash=` on the sign-in page: `no_account`, `closed`, `switched_off`, `cancelled` (pressed "No, go back"), `expired` (over 10 minutes, another browser, or a used link) and `unavailable` (the hub does not answer or the brand has no key).
