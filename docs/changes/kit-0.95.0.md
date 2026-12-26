# Kit 0.95.0: a text STOP also stops marketing email (REQ-132)

A business that only takes the new version changes nothing.

Someone who texts STOP on the shared line gets no marketing email of any business either. START ends it. Email about a booking, a payment or the account still goes. The hub knows who is on STOP and sends each business on the line the whole list: within a minute of a change, and again every hour.

## Steps for a business on the shared line

1. The next numbered migration, after the one with the holiday greetings: first `app.text_stop_phones(p_email text) returns setof text`, every phone number the business holds for that address (customers and leads), then `sql/patch-fn.sql.tmpl`, then the text of `sql/text-stop.sql.tmpl`. No placeholders. Add the functions to the pinned list of `db/tests/02_security.sql` where there is one. Where the business's row-level security test allows `service_role` no table, end with `revoke all on app.text_stop, app.text_stop_sync from service_role;`: every read goes through the functions.
2. The internal handler: `'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers }))` from `@almash/kit/comms`. A business that calls the database through a gateway or a list of names (Ajar, CleanGuys) adds the function there.
3. After the release, check that the list arrived: `select app.text_stops_known()` is true within ten minutes. The holiday greetings wait for it ("waiting for the STOP list"), and wait again when the hub was silent for a day.

`app.email_may_send(address, 'marketing')` now answers no for that person, so every marketing email that asks it, and the guard of the outbox, follows. Marketing email other than the greetings goes on when the hub is silent, on the last list it has; the hub raises an alert after six hours. A business that sends marketing email past `app.email_may_send` must ask it.

TokenRocket and PiggyBank are not on the shared line and take only the version.
