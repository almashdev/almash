# Almash knowledge base

Read this first in a new session. It says what exists, how to check it and what is next. Update it at the end of each release.

## Where things are

| Path | What |
|---|---|
| `site/` | almash.ca: public pages, enquiry form, central careers pages, staff portal behind hub sign-in, internal API v1, the old relay routes, email outbox, minute tick |
| `hub/` | hub.almash.ca: staff sign-in, portal, shared phone line, hiring with careers roles, texts for the businesses |
| `packages/kit/` | @almash/kit 0.1.3 (compiled from source by both apps) |
| `infra/` | server tooling, `businesses.conf`, Caddy, deploy script |
| `docs/releases/r1.md` | what R1 shipped, what is left, defaults used |
| `docs/handoff/OWNER_STEPS.md` | every step that needs the owner |

Hosting (owner rule 2026-11-13): each app is a Next.js standalone container on the Almash server behind Caddy. No Vercel, no Workers. See `docs/decisions/0002-hosting-on-the-almash-server.md` and `docs/hosting/site.md`.

## Audit of what existed before R1 (FIRST_SESSION step 2)

| R1 area | State | Note |
|---|---|---|
| Hub foundation, audit chain, keys (hub 0001) | exists, extend | unchanged |
| Hub staff, memberships, candidate pipeline (0002) | exists, extend | 0008 adds roles, the feed and public applications |
| Hub sessions, TOTP, SSO codes (0003) | exists, extend | the site signs staff in through it |
| Hub directory (0004), portal copies and sync (0005), jobs and settings (0006) | exists, extend | the site answers every stream the sync reads |
| Hub shared line (0007) | exists, extend | already follows inventory 10b: no menu-digit brand guessing, one thread per number, STOP across every business. 0009 adds outbound texts for the businesses. 0018 (branch quo-full) is Quo in full: both webhook signature schemes, texts and call media kept and shown, routing by the directory (several: filed under each; none: unassigned lead staff file), staff replies, Quo contacts sync, self-registering webhook, business history API, TokenRocket off the line (setting `comms.off_line`) |
| Site | new in R1 | built from the kit templates and the existing almash.ca content |

## How to check (all local, no GitHub needed)

```
site:  npm run lint && npm run typecheck && npm test && npm run test:db && bash scripts/db.sh dev && npm run build && npm run smoke
hub:   npm run typecheck && npm run test:unit && HUB_TEST_PGURL=<superuser url> npm run test:db && npm run build
```

`site/scripts/db.sh` needs a Postgres superuser URL in `SITE_PGURL`. The smoke run starts the built site on port 3101 with the kit's fake hub and checks health, the security fixes, the enquiry flow, the relay, staff sign-in, the v1 contract, careers and the SEO audit.

## Rules that are easy to miss

- The site's server role has no table privileges. Every read and write is a function in schema `app`; the exact list is in `site/db/tests/02_security.sql`. Adding a function means adding it there.
- `app.door_route` is the staff allow-list. A new staff page adds a `when` there in a new migration (copy the newest definition).
- The schema marker (`site/src/lib/schema-marker.ts`, `hub/src/lib/schema-marker.ts`) must equal the newest migration; each migration ends by writing its own number.
- Careers: PiggyBank's own roles come from its `/careers/feed.json` (site 0013, `app.careers_outside_role`), listed beside the hub's and linking to PiggyBank's apply page.
- Careers: the hub owns roles and applicants. The site keeps only a copy of open roles (`app.careers_role`). Pay is typed in hub Hiring and is never in the repository.
- A careers page is in the sitemap only when it passes the quality gate (`site/src/features/careers/roles.ts`, `gate`). Staff see the verdict and the reason at `/staff/careers`.
- Emails: one theme (`site/src/emails/theme.ts`), templates in `templates.ts`. Nothing is sent from Almash in another brand's name.

- The hub's admin bridge (R3): each business serves `GET /approvals`, `GET /door/catalog`, `POST /door` and `approvals` in `/changes` (kit `internal/bridge.ts`, SQL from `sql/hub-bridge.sql.tmpl`). The hub may call only names on that business's `app.hub_door_allow`; never a money, price, message or consent write (the bridge DB test fails on one). A new approval kind is a union part in `app.internal_approvals` and a case in `app.internal_approval_decide`. Coverage per page: `docs/hub-coverage.md` (regenerate it when a business adds pages).
- Hub digests: `app.digest_queue` (minute tick) writes one email and one phone alert per person; the tick now sends the staff outbox through SES and phone alerts through Firebase when their keys are in the env.

## Next

R1 leftovers are listed in `docs/releases/r1.md` under "Not done in R1". Then R2 (hub combined portal).
