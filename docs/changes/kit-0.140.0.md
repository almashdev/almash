# Staff access follows the hub's list (REQ-150)

- **Kit `internal`**: `staffRoutes({ mv, save, endPerson, endSession })` is the one handler for `POST /staff/sync` and `/staff/revoke`. It reads the flat person the hub sends, or a list. Revoke takes `staff_id` or `sid`; with `before` it ends only the sessions from before that moment (a new authenticator). `staffCalls` builds the messages and the hub uses it too, so both sides share one shape. The business keeps the hub's `mv` and skips a message with a lower one.
- **Contract test**: it sends those messages for a made-up person and expects them on `GET /staff`, then off it at once. New option `staffId` (`ALMASH_CONTRACT_STAFF_ID`) for a business that adds people only at their first sign-in. Use it on a throwaway database only.
- **Kit SQL** `staff-ok.sql.tmpl`: `app.staff_ok(uuid)`, the one answer to "is this person staff now". Placeholders `STAFF_TABLE`, `STAFF_ACTIVE`.
- A business takes it with its next kit version: replace its two routes, apply the template, run the contract test.

Tests: `packages/kit/src/internal/internal.test.ts`, `packages/kit/src/sql/tests/85_staff_ok.sql`.

