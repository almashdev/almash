# Kit 0.135.0: suppliers are greeted, offers leave two days between them, and a document to sign is chased until it is signed (REQ-132, REQ-112, REQ-150)

Two SQL parts a brand adds on top of what it has. Nothing changes in a brand that only takes the tag.

## `sql/greeting-partners.sql.tmpl` (after holiday-greetings, and after text-stop where it is used)

- On a holiday each supplier gets the words of the day by itself: no discount, no points. One who unsubscribed, bounced or texted STOP gets nothing. A supplier who is a customer too gets the customer's email only.
- `app.marketing_rested(email)` is true when no marketing email went, or waits to go, to an address in the last two days. The greeting asks it: a customer who had an offer yesterday is not greeted today.

A brand's steps:
1. In one migration: write `app.greeting_partners()` over its own suppliers, then `pg_temp.patch_fn`, then the template.
2. In the same migration, ask `app.marketing_rested` in every other job that sends an offer (new products, order again, a win-back). An email without a day of its own waits; it is not dropped.
3. A brand with its own page of email choices patches `app.greeting_partner_may` to ask it. A brand whose emails wait in a table of their own before the outbox (`email_jobs`) makes the function count those too.
4. The holiday email: a row with `partner: true` has no shop button. Its footer must not say "because you agreed to news and offers".
5. A brand that gives the web server one door only takes the grants away again.

## `sql/sign-docs-chase.sql.tmpl` (after sign-docs)

- Whoever has not signed gets a reminder by itself 2, 5 and 10 days after the first email. A reminder a person sent counts as one of them, and a link that ended starts again.
- An email that did not go out is tried again on the next three days.
- Four days after the last reminder, or when no email gets through, the desk gets one To do to call. It closes when they sign or delete their account, or when the document is withdrawn.
- A document sent more than 45 days ago is left alone.

A brand's steps:
1. In one migration: write `app.sign_doc_todo_over(id, title)`, the other half of `app.sign_doc_todo`, then the template.
2. Call `signDocs.chase()` once a day in the morning from the tick.

Tests: `sql/tests/85_greeting_partners.sql` and `86_sign_docs_chase.sql`.

Agent instructions: none
What's new: none
