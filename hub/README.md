# Almash hub (`hub.almash.ca`)

One staff sign-in and one admin/staff portal across every Almash business. Spec: `docs/spec/almash-hub-spec.md`
section 6 (with 0, 4, 7 and 10).

## What is here

| Path | What |
|---|---|
| `db/migrations/0001` to `0009` | Schema `hub` (tables) and `app` (functions). RLS on, no policies; `hub_app` has no table privileges and calls an asserted allow-list of `app.*` functions. 0001 foundation, audit chain, rate limits, keys · 0002 staff, memberships, hiring · 0003 sessions, TOTP, SSO codes · 0004 customer directory · 0005 portal copies and sync · 0006 jobs, settings, owner pages · 0007 the shared phone line: one thread per number, matches from each business's records, business as a tag on notes · 0008 careers roles, the open-roles feed and public applications · 0009 texts from the businesses through the shared line · 0018 Quo in full: every call and text with what was said, recordings, transcripts, summaries and voicemails; routing by the directory; staff filing and replies; Quo contacts; TokenRocket off the line |
| `db/tests/*.sql` | SQL tests (`test.suite/eq/ok/throws`), run by `scripts/test-db.sh` against a throwaway Postgres |
| `db/migrations/0033`, `src/app/id`, `src/lib/{auth,server}/customer.ts` | The customers' Almash login (spec 6.5b): code by email, sessions, first share per brand, `/internal/v1/customer/exchange`. Kept apart from everything staff; a test fails when either side imports the other |
| `src/lib/sso` | EdDSA assertions (6.4), `verifyAssertion()` for business apps (6.5), business-side session rules (grace, step-up) |
| `src/lib/internal/sign.ts` | HMAC request signing for `/internal/v1` in both directions (7.1) |
| `src/lib/server` | Sessions, keys (sealed with `HUB_KEY_ENC`), business client, pushes, live reads, the 30 s sync and minute tick |
| `src/app` | Sign-in with TOTP, `/sso/authorize`, `/sso/step-up`, `/.well-known/jwks.json`, `/internal/v1/{sso/exchange,sso/check,job-runs}`, `/api/webhooks/quo`, `/api/health`, and the portal |

Portal pages: Today (one column per business, freshness and "not updating" chip), To-dos (Close / Take / Snooze sent
to the business), Phone (one list of threads, one per number, with business filter chips), Leads and Orders (live, 30 s cache), Activity, Money
(finance and admin roles only), People (directory, max 25 people / 50 keys per call, no export), Hiring, and for the
owner Staff, Businesses, Audit. The incoming-call pop-up sits on every portal page (inventory 10b, kit `comms`): calls
ring everyone and the greeting is the staff member's own name; the caller is looked up live in every business they
work (one match opens that business, several show each record defaulting to the most recent open item, none is an
untagged new caller); script tabs per business open on the match; notes are tagged with one tap or left untagged. No
recording notice. The business is never set on a call or a thread.

## Run the checks

```
npm run typecheck                 # tsc --noEmit
npm run test:unit                 # node --test: tokens, signing, TOTP, session rules, sync, repo rules
npm run test:db                   # scripts/test-db.sh: migrations as hub_owner + every SQL test
```

`test-db.sh` needs PostgreSQL 15+ binaries (`initdb`, `pg_ctl`, `psql`); set `HUB_TEST_PGURL` to use a running server,
`HUB_TEST_TMP` to choose the scratch directory, `HUB_TEST_KEEP=1` to leave it running.

## Run the hub in a browser (REQ-116)

`scripts/e2e` starts the built hub on port 3103 with a throwaway Postgres (54403), eight fake businesses and staff for every role. Made-up people only.

```
npm run build && node --experimental-strip-types scripts/e2e/rig.mjs     # leave it running
node --experimental-strip-types scripts/e2e/crawl.mjs <pictures> [role,role]   # every page, every role, 375 and 1440 px
node --experimental-strip-types scripts/e2e/access.mjs                   # what each role may do, asked directly
node --experimental-strip-types scripts/e2e/modes.mjs                    # businesses down, slow, wrong, empty, full
node --experimental-strip-types scripts/e2e/buttons.mjs                  # presses the buttons; needs a fresh rig, it changes the data
node --experimental-strip-types scripts/e2e/login-brands.mjs zillions=<checkout> ajar=<checkout>   # one customer login, against real brand builds (see its header)
```

They need Playwright and axe-core, which are not dependencies of the hub: set `HUB_E2E_MODULES` to a folder that has them.

## Env (`/opt/almash/env/hub.env`)

| Name | What |
|---|---|
| `DATABASE_URL` | `postgres://hub_app:...@postgres:5432/hub` |
| `HUB_KEY_ENC` | 32 random bytes, base64: seals TOTP secrets, SSO private keys, service secrets |
| `HUB_COOKIE_SECRET`, `HUB_IP_SALT` | 32 random bytes each |
| `HUB_ISSUER` | `https://hub.almash.ca` (default) |
| `HUB_JOBS_SECRET` | signing secret of the server's backup jobs (key id `hub-jobs`) |
| `QUO_API_KEY` | optional. The owner pastes the key of the Quo workspace on Phone (0061): it is sealed in the database and wins over this one. Either way the hub checks that the key's account holds our number, then registers its webhook by itself and keeps the signing key sealed too |
| `QUO_WEBHOOK_SECRET` | optional: a webhook signing secret made in the Quo app (space separated for a rotation). Not needed when the hub registered the webhook itself |
| `TELNYX_API_KEY`, `TELNYX_PUBLIC_KEY` | WhatsApp on the shared line only (0065): the send key and the key that checks deliveries. Both empty: WhatsApp is off and its webhook refuses everything |
| `HUB_QUO_FAKE=1` | local and test runs only (refused in production): texts are not sent to Quo, and the Quo minute job is off |
| `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY`, `TWILIO_API_SECRET`, `TWILIO_AUTH_TOKEN` | calls in the browser on the shared line (0011); every Twilio webhook is checked with the Auth Token, so without it calls stay off |
| `TWILIO_CALLER_ID`, `TWILIO_TWIML_APP_SID` | optional: the caller ID when it is not the line set on Phone; the TwiML App (the hub makes "Almash shared line browser calls" itself when unset) |
| `HUB_PUSH_OFF=1` | test flag: no pushes to businesses (6.6 Done when) |
| `HUB_SYNC=off` | no sync tick in this process |

First owner: `DATABASE_URL=... node scripts/bootstrap-owner.mjs owner@example.test "Name"` (works once). The first
request to `/.well-known/jwks.json` makes the first signing key; the minute tick rotates it every 90 days with 24-hour
overlaps. Service keys are made on the Businesses page (shown once).

## Careers and texts (R1)

- Roles are added, edited, paused and filled on the Hiring page. `GET /api/careers/feed` lists the open ones for almash.ca, which publishes the public feed the business sites read (`almash.ca/api/careers/roles`). `POST /internal/v1/careers/apply` (the site's key for any role, a business's own key for its own roles) puts an application into the pipeline. Pay is typed on the role and is never in the repository.
- `POST /internal/v1/comms/line` (a business's own key): `{number}`, the shared number once Quo is connected with our own account, `''` before (0061).
- `POST /internal/v1/comms/text` (any business's key, `Idempotency-Key` required): body `{to, body, kind: transactional|marketing, signed_by, about: {kind, id}, from?}`. 403 `not_shared_line` when `from` is not the shared line or the line is not connected, 409 `held` for STOP, quiet hours or the daily marketing cap. Needs the Quo key (Phone, Add the Quo key).
- `POST /internal/v1/comms/staff` (any business's key, `Idempotency-Key` required): body `{staff_id, body, urgent, ask?}`, a message to one of the business's own people: WhatsApp, then a text. The hub knows the number. `{called_off: [keys]}` when they opened it in the app. `{results: [keys]}` answers what became of them: `[{key, state: waiting, arrived or failed, channel, error}]`. 503 while the same message is still being sent. 403 for a person of another business, 409 `held` with no number, STOP or the daily limit (setting `comms.staff_messages_per_day`).
- `POST /api/webhooks/whatsapp` (Telnyx, signed): WhatsApp messages and delivery reports. 503 without its key, 401 without a good signature.
- The build root is the repository (the kit is compiled from source): the standalone server is `.next/standalone/hub/server.js`, image `hub/infra/Dockerfile`.

## Notes

- The database never sees `HUB_KEY_ENC`; scrypt and TOTP run in Node, every other rule (lockout, code reuse, rate
  limits, visibility, membership) is decided in SQL.
- Businesses answer `GET /internal/v1/customers/lookup?phone=` with the 7.3 fields plus an additive `items` list
  (`{kind: lead|job|booking, id, label, status, at, open}`); 404 means the number is not theirs. An optional `company`
  (at most 120 characters) names the business client the caller works for: the pop-up shows it beside the name and the Quo contact
  reads "Example Property Ltd (CleanGuys)". Text bodies are read
  only for STOP/START and their length; STOP opts the number out of marketing from every business.
- The kit is compiled from source (`packages/kit`, `experimental.externalDir`); the hub reuses its comms types and logic.
- jsonb arguments are passed as objects (`json()` in `src/lib/db/repo.ts`); the driver serialises by the parameter type.
- JIT is off on every `app` function (a 10,000-to-do Today went from 1.1 s to 36 ms); set `jit = off` in the cluster too.
- Build: `next build` (Turbopack).
