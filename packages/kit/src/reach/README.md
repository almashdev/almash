# @almash/kit/reach
A staff alert reaches its person in one order: the app first, then WhatsApp, then a text. A business with no phone line: the app, then an email. A text costs money, so it waits while the app is tried, and it is not sent when they opened the alert or the matter is done.

Everything starts off. `staff_reach_set.is_on` is false, `staff_reach_kind` is empty, and no alert from before the switch is ever sent.

| Rule | Value |
|---|---|
| Wait before the next way | 5 minutes urgent, 10 normal, 60 for what can wait (settings). No wait for a person with no device |
| WhatsApp not delivered | the hub sends the text after 5 more minutes, or at once when WhatsApp says it failed or clearly refuses it. No answer from WhatsApp is no refusal: the hub waits for the report |
| What it says | the brand, one neutral line for that alert (`staff_reach_kind.line`) and the link. The alert's own title can name a customer, so it stays behind the link: a phone shows these on its lock screen |
| Quiet hours and focus | it waits for their end. Urgent goes at once |
| Dropped | opened, put off, done, the person left, older than 3 hours, or over 10 that day (urgent ones not counted) |
| Another alert with the same code about the same page | the waiting message becomes about the newest, and urgent when that one is. Went already: the next message waits until 30 minutes are over, an urgent one does not. None is lost |
| A question of an agent | app and WhatsApp only, with numbered answers. Never a text, never an email from here |
| The hub cannot send, or what it took never arrived | an email through your hook, unless they opened it since, else it is written down as failed. The minute job asks the hub (`reach_waiting`, `reach_settle`). A WhatsApp nobody can account for after 30 minutes counts as failed |

## Who it fits
Read from each repository's `main` on January 2. No business texts its staff today: every text queue goes to customers. Every business except PiggyBank has `app.alert`, `app.alert_prefs` and `app.alert_rule`.

| Business | Staff alerts today | Text queue today | Number of its own | What applies |
|---|---|---|---|---|
| AdRunners | `app.alert`, phone and browser push (`push_device`, `push_outbox`, trigger `alert_push`) | `app.text_outbox` | no | app, WhatsApp, text, through the hub |
| Ajar | `app.alert`, push | `app.text_outbox` | no | app, WhatsApp, text, through the hub |
| Boook | `app.alert`, push, staff email (`staff_mail_take`) | `app.text_outbox` | no | app, WhatsApp, text, through the hub |
| BuyBack | `app.alert`, push | `app.text_outbox` | no | app, WhatsApp, text, through the hub |
| CleanGuys | `app.alert`, push | `app.text_outbox` | no | app, WhatsApp, text, through the hub |
| Zillions | `app.alert`, push in schema `zil` | `zil.text_outbox` | no | app, WhatsApp, text, through the hub |
| TokenRocket | `app.alert`, push (`app.native_push`) | none | none, by decision | app, then email (`after_app = 'email'`, `runReach(rpc, null)`) |
| PiggyBank | `pb.alert`, `pb.staff_alert_rule` (email, push, Telegram for each role), schema `pb` | none | none | app, then email. Do not apply the SQL: it has the channels already. See below |
| The hub | `hub.alert`, push, staff email, the owner's milestone text | `hub.comms_text_out`: the shared line | yes, the only one | owns WhatsApp and the text (migration 0065). Its own alerts keep push and email |

PiggyBank stands alone: nothing there calls or names the hub. Its rules send the email at once. To get "app, then email" it needs one wait on its email rule and the check "opened since" when the email is taken. That is a change of its own `staff_alert_rule`, not this part.

## Wire a business (on the shared line)
1. **SQL.** One migration: `alerts.sql.tmpl` is there already; fill `staff-reach.sql.tmpl` (`{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}` as for chat, `{{TIMEZONE}}`). `app.staff.id` must be the hub's staff id, which it is for every business on the hub sign-in. The change record also needs `app.audit_log (actor, action, subject, detail)`.
2. **Names and lines.** `update app.staff_reach_set set brand = 'Ajar', site = 'https://ajar.rent';` Then one neutral line for each alert an Admin may choose, off: `insert into app.staff_reach_kind (code, line, is_on) values ('lead_new', 'A new lead waits.', false), ...`. No name, amount, address or number in it. Without a line it says "Something new needs you."
3. **Hooks**, in the same migration, same signatures:

| Hook | Say |
|---|---|
| `app._reach_device(staff, code)` | true when they have a phone or browser that takes alerts: `exists (select 1 from app.push_device d where d.staff_id = p_staff)` with your column names. Left out: nobody is waited for, and every text goes at once. Write this one |
| `app._reach_over(code, ref, url)` | true when the matter is done: the To do is closed, the customer was answered |
| `app._reach_email(staff, code, title, url)` | queue an email in your own look and return true. Return false when that alert has its own email already |
| `app._reach_seen`, `app._reach_quiet_end` | work as they are with `app.alert` and `app.alert_prefs` |

4. **Minute job.** `import { runReach } from '@almash/kit/reach/server'` and run `await runReach(rpc, hub)` after the push step. `hub` is the `HubCallConfig` your texts use. With no alert on `app.alert`, call `app.reach_put(...)` where you raise it.
5. **Internal API.** For questions of agents: `'POST /comms/answer': staffAnswerRoute((a) => rpc('ask_from_phone', ...))` from `@almash/kit/comms`.
6. **Page and menu.** On Admin > Settings > Alerts: `<ReachSettings s={await rpc('reach_settings', { p_staff })} alerts={rows of app.alert_rule as {code, label}} act={save} />` from `@almash/kit/reach/view`, with `@almash/kit/reach/reach.css`. The action passes `reachForm(fd)` to `app.reach_set(staff, p)`. Add both functions to your door's list. Menu line: none new, it is a card of the Alerts settings. Colours: `--brand --on-brand --text --surface --muted --line --focus`.
7. **App screen.** The same page in the app shell. Nothing of its own.
8. **Tests.** Your functions list gets `reach_*`, `_reach_*` and `alert_reach`. Add one database test for each hook you wrote: a person with a device waits, a closed To do is dropped.
9. **Guide line** (Admin, Alerts): "Alerts outside the app: choose which alerts follow you to WhatsApp or a text when nobody opens them in the app."
10. **Turn on**, later and by an Admin: start with two or three urgent alerts.

### With no phone line (TokenRocket)
Steps 1 to 3 and 6, with `update app.staff_reach_set set after_app = 'email';`, and `runReach(rpc, null)`. `_reach_email` is then the way, so it must be written. Leave out every alert that has an email of its own, or the person gets two. Questions of agents stay in the app.

## WhatsApp itself (the hub, migration 0065)
The number, the key and the webhook are the hub's. A business never holds a key and never sends a staff number: it names the person, and the hub checks that they work there. WhatsApp messages join the person's text thread, so STOP, daily limits, quiet hours and who answers are shared. Later than 24 hours after their last WhatsApp message, Meta takes only an approved template.

To connect it, the owner needs: a number on WhatsApp through Telnyx, `TELNYX_API_KEY` and `TELNYX_PUBLIC_KEY` in the hub env, the webhook `https://hub.almash.ca/api/webhooks/whatsapp`, and two templates approved in Meta, language English (`en`), category Utility, each with one variable:

| Template | Words |
|---|---|
| for staff | `Message from your team: {{1}} Open the app to answer.` |
| for a first message to a customer | `Hello, a message from our team: {{1}} You can reply to this message.` |

Then Phone > WhatsApp in the hub: number, template names, On. Without the staff template, staff get WhatsApp only within 24 hours of writing there, and a text otherwise. Nobody reads what staff write back there, except the number of an answer: they are told once in 12 hours to write in the app, and it opens no customer conversation. Without the first-message template we answer on WhatsApp and never write first.

## Calls for the engine
| Call | Arguments | Answer |
|---|---|---|
| `app.reach_ask` | `p_staff uuid, p_ref uuid` (the question), `p_title text, p_url text` (starts with `/`), `p_ask jsonb {body, options: [{label, note}] at most 8, allow_text}`, `p_urgent boolean` | the id of the message, or null when it is off or `agent_question` is not on the list. Once for each person and question. The message brings the title and the answers, never `body`: what was found stays behind the link. So the title names no customer. Money out: no options and `allow_text: false`, so it only links |
| `app.reach_put` | `p_staff, p_ref, p_code, p_title, p_url, p_urgent` | the same, for an alert that is not in `app.alert` |
| `POST /internal/v1/comms/answer` on the business (`staffAnswerRoute`) | `{question_id, staff_id, option: 0.. or null, words: text or null}` | `{data: {reply}}`: the sentence that goes back on WhatsApp |
| `POST hub /internal/v1/comms/text` | as today, with `by: 'whatsapp'` when the agent or the person picks WhatsApp | `channel: 'whatsapp'` or `'text'`. 409 `held` with the reason in plain words when WhatsApp is not possible. Without `by`, an answer goes where the customer wrote last |
| `app.comms_history` rows (hub history call) | none new | `via: 'sms' or 'whatsapp'` on each text, so an agent sees where a customer writes |

### Together with the part "ask"
That part keeps the question; this one brings it to a phone. On the shared line the hub gives the numbers, because one phone can hold questions of several businesses. So leave `ask_due`, `ask_message` and `ask_reply` unused there, and write these in the business's migration. They were written against the draft of "ask" and not run with it: run them in the first business that takes both.

```sql
-- the alert as before, and the phone after it
create or replace function app._ask_tell(p_question app.ask_question, p_staff uuid[], p_url text, p_title text, p_body text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare x uuid; v_to_do boolean := p_question.todo_id is not null;      -- decided in the To do, so the message only links
begin
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
    select s, 'ask', case when p_question.urgent then 'urgent' else 'normal' end, p_title, p_body, p_url || '?q=' || p_question.id, 'ask' from unnest(p_staff) s;
  foreach x in array p_staff loop
    perform app.reach_ask(x, p_question.id, p_title, p_url || '?q=' || p_question.id, jsonb_build_object('body', p_body,
      'options', case when v_to_do then '[]'::jsonb else p_question.options end, 'allow_text', p_question.allow_text and not v_to_do), p_question.urgent);
  end loop;
end $$;
-- the answer that came back
create function app.ask_from_phone(p_question uuid, p_staff uuid, p_option integer, p_words text) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r jsonb;
begin
  r := app._ask_answer(p_staff, p_question, (select q.options -> p_option ->> 'key' from app.ask_question q where q.id = p_question), p_words, 'whatsapp');
  return case when (r ->> 'already')::boolean then concat('This was answered already', ', by ' || (r ->> 'answered_by'), ': ' || (r ->> 'answer_text'), '.') else concat('Thank you. Your answer: ', r ->> 'answer_text') end;
end $$;
revoke all on function app.ask_from_phone(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function app.ask_from_phone(uuid, uuid, integer, text) to service_role;
```

In `app._reach_over` add: `p_code = 'agent_question' and exists (select 1 from app.ask_question q where q.id = p_ref and q.status <> 'open')`. Put `agent_question` on the list, and never the alert code `ask` too: that would be two messages for one question.
