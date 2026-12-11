# demo: the App Review dataset

Every store review needs a login that shows the whole app with fictional data. Three parts:

1. **Hub account** (hub 0024): `node hub/scripts/demo-reviewer.mjs provision <business> <email> "<name>" [days]` then `on`. One demo account per brand, role `demo_reviewer` (declare it in the brand's `/meta`, non-admin). Never passes a money call (kit sso `DEMO_ROLE`).
2. **Dataset** (this module): apply `sql/demo-data.sql.tmpl`, write `app.demo_seed_data()` in the brand with fictional people (`demoEmail('guest')`, phones 555 01xx), no money rows, and `app.demo_mark(table, pk_col, pk)` after every insert. `select app.demo_seed()` resets and seeds; `app.demo_clear()` removes only registered rows.
3. **Isolation**: call `refuseDemoRecipient({ email, phone })` in the email outbox and text senders so a demo person is never mailed or texted; leave `app.is_demo_row` rows out of counts and reports. A demo role session sees only demo rows: the brand's `demo_reviewer` role policy must filter on `app.is_demo_row`.

The brand names what the reviewer sees in its review notes (`docs/apps/native-publish.md`). Not yet used by any brand: Boook has its own first version to move onto this.
