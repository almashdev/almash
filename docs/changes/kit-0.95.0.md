# Kit 0.95.0: a text STOP also stops marketing email (REQ-132)

A business that only takes the new version changes nothing.

Someone who texts STOP on the shared line gets no marketing email of any business either. START ends it. Email about a booking, a payment or the account still goes. The hub knows who is on STOP and sends each business on the line the whole list: within a minute of a change, and again every hour.

## Steps for a business on the shared line

1. The next numbered migration: first `app.text_stop_phones(p_email text) returns setof text`, every phone number the business holds for that address (customers and leads), then `sql/patch-fn.sql.tmpl`, then the text of `sql/text-stop.sql.tmpl`. No placeholders. Add the functions to the pinned list of `db/tests/02_security.sql` where there is one.
2. The internal handler: `'POST /comms/stops': textStopsRoute((numbers) => rpc('text_stops_set', { p_numbers: numbers }))` from `@almash/kit/comms`.
3. After the release, check that the list arrived: `select app.text_stops_known()` is true within ten minutes. The holiday greetings wait for it ("waiting for the STOP list"), and wait again when the hub was silent for a day.

`app.email_may_send(address, 'marketing')` now answers no for that person, so every marketing email that asks it, and the guard of the outbox, follows. A business that sends marketing email past `app.email_may_send` must ask it.

TokenRocket and PiggyBank are not on the shared line and take only the version.
