# Kit 0.83.0: a greeting on every holiday, with a small code and points (REQ-132)

A business that only takes the new version changes nothing.

On the day of each of 25 holidays (Canada's, Eid, Ramadan, Diwali, Lunar New Year, Rosh Hashanah, Passover, Hanukkah and more, to the end of 2036) every customer who agreed to marketing email gets one greeting: once a person and holiday, never late, with a small capped code and points on their profile. Remembrance Day and the National Day for Truth and Reconciliation have the words only.

## Steps for a business

Only one greeting goes a day. Where two holidays share a day (Eid al-Fitr and Valentine's Day in 2029), the one with the lower `sort` goes, and a day of remembrance always wins.

1. The next numbered migration: the business's three functions first (`app.greeting_people`, `app.greeting_code`, `app.greeting_points`: what each must do is at the top of the file), then the text of `sql/holiday-greetings.sql.tmpl`. No placeholders. Add the functions to the pinned list of `db/tests/02_security.sql` where there is one.
2. The code follows the business's own promo codes: percent off with a cap, once a person, never added to another discount. A business without codes returns false; one without points returns 0. The greeting then says only what is true.
3. Points from a greeting never count toward a tier and never keep old points from lapsing.
4. One marketing email in the business's own look: the holiday, `words.hello`, `words.message`, then `words.points` and `words.code` when they are there, the business's mailing address and its one-click unsubscribe link. Add it to the email catalogue and its checks.
5. The minute tick, as its own job:

```ts
import { runGreetings } from '@almash/kit/greetings/model';
await runGreetings({ open: () => rpc('greeting_open'), next: (n) => rpc('greeting_next', { p_limit: n }), queue: async (row, words) => {
  const m = greetingEmail(row, words); // the business's own template
  return rpc('greeting_queue', { p_run: row.run_id, p_email: row.email, p_subject: m.subject, p_html: m.html, p_text: m.text, p_unsubscribe: m.unsubscribe });
} });
```

`greeting_queue` writes the email in the outbox and marks the person in one step, so nobody gets two. An error of the database must throw.
6. Admin: `<GreetingsAdmin data={list} save={action} codes points />` from `@almash/kit/greetings` with `app.greeting_list()`, and the styles `@almash/kit/greetings/greetings.css`. The action checks the Admin, then calls `app.greeting_save(greetingForm(form))` and writes the audit log. Sales sees the list without `save`.
7. `app.greeting_settings.enabled` is false. The migration of a business that is live, has its mailing address set and may send marketing email turns it on; any other business leaves it off for its Admin.
