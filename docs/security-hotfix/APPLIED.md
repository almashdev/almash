# Live-site security patches: applied

These patches were applied to the live site source (each one reverses cleanly there and no longer applies forward). The patch files themselves were taken out of this repository so the text check covers only what this repository writes; they quoted the old site's code verbatim, long dashes included. What each patch changed is kept below as plain notes. The original patch files are archived outside every repository on the build machine, in the hotfix archive folder for this business.

## 0001 Security: remove the open proxy, sign the admin session, switch off marketing automation, escape email input

Applied from the patch dated Fri, 13 Nov 2026 01:42:16 -0500.

- /api/proxy deleted: it fetched any URL for anyone and returned it with
  frame protection stripped (open proxy, SSRF). Brand pages that relied
  on it show the existing "open in new tab" panel; the admin preview
  frames the site directly.
- Admin session: the cookie held the admin password itself for 30 days.
  It is now "v1.<expiry>.<HMAC-SHA256>" signed with the existing
  ADMIN_PASSWORD value (7 days), verified in middleware (Web Crypto) and
  in every /api/admin route (lib/adminSession.ts). Password, API key and
  NOTIFY_SECRET comparisons are constant-time and fail closed when the
  env var is unset. Login has a simple attempt limit; the post-login
  redirect only goes to /admin pages. Everyone is signed out once.
- almash-scheduler Edge Function is now a no-op that answers 204: no
  follow-ups, no 60-day marketing, no cross-brand enrollment. Migration
  016 drops the trigger that added every sign-up to the contacts list
  and unschedules any pg_cron job for the function.
- /api/contact: name and inquiry are HTML-escaped before they go into
  the email; fields are typed and length-capped; the request body is no
  longer logged; database error details are no longer returned; CORS no
  longer accepts any *.vercel.app origin; simple per-address rate limit.
- /api/notify: every string in `data` is HTML-escaped for the email
  bodies (subjects keep the raw text).

/api/contact, /api/notify and /api/blogs keep their contracts for the
brand sites that call them. No new env var.

Files changed:

- `app/admin/dashboards/page.tsx` (2 lines)
- `app/admin/login/page.tsx` (4 lines)
- `app/api/admin/login/route.ts` (44 lines)
- `app/api/contact/route.ts` (102 lines)
- `app/api/notify/route.ts` (11 lines)
- `app/api/proxy/route.ts` (56 lines)
- `components/business-embed.tsx` (16 lines)
- `lib/adminAuth.ts` (14 lines)
- `lib/adminSession.ts` (44 lines)
- `lib/html-escape.ts` (21 lines)
- `middleware.ts` (38 lines)
- `supabase/DEPLOYMENT.md` (33 lines)
- `supabase/functions/almash-scheduler/index.ts` (723 lines)
- `.../016_disable_marketing_automation.sql` (24 lines)
- 14 files changed, 285 insertions(+), 847 deletions(-)
- delete mode 100644 app/api/proxy/route.ts
- create mode 100644 lib/adminSession.ts
- create mode 100644 lib/html-escape.ts
- create mode 100644 supabase/migrations/016_disable_marketing_automation.sql

## 0002 Hosting: build as a standalone Node server for the company server; remove Vercel pieces

Applied from the patch dated Fri, 13 Nov 2026 03:15:05 -0500.

The site leaves Vercel for a container on the company server (Next
standalone output behind the reverse proxy).

- next.config: output "standalone".
- infra/Dockerfile: copy of the shared app image (runs .next/standalone).
- /healthz (container health) and /api/health (deploy check: ok, biz,
  version; no secrets, no database call).
- Removed the @vercel/* packages and their components from the layout;
  lockfile refreshed.
- /api/blogs no longer accepts any *.vercel.app origin for CORS.

Files changed:

- `app/api/blogs/route.ts` (2 lines)
- `app/api/health/route.ts` (15 lines)
- `app/healthz/route.ts` (6 lines)
- `app/layout.tsx` (2 lines)
- `infra/Dockerfile` (19 lines)
- `next.config.mjs` (3 lines)
- `package-lock.json` (144 lines)
- `package.json` (1 lines)
- 8 files changed, 149 insertions(+), 43 deletions(-)
- create mode 100644 app/api/health/route.ts
- create mode 100644 app/healthz/route.ts
- create mode 100644 infra/Dockerfile
