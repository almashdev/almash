# Staff access follows the hub's list (REQ-150)

- **Kit `internal`**: `staffRoutes({ mv, save, endPerson, endSession })` is the one handler for `POST /staff/sync` and `/staff/revoke`. It reads the flat person the hub sends, or a list. Revoke takes `staff_id` or `sid`; with `before` it ends only the sessions from before that moment (a new authenticator). `staffCalls` builds the messages and the hub uses it too, so both sides share one shape. The business keeps the hub's `mv` and skips a message with a lower one.
- **Contract test**: it sends those messages for a made-up person and expects them on `GET /staff`, then off it at once. New option `staffId` (`ALMASH_CONTRACT_STAFF_ID`) for a business that adds people only at their first sign-in. Use it on a throwaway database only.
- **Kit SQL** `staff-ok.sql.tmpl`: `app.staff_ok(uuid)`, the one answer to "is this person staff now". Placeholders `STAFF_TABLE`, `STAFF_ACTIVE`.
- A business takes it with its next kit version: replace its two routes, apply the template, run the contract test.

Tests: `packages/kit/src/internal/internal.test.ts`, `packages/kit/src/sql/tests/85_staff_ok.sql`.


## Kit 0.140.0: who waits in the inbox (REQ-150)

### What was wrong, and is now right

1. Who waits was decided for a whole conversation, whoever looked. Support answered the chat of a customer, and the lead that only its seller may see was gone from his list. Now each part is decided by who may see it, in the list, the number in the menu and the To do. Who answers marks only what they may read (`app.inbox_state.answered_at`).
2. A deleted account left our words ("Emailed: ...") in the history of a lead that came from another address of the same person. `app.inbox_forget` takes them out (`_inbox_forget_notes`).
3. In a large inbox, what staff did while the minute job stood still for five minutes came back when the job ran again. Now the job then reads all of it again.
4. A person answered by email still waited in the chat, with the reminder, so a colleague or an agent answered a second time. One answer now counts in every channel. What they write after it waits again.
   That also holds for an answer on the page Chat, and for a text sent from another page once the business calls `app._inbox_answered` there (step 3). Before, only an answer from the inbox reached the lead.
   "Not them" takes such an answer back: an email linked to the wrong customer waits again. Its reminder and the status of a lead stay as they are.
5. "No answer needed" on the email of somebody who is no customer yet left the lead with the same address waiting for Sales. Now it is done too, and Back brings both back. An answer to that email reaches the lead as well. Only for one waiting lead that the person may see and that came before what they read. Where nothing waited, as with an out of office answer, "No answer needed" leaves the lead alone; an email we write to that address does reach it.

Also, from the repairs of one business: a lead taken on the page Leads is "mine" in the inbox (`_inbox_held`), Send pressed twice is one message, a large inbox puts together only the page that is asked for, and `_` in a search is a sign, not any letter.

Nothing is sent. No switch changes.

### A brand that has the inbox: one migration

Read first: `git log -p` of your inbox migrations for functions of the list below that you patched or wrote again. Put those changes back on top of the new text. A brand without changes runs the steps as they are.

1. Start the migration with `patch-fn.sql.tmpl` (for `app.chat_staff_do`, step 2), then:

```sql
-- who was answered, by whatever way
alter table app.inbox_state add column answered_at timestamptz;
create index if not exists inbox_mail_received on app.inbound_mail (received_at);
create index if not exists inbox_mail_created on app.inbound_mail (created_at);
create index if not exists inbox_mail_filed on app.inbound_mail (filed_at) where filed_at is not null;
create index if not exists inbox_email_sent on app.lead_email_sent (sent_at);
create index if not exists chat_conversation_last on app.chat_conversation (last_message_at);
-- its last argument has another type now: with both, a call fails
drop function app._inbox_list(uuid, text, text, int, app.inbox_at[], int);
```

2. Then the changed and new functions, as `create or replace`. This prints them from the installed kit. Fill the placeholders as in your inbox migration (`{{LEAD_TABLE}}`, `{{STAFF_TABLE}}`, `{{INBOX_URL}}`):

```bash
awk -v names="_inbox_own_since _inbox_held _inbox_seen _inbox_forget_notes _inbox_chats_held _inbox_chat_answered _inbox_chat_do _inbox_all _inbox_threads _inbox_list _inbox_sigs _inbox_fresh _inbox_rows_of _inbox_wait_keys _inbox_look _inbox_wait_fill _inbox_wait_of inbox_waiting _inbox_same_all _inbox_same _inbox_after _inbox_answered inbox_do _inbox_todo_words inbox_forget" '
  BEGIN { n = split(names, a, " "); for (i = 1; i <= n; i++) want[a[i]] = 1 }
  /^create function app\./ { f = $3; sub(/^app\./, "", f); sub(/\(.*/, "", f); if (f in want) { on = 1; sub(/^create function/, "create or replace function") } }
  on { print }
  on && /\$\$;[^$]*$/ { on = 0 }' node_modules/@almash/kit/src/sql/inbox.sql.tmpl
```

   New: `_inbox_own_since`, `_inbox_held`, `_inbox_seen`, `_inbox_forget_notes`, `_inbox_chats_held`, `_inbox_chat_answered`, `_inbox_rows_of`, `_inbox_wait_keys`, `_inbox_same_all`, `_inbox_same`, `_inbox_answered`.
   Changed: `_inbox_chat_do`, `_inbox_all`, `_inbox_threads`, `_inbox_list`, `_inbox_sigs`, `_inbox_fresh`, `_inbox_look`, `_inbox_wait_fill`, `_inbox_wait_of`, `inbox_waiting`, `_inbox_after`, `inbox_do`, `_inbox_todo_words`, `inbox_forget`.

   And the page Chat tells the inbox (a brand with its own chat tables calls it in its own function, after the answer is kept):

```sql
select pg_temp.patch_fn('app.chat_staff_do(uuid, text, jsonb)'::regprocedure, $old$first_human_reply_at = coalesce(first_human_reply_at, now()) where id = c.id;$old$,
  $new$first_human_reply_at = coalesce(first_human_reply_at, now()) where id = c.id;
    perform app._inbox_answered(p_by, 'chat:' || c.id);$new$);
```

3. Then your hooks:
   - Texts: the function by which staff send a text ends with `perform app._inbox_answered(<staff>, 'text:' || <id>);`, with the id `_inbox_own` gives that conversation. Without it a lead still waits after a text from another page. An automatic text does not call it.
   - `_inbox_held`: your open leads with their owner, next to `select h.conv, h.owner from app._inbox_chats_held(p_convs) h`. Without it a lead taken on the page Leads is not "mine".
   - `_inbox_seen`: what your `_inbox_sees` says, for all pairs in one query. Needed above about 1,000 leads.
   - `_inbox_own_since`: from the times of your forms and texts, each with an index. Needed for a large inbox.
   - `_inbox_forget_notes`: only when the history of a lead is not in `app.lead_note (lead_id, body)`.
   - A brand with its own chat tables leaves `_inbox_chat_do`, `_inbox_chats_held`, `_inbox_chat_answered` and the index on `chat_conversation` out of steps 1 and 2 and writes the three for its tables. `_inbox_chat_do` with `reply` must take the same words twice as one message.
4. Last, the old answers, the number in the menu and the rights:

```sql
-- what was answered or put away more than a week ago does not come back because its parts are looked at one by one now. Each conversation is
-- answered up to its own last message of that time, so a newer one in it still waits
insert into app.inbox_state as s (conv, answered_at)
  select a.conv, max(a.in_at) from (select distinct x.key, x.conv, x.in_at from app._inbox_all() x where x.in_at < now() - interval '7 days') a
    join (select y.key, greatest(max(y.out_at), max(y.done_at)) as at from app._inbox_all() y group by y.key) t on t.key = a.key and t.at >= a.in_at group by a.conv
  on conflict (conv) do update set answered_at = greatest(s.answered_at, excluded.answered_at);
-- the number in the menu, and a large inbox, are made again
select app.inbox_wait_fill();
update app.inbox_sync set full_at = null where one;
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like '\_inbox\_%' or p.proname like 'inbox\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f); -- as your inbox migration did: a business that pins what the server may call revokes it here
  end loop;
end $$;
```

5. Who may see less than others gets back what a colleague hid from them in the last seven days. That is meant: nobody who may read it answered it. Tell staff.
6. Lists of your own that say who waits (agents, Unanswered, reminders) also look at `answered_at` of the conversation: `and not exists (select 1 from app.inbox_state d where d.conv = ... and d.answered_at >= <time of the message>)`.
7. Tests: copy the parts of `sql/tests/68_inbox_repairs.sql` that fit your roles, one for each hook, and that `_inbox_seen` and `_inbox_sees` agree for every role. Generated types and the pinned function lists.

A brand that wrote its own repairs already (functions `_inbox_held`, `_inbox_seen` or the column `answered_at` exist) does not run step 2 as it is: its `_inbox_seen` may have other arguments and its `_inbox_held` knows its leads. Compare function by function and take `_inbox_threads`, `_inbox_wait_fill`, `_inbox_wait_of`, `_inbox_todo_words`, `_inbox_same_all`, `_inbox_same`, `inbox_do` and `inbox_forget`. Steps 1 and 4 skip what is there.

An inbox from before kit 0.127.2 first takes the migration of that version (docs/changes/kit-0.127.2.md): without it the tables `inbox_row`, `inbox_sig`, `inbox_sync` and `inbox_links`, the type `inbox_at` and functions such as `_inbox_may`, `_inbox_seeks` and `_inbox_refresh` are missing, and the steps here fail.

A new brand applies `inbox.sql.tmpl` as before and does none of this.

Left as it was: messages of the same moment have no fixed order between channels, and a rule such as "call first" stays with the brand (`lead_email_to`).

Undo: a new migration with the functions of 0.132.0. The column can stay.

Tests: `sql/tests/68_inbox_repairs.sql` (each fault, as it happened), `64_inbox.sql`, `67_inbox_large.sql`, `after/inbox-leads.sql`. The steps above were run on the inbox of 0.132.0 and pass the same tests.

Guide: each business: "No answer needed" and who still sees a conversation as waiting
What's new: each business writes its own line with its migration
Deck: none, shared code
