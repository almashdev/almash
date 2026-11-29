## almash

Patches 0001 and 0002 are applied to the live site; what each changed is in `APPLIED.md` next to this file (the patch files are archived outside the repository).

- **0001**
  - `/api/proxy` deleted (open proxy, SSRF). Brand pages that used it show the existing "open in new tab" panel.
  - Admin session: cookie is `v1.<expiry>.<HMAC-SHA256>` signed with `ADMIN_PASSWORD` (7 days) instead of the password itself; checked in middleware and every `/api/admin` route; constant-time compares; login attempt limit.
  - `almash-scheduler` Edge Function is a no-op that answers 204 (no follow-ups, no 60-day marketing, no cross-brand enrollment). There was no `vercel.json` cron in this repo: the schedule lives in the Supabase dashboard (see table above). Migration `016` drops the sign-up trigger.
  - `/api/contact`: name and inquiry HTML-escaped in the email, fields typed and capped, body no longer logged, database error text no longer returned, `*.vercel.app` CORS removed, per-address rate limit. `/api/notify`: every string in `data` HTML-escaped for the email bodies.
  - `/api/contact`, `/api/notify`, `/api/blogs` keep their request and response shapes.
- **0002** standalone build, Dockerfile, health routes, `@vercel/analytics` removed, `/api/blogs` CORS no longer accepts `*.vercel.app`.
- Type errors: 4 / 10 (the 4 are old: admin dashboards page, Deno global in the Edge Function). Build: pass. Probes: proxy 404; `/admin` redirects with no cookie, with the old password-as-cookie and with a forged token; admin API 401 for the same and for `X-Admin-Key: undefined`; correct password returns a signed cookie that opens `/admin`; notify 401 without the secret.
- Env (all existing): `ADMIN_PASSWORD`, `OPENCLAW_API_KEY`, `NOTIFY_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RESEND_API_KEY_CLEANGUYS`, `RESEND_API_KEY_ALMASHAUTO`, `RESEND_API_KEY_ADRUNNERS`, `RESEND_API_KEY_BUYBACKPROGRAM`, `RESEND_API_KEY_ZILLIONS`.
- Server needs: no cron, no file storage. Rate limits are in memory (one container: fine; they reset on deploy).

