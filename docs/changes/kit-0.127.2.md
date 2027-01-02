# Kit 0.127.2: taken and finished in the inbox means the same everywhere, and a large inbox is fast (REQ-150)

`sql/inbox.sql.tmpl`, and two buttons of `inbox/Inbox`:

1. **The lead is told.** "Take it", "Give it back" and "No answer needed" were known only to the inbox. The lead stayed new, on Unanswered and offered to agents, and two people answered. The new hook `app._inbox_lead_do(staff, lead, do)` gets `take`, `release`, `done` or `undone` for every lead of the conversation the person may see. It is empty until the business writes it.
2. **The chat is finished.** "No answer needed" on a chat closes the chat and its reminder. Before, only the reminders of emails closed. A question after that waits for a person again, a bare thanks goes to the assistant. A message that came in while they read still waits, with its reminder.
3. **Who may say so.** Take it, give it back and no answer needed need the right to answer. Before, the right to link was enough in a conversation with no way to answer. The screen hides the buttons (`can_take`, `can_done`).
4. **Speed.** An inbox of more than 2,000 rows is kept in `app.inbox_row` and only what changed is read again. At 50,000 conversations the list took 3.2 s and takes about 0.1 to 0.2 s, one conversation 0.3 s and now 0.15 s, the minute job 2.1 s and now 0.8 s (on a busy test machine). A smaller inbox works as before. How it works: `src/inbox/README.md`, A large inbox.

A business's steps:

- The copy of the template is not on main yet: take the new text of `sql/inbox.sql.tmpl`.
- The inbox is live: a new migration with the changed functions as `create or replace`, the new tables and functions, the patch of `app.chat_visitor_message`, its own earlier patches once more, and the grants for what is new.
- Write `app._inbox_lead_do`, and `app._inbox_seeks` (who may search by a part of an address). A business with its own chat tables writes `_inbox_chats_since` and `done` and `undone` in `_inbox_chat_do`.
- New tables for the security tests and the types: `inbox_row`, `inbox_sig`, `inbox_sync`, `inbox_links`.

Tests: `sql/tests/64_inbox.sql` and `sql/tests/67_inbox_large.sql`. The second holds the kept list and the one built from everything to the same answer after each thing that can happen.

Agent instructions: none
Guide: each business: "No answer needed" closes the chat and the lead too
What's new: none here, each business writes its own line
Deck: none, shared code

Two more, found by the review in TokenRocket:

5. **No address by search.** The search looked in hidden email addresses and numbers too, so a part of an address found its lead, letter by letter. Parts are searched only in conversations that are mine, and for whom the new hook `app._inbox_seeks(staff)` says yes (an Admin; a business that hides nothing says yes to all). A whole address or number still finds its person.
6. **Sign-in codes.** The words of an email with a code were written back after they had been taken out. They stay out.

And two found by the review in Boook:

7. **A chat stays with who signed in to it.** A guest who typed another person's address in the chat moved the whole chat to that person when the answer came by email. The account of the chat wins now.
8. **The daily clean.** It counted from the date an email names, so an email with an old date was thrown away on arrival. It counts from the day the email came in. A business with `mail-answer` keeps the rule it already had (every email goes after its days).

Also: a lead lost on its dates says "Not available on their dates", and a lead nobody reached is "available again". A business with its own copy of `leads` or `checkins` changes the same words in its next migration.
