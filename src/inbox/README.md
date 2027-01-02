# inbox: one inbox for staff (REQ-150)

One row for each person, who waits on top, every message of that person in one conversation: website chat, emails, texts, calls and forms. Staff answer there by the channel it came in. It is a view over the tables a business already has: nothing is stored twice.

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
- "No answer needed" counts up to the newest message on the screen. An out of office answer waits for nobody.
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
| `_inbox_can(staff, what, person, lead)` | may they answer by `email`, `chat` or `text`, or `link` |
| `_inbox_find(text)` | the search behind Link to a customer |
| `_inbox_people()` | every customer with email and phone, for suggestions |
| `_inbox_events(person, before)` | work, updates and visits for the history |
| `_mail_people(address)`, `_mail_items(...)` | from `inbound-mail` |
| `_inbox_text`, `_inbox_opened`, `_inbox_lead_answered` | send a text, mark texts read, a lead was reached: only where the business has them. `_inbox_lead_answered` changes the lead only: where a trigger on the lead closes its To do, a second update of `app.todo` in the same statement fails |
| `_inbox_chats`, `_inbox_chats_near`, `_inbox_chat_lines`, `_inbox_chat_read`, `_inbox_chat_do` | only for a business with its own chat tables |
