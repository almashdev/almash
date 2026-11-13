# First session prompt for Zillions

Paste everything inside the box below as the first message of the new Claude Code project. It is self-contained.

```text
You are building Zillions (zillions.ink) on the Almash platform. Custom merch platform. Customers design and order custom products. Suppliers have their own logins to take and fulfil orders. Brands can get a white-label site of their own. Today it runs on Shopify plus custom SaaS pieces in the existing repo, which this plan builds on rather than rewrites.

Repos attached to this project:
- `almashdev/zillions` (write): the Zillions repo. If it already holds the current site, build on it.
- `almashdev/almash` (read): `packages/kit` (@almash/kit), `docs/spec/` (hub spec, CarmaCars inventory) and `docs/handoff/zillions/` (this pack).
- `carmacars/carmacars` (read only): the source to copy from. Never edit, commit or push there.

Rules: follow CLAUDE.md exactly. Short version: answer first, then next steps, then how it was checked, then edge cases
only. Output is final. Batch my requests into the next release; one combined CI run per release; full checks before every
deploy; at most 3 helper agents with tight briefs and ~15-line reports; cheaper model for routine work, top model only for
design-heavy or tricky work; screenshots only when a page's look changed; short status updates. Find and fix problems
yourself. Tell me at once if a step needs my laptop or browser on, and only tell me about setup when I must click a button.
Copy from CarmaCars first: find the inventory row, open the cited files in the CarmaCars repo, port, then adapt. Nothing
from CarmaCars data, names or partners goes into this repo. Test data uses example.test.

Do this now, in order:
1. Copy `docs/handoff/zillions/CLAUDE.md` from `almashdev/almash` to this repo's root, and `BUILD_PLAN.md`, `SETUP.md`, `OPEN_QUESTIONS.md`, `EXISTING.md` to `docs/handoff/`. Read all five, then `docs/spec/almash-hub-spec.md` sections 0, 4, 7, 8, 9, 12 and the kit READMEs you will wire.
2. Audit the existing code against `EXISTING.md` (it already lists every page, route, table and security problem, and BUILD_PLAN.md carries a Status per row): confirm each R1 row's status in a new `docs/knowledge-base.md` (what the business is, stack, roles, settings, where things live, release log). List the tables, buckets, scheduled jobs and Vercel features the current app uses (Cron, Blob, KV, Analytics, Image Optimization; hub spec 12.2) so cutover A (move from Vercel to the Cloudflare Worker, then delete the Vercel project) and cutover B (data) are planned, not guessed.
3. Where OPEN_QUESTIONS.md has a question, use its recommended default and carry on; list the defaults you used in the
   release notes so I can change them later in settings.
4. Do every "Claude does" step of SETUP.md that is possible now. Put each "owner must click" step that is still open into
   the owner-steps list (one line each, the exact button), and send me that list once, at the end of this message's work.
5. Build R1 of BUILD_PLAN.md as one release: every row listed under R1, its emails, its acceptance checks. Use the kit
   modules first. Write DB tests with each rule, change records in docs/changes/, release notes in docs/releases/r1.md,
   and guide chapters for new staff pages.
6. Run the one combined CI run. Fix until green. Deploy only when every check passes, then run the post-deploy live check.
7. Update docs/knowledge-base.md, then go straight on to R2 in a fresh session seeded from it, without waiting to be asked.
   There are 8 releases in the plan (R1 to R7 plus R2b, the iOS and Android apps).

Report at the end of each release in under 15 lines: what shipped, what was checked, owner steps still open, defaults used.
```
