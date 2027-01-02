# @almash/kit/internal
The internal API v1 the hub calls (spec 7): HMAC-SHA256 request signing (`x-almash-*` headers, 300s skew, fail closed, two key ids during rotation), actor JWT, 600/min limit, envelope `{data,next_cursor,as_of}`, `x-almash-schema` and `x-almash-contract: v1` headers.
Wire up:
- `createHandler` with the business's read models (health, metrics, leads, orders, and the rest of spec 7).
- Env: key id and secret pairs (current and next), the hub's actor public key.
- Run `npx almash-contract-test <base-url>` in CI (see ci/ci.yml); it must pass with zero failures.
- `...staffRoutes({ mv, save, endPerson, endSession })` for `POST /staff/sync` and `/staff/revoke`: the business follows the hub's list of staff. `save` maps the hub's role as at sign-in and keeps `mv`; `mv` gives it back, so an older message is skipped. `endPerson` gets a moment for a new authenticator: only sessions from before it end. In the database, ask `app.staff_ok(id)` (`sql/staff-ok.sql.tmpl`) wherever a function needs "is this person staff now".
- The contract test ends a made-up person with the hub's own messages and expects them off `GET /staff`. A business that adds people only at the first sign-in gives `ALMASH_CONTRACT_STAFF_ID`, an active person of the throwaway database.
