# inbox: one inbox for staff (REQ-150)

One row for each person, who waits on top, every message of that person in one conversation: website chat, emails, texts, calls and forms. Staff answer there by the channel it came in. It is a view over the tables a business already has. Only an inbox of more than 2,000 rows is also kept in a table of its own, for speed (below).

| Part | What |
| --- | --- |
| `sql/inbox.sql.tmpl` | `app.inbox_read`, `app.inbox_do`, `app.inbox_waiting` (menu number), `app.inbox_start` (once, at the install), `app.inbox_mail_in` (an email arrived), `app.inbox_moved` (two customers became one), `app.inbox_forget(address, person, leads)` (a customer asked to be deleted) |
| `inbox/Inbox` | the page: list and conversation. `subject` is the subject of a first email |
| `inbox/History` | the history for the customer's page. `person` is the key of a customer, `titles` the words for email codes |
| `inbox/server` | `inboxAction(deps, body)` for the one route behind both, `/api/staff/inbox` |
| `inbox/inbox.css` | `--brand --on-brand --text --surface --soft --muted --line --alert --focus` on `.aki` and `.aki-history` |

## Keys

A conversation is `chat:<id>`, `lead:<id>`, `text:<id>`, `mail:<hash>` (the sender is proven) or `mailx:<hash>` (only typed). A customer is any other key, `customer:<id>` for example. A key never holds an address, because it stands in the page address.

## Rules

- A typed address or number never links by itself. It is suggested, and a person presses Yes, link. Linking sends nothing, is in the audit log and can be undone.
- An email is proven by SPF or DKIM, or by an answer from that address to an email we sent there.
- An answer, from the address we wrote to, is in the conversation that email was in, by `In-Reply-To`: two leads of one address with two sellers stay apart. An answer from another address is only suggested.
- An email goes to the address of their newest email. The screen keeps that address from the first letter typed and sends it along; the database refuses when it is another by then.
- "No answer needed" counts up to the newest message on the screen: what came after it still waits, with its reminder. An out of office answer waits for nobody.
- "No answer needed" closes the reminder of every channel, closes the chat as the button Close does, and tells the lead (`_inbox_lead_do`). Back opens the same again. The visitor of such a chat who asks something waits for a person again; a bare thanks goes to the assistant.
- Who waits is decided for each part of a conversation that some may not see. Support answers the chat of a customer: the lead only its seller may see still waits for that seller. What the one who answered may read is answered in every channel (`inbox_state.answered_at`): the reminders stop, a waiting chat becomes theirs, leads are reached. What is written later waits again. An agent's answer counts for its one conversation.
- Somebody who is no customer yet: "No answer needed" or an answer on their email counts for the one waiting lead with the same address too, when this person may see it and it came before what they read. Two such leads, or a lead the business refuses: left alone. Back undoes both.
- An answer on another page than the inbox is the same answer. The page Chat (`app.chat_staff_do`) says so itself. The function of a business that sends the texts of its staff ends with `perform app._inbox_answered(staff, 'text:' || id)`; an automatic text does not. A business with its own chat tables calls it with `chat:<id>`.
- "Not them": what was answered only to whom it was taken off waits again.
- A reply pressed twice within two minutes is one message.
- "Take it", "Give it back" and "No answer needed" need the right to answer (`_inbox_may`). Where we have no address at all, the right to write an email to them. The screen hides the buttons (`can_take`, `can_done`).
- The To do of an email about a lead holds no words of it: a whole role reads To dos.
- The menu number comes from the small table `app.inbox_wait`, made again each minute by `reply-watch` and after each answer. No page builds the inbox for a number.
- An email that answers our email to one lead, or comes from the address of exactly one lead, is seen only by those who may see that lead. It is not linked by that.
- Where every email becomes a lead (`mail-answer`), that lead belongs to the conversation the email is in: of an answer to us, the one we wrote in. Who may see the older lead sees it.
- Opening or answering reads one thread (`app._inbox_thread`), never the whole inbox. A test holds both to the same answer.
- What a role reads and writes is decided in the database by two hooks. Role agents are refused.
- A waiting email opens the To do of `reply-watch`. Nothing old opens one on the first run.

## Hooks a business fills

Write these again after the template (`create or replace`). Each has an empty default, except the chat ones.

| Hook | Gives |
| --- | --- |
| `_inbox_own(convs)` | conversations (only these, null for all) the kit does not know: forms, texts, calls. `person` only when it is certain: staff or the signed-in customer set the number or made the request, or the form itself made the customer. `out_at` counts an answer from the moment it is queued. A lead an email became: channel `email`, and no line of its own in `_inbox_own_lines`, the email has the words |
| `_inbox_own_near(convs)` | conversations that may belong to these customers or conversations: too many is fine, a missing one is not |
| `_inbox_own_lines(convs)` | their messages |
| `_inbox_joined()` | pairs that are one by nature, such as a chat and the lead made in it |
| `_inbox_card(person)` | name, email, phone, page and last records of a customer |
| `_inbox_sees(staff, person, lead)` | may this person read it |
| `_inbox_seen(staff, persons, leads)` | the same question for many at once, one row for each yes. Empty: asks `_inbox_sees` one by one, which takes seconds with thousands of leads. Write it as one query and test that both say the same |
| `_inbox_held(convs)` | who has a conversation with an owner of its own while it is open. Empty: chats only. Add your open leads (`lead:<id>`, owner or null) next to `_inbox_chats_held`, or a lead taken on the page Leads is not "mine" in the inbox |
| `_inbox_own_since(since)` | conversations of `_inbox_own` with something new since then, from indexed times. Empty: reads all of them |
| `_inbox_forget_notes(leads)` | a customer is deleted: takes the lines "Emailed: ..." out of the history of these leads. Empty: those in `app.lead_note (lead_id, body)`. Written when the history is in another table |
| `_inbox_can(staff, what, person, lead)` | may they answer by `email`, `chat` or `text`, or `link` |
| `_inbox_find(text)` | the search behind Link to a customer |
| `_inbox_people()` | every customer with email and phone, for suggestions |
| `_inbox_events(person, before)` | work, updates and visits for the history |
| `_mail_people(address)`, `_mail_items(...)` | from `inbound-mail` |
| `_inbox_lead_do(staff, lead, do)` | `take`, `release`, `done` or `undone` for each lead in the conversation that the person may see: the owner and the status of the lead. Held by a colleague: raise, and nothing of the step stays. Empty: only the inbox knows, the lead stays new |
| `_inbox_seeks(staff)` | may this person find a conversation by a part of an address or a number. Empty: no, only in conversations that are theirs; the whole address always finds it. A business that hides no address from staff says yes to all, others to an Admin |
| `_inbox_text`, `_inbox_opened`, `_inbox_lead_answered` | send a text, mark texts read, a lead was reached: only where the business has them. `_inbox_lead_answered` changes the lead only: where a trigger on the lead closes its To do, a second update of `app.todo` in the same statement fails |
| `_inbox_chats`, `_inbox_chats_near`, `_inbox_chats_since`, `_inbox_chats_held`, `_inbox_chat_answered`, `_inbox_chat_lines`, `_inbox_chat_read`, `_inbox_chat_do` | only for a business with its own chat tables. `_inbox_chats_since(since)`: the chats with a message or a change from that moment on. `_inbox_chat_answered(staff, chat)`: this person was answered another way, so a chat that waits is theirs and waits no longer. `_inbox_chat_do` gets `done` and `undone` too, with the time read up to as the text of `done` |

What `_inbox_own`, `_inbox_chats`, `_inbox_held`, `_inbox_joined` and `_inbox_people` give must not depend on who asks.

## A large inbox

Up to 2,000 rows (`_inbox_big`) each look builds the inbox from its tables. Above that, `app.inbox_minute` keeps the rows in `app.inbox_row`. It compares a signature of each conversation (`app.inbox_sig`) each minute, reads again only the ones that changed with all that hangs together with them, and builds all of it again once an hour. A look reads the newest rows and who waits. It first takes in what came since the last minute, so a new message shows at once. What staff do in the inbox shows at once.

- A change made elsewhere (a lead closed on its own page) shows within a minute. A new customer as a suggestion for an old email: within the hour. The number of suggestions: within a minute.
- When the minute job stands still for five minutes, or after `inbox_moved` and `inbox_forget`, each look builds the inbox from its tables until the job runs again: slow, never wrong. What staff do in that time makes the job read all of it again.
- Search reads every row.
- `sql/tests/67_inbox_large.sql` holds both ways to the same answer.
- Measured with 20,585 rows and 4,486 that wait, as a seller: with `_inbox_seen` as one query the number takes 30 ms, a list 110 ms, a search 180 ms. Without it: 2, 4 to 6, and 5 seconds.
