# Kit 0.80.0: the start of a rental, a stay or a job, and deposits that wait (REQ-112)

A brand that only takes the new version changes nothing. The parts are independent. No package is added.

## 1. Good to go or Not yet (`ready`)

1. The brand writes the lines from its own facts, best in one database function that the page, the phone app and the rule that refuses the start all read: `{ key, label, done, hint, href, act, who, optional }`.
2. `<GoodToGo lines={lines} what="the pickup" />` from `@almash/kit/ready`, and `@almash/kit/ready/ready.css` in the site's styles. Only what is missing shows, each line with its button. What is done stands folded.
3. The phone app and tests use `readyState` from `@almash/kit/ready/model`.
4. A customer's or a lister's page never says why the other person is not ready in detail: "Waiting for the renter" is enough.

## 2. Alerts near the start (`sql/start-watch.sql.tmpl`)

1. Copy the file as the next numbered migration, after alerts. No placeholders. Add the three functions to the pinned list in `db/tests/02_security.sql`.
2. Add the brand's rules to `app.alert_rule` (who hears it, urgent or normal) and to its notification list.
3. In the minute tick, one query of the brand says what is wrong right now and passes it to `app.watch_sync(kind, rows)`. Each thing opens one To do. The alert comes back every `every` minutes, `max` times at most, until somebody closes the To do. When the thing is no longer in the list the To do closes by itself.
4. A row with `quiet: true` keeps its To do and says nothing now: for the hours when nobody should be woken.
5. `app.says_here(text)` finds "I'm outside" and "nobody is here" in a customer's message.

## 3. A deposit waits while a message speaks of damage (`app.damage_words`)

`app.damage_words(text, more)` gives the words around the first mention of damage, or null. "No damage", "damage waiver", "damage deposit" and quoted emails do not count. `more` is the brand's own words as a regular expression. The brand keeps who said it is not damage to charge, and why, and lists open claims and money owed beside it.

## 4. A hold taken again before it lapses (`sql/hold-renew.sql.tmpl`, `payments` `renewHold`)

For a rental longer than the bank keeps a hold, or a deposit whose amount changed. After `payments.sql.tmpl`. `renewHold` places the new hold, the ledger swaps the two in one step, then the old one is cancelled. A new hold that fails leaves the old one as it is. Which holds need it: `app.holds_expiring('1 day')`.
