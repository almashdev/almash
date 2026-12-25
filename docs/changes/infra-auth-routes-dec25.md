# Sign-in routes nobody uses are closed to the public (REQ-112)

- `infra/caddy/sites/biz.caddy.tmpl` passed every `/auth/v1` route of a business to the public, so sign-up and password sign-in could be called past the site's bot check and limits. The template now opens `GET /auth/v1/health` only (the DNS switch's check, `infra/server/dns.sh`); every other route is a 404. A business that needs more names the routes in its own `infra/site.caddy`: CleanGuys and AdRunners do.
- How it reaches the server: `almash deploy <slug>` installs the business's own `infra/site.caddy`, sent with its release. The template is used only for a business without one, from the server's `share/` folder, which server-provision refreshes. No business uses it for an api address once AdRunners has its own file.
- Order: AdRunners has no site file of its own until its branch is live. Its Google sign-in (off today) needs that file, not the template.
- `infra/tests/auth-routes.sh` asks a real Caddy for every route of the service with every method, and tries ways round the list. It takes a business's site file too.
