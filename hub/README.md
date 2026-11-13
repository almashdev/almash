# Almash hub (`hub.almash.ca`)

One staff sign-in and one admin/staff portal across every Almash business. Spec: `docs/spec/almash-hub-spec.md`
section 6 (with 0, 4, 7 and 10).

## What is here

| Path | What |
|---|---|
| `db/migrations/0001`–`0007` | Schema `hub` (tables) and `app` (functions). RLS on, no policies; `hub_app` has no table privileges and calls an asserted allow-list of `app.*` functions. 0001 foundation, audit chain, rate limits, keys · 0002 staff, memberships, hiring · 0003 sessions, TOTP, SSO codes · 0004 customer directory · 0005 portal copies and sync · 0006 jobs, settings, owner pages · 0007 the shared phone line: one thread per number, matches from each business's records, business as a tag on notes |
| `db/tests/*.sql` | SQL tests (`test.suite/eq/ok/throws`), run by `scripts/test-db.sh` against a throwaway Postgres |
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

## Env (`/opt/almash/env/hub.env`)

| Name | What |
|---|---|
| `DATABASE_URL` | `postgres://hub_app:...@postgres:5432/hub` |
| `HUB_KEY_ENC` | 32 random bytes, base64: seals TOTP secrets, SSO private keys, service secrets |
| `HUB_COOKIE_SECRET`, `HUB_IP_SALT` | 32 random bytes each |
| `HUB_ISSUER` | `https://hub.almash.ca` (default) |
| `HUB_JOBS_SECRET` | signing secret of the server's backup jobs (key id `hub-jobs`) |
| `QUO_WEBHOOK_SECRET` | the Quo webhook secret (base64); without it the webhook refuses everything |
| `HUB_PUSH_OFF=1` | test flag: no pushes to businesses (6.6 Done when) |
| `HUB_SYNC=off` | no sync tick in this process |

First owner: `DATABASE_URL=... node scripts/bootstrap-owner.mjs owner@example.test "Name"` (works once). The first
request to `/.well-known/jwks.json` makes the first signing key; the minute tick rotates it every 90 days with 24-hour
overlaps. Service keys are made on the Businesses page (shown once).

## Notes

- The database never sees `HUB_KEY_ENC`; scrypt and TOTP run in Node, every other rule (lockout, code reuse, rate
  limits, visibility, membership) is decided in SQL.
- Businesses answer `GET /internal/v1/customers/lookup?phone=` with the 7.3 fields plus an additive `items` list
  (`{kind: lead|job|booking, id, label, status, at, open}`); 404 means the number is not theirs. Text bodies are read
  only for STOP/START and their length; STOP opts the number out of marketing from every business.
- The kit is compiled from source (`packages/kit`, `experimental.externalDir`); the hub reuses its comms types and logic.
- jsonb arguments are passed as objects (`json()` in `src/lib/db/repo.ts`); the driver serialises by the parameter type.
- JIT is off on every `app` function (a 10,000-to-do Today went from 1.1 s to 36 ms); set `jit = off` in the cluster too.
- Build: `next build` (Turbopack). With a symlinked `node_modules` outside the project, use `next build --webpack`.
