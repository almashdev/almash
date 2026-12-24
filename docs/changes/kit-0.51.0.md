# Kit 0.51.0: one Almash login for customers (REQ-114)

- New `@almash/kit/customer-login`: `customerLoginRoutes` (start, callback and the native app's finish), the button `@almash/kit/customer-login/button`, the words for a refusal. Steps per brand: docs/kit/customer-login.md.
- `sso/verify`: the checks every hub token shares are now one function (`openHubToken`), used by the staff and the customer verifier. Staff behaviour is the same; each refuses the other's token by its type.
- `sso/fake-hub`: signs customers in too (`customer`, `customerRedirects`, `customerRefusal`).
- `native-app/signin`: `startUrl` and `readReturn` take the customer path as a third argument.
- No SQL template changes. A brand that does not add the routes sees no change.

Tests: `src/customer-login/customer-login.test.ts`, `src/sso/sso.test.ts`.

