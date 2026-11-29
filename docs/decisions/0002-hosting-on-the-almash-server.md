# 0002: Host every business on the Almash server (no Vercel, no Workers)

November 13, 2026. Owner decision, final.

**Decision.** Every Almash business (and CarmaCars, as it moves) runs as a standalone Next.js container on the Almash OVH server behind Caddy. Cloudflare is DNS and proxy/cache only. Not Vercel, not Cloudflare Workers.

**Why.** The owner is moving CarmaCars off Cloudflare Workers to cut cost: the Workers paid plan, R2 and per-request billing add up per business, while one server already pays for itself and carries every site, database and scheduler. Vercel was never an option for the same reason. One hosting model also means one deploy path (`almash deploy <slug>`), one backup path and one place to look when something breaks.

**What follows.**
- Database, files and scheduled jobs live on the server (self-hosted Postgres, the kit `storage` module, the minute tick). No R2, Vercel Blob, KV or `vercel.json` crons.
- Email: SES for transactional mail, Resend free tier for marketing. No Cloudflare Email.
- Analytics: first-party beacon only; `@vercel/*` packages are removed.
- Existing sites move from Vercel to the server, then the Vercel project is deleted.
- Each `docs/handoff/<slug>/CLAUDE.md` carries the rule as "Hosting (owner rule 2026-11-13)".

**Supersedes.** The Cloudflare Workers handoff wording (commit 0577542, reverted).
