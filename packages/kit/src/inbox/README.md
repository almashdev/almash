# inbox: one inbox for staff (REQ-150)

One row for each person, who waits on top, every message of that person in one conversation: website chat, emails, texts, calls and forms. Staff answer there by the channel it came in. It is a view over the tables a business already has: nothing is stored twice.

| Part | What |
| --- | --- |
| `sql/inbox.sql.tmpl` | `app.inbox_read`, `app.inbox_do`, `app.inbox_waiting` (menu number), `app.inbox_mail_in` (an email arrived), `app.inbox_moved` (two customers became one), `app.inbox_forget` (a customer asked to be deleted) |
| `inbox/Inbox` | the page: list and conversation. `subject` is the subject of a first email |
| `inbox/History` | the history for the customer's page. `person` is the key of a customer, `titles` the words for email codes |
| `inbox/server` | `inboxAction(deps, body)` for the one route behind both, `/api/staff/inbox` |
| `inbox/inbox.css` | `--brand --on-brand --text --surface --soft --muted --line --alert --focus` on `.aki` and `.aki-history` |

## Keys

A conversation is `chat:<id>`, `lead:<id>`, `text:<id>`, `mail:<hash>` (the sender is proven) or `mailx:<hash>` (only typed). A customer is any other key, `customer:<id>` for example. A key never holds an address, because it stands in the page address.

## Rules

- A typed address never links by itself. It is suggested, and a person presses Yes, link. Linking sends nothing, is in the audit log and can be undone.
- An email is proven by SPF or DKIM, or by an answer from that address to an email we sent there.
- An answer to an email we sent goes to the conversation that email was in, by `In-Reply-To`.
- What a role reads and writes is decided in the database by two hooks. Role agents are refused.
- A waiting email opens the To do of `reply-watch`. Nothing old opens one on the first run.

## Hooks a business fills

Write these again after the template (`create or replace`). Each has an empty default, except the chat ones.

| Hook | Gives |
| --- | --- |
| `_inbox_own()` | conversations the kit does not know: forms, texts, calls |
| `_inbox_own_lines(convs)` | their messages |
| `_inbox_joined()` | pairs that are one by nature, such as a chat and the lead made in it |
| `_inbox_card(person)` | name, email, phone, page and last records of a customer |
| `_inbox_sees(staff, person, lead)` | may this person read it |
| `_inbox_can(staff, what, person, lead)` | may they answer by `email`, `chat` or `text`, or `link` |
| `_inbox_find(text)` | the search behind Link to a customer |
| `_inbox_people()` | every customer with email and phone, for suggestions |
| `_inbox_events(person, before)` | work, updates and visits for the history |
| `_mail_people(address)`, `_mail_items(...)` | from `inbound-mail` |
| `_inbox_text`, `_inbox_opened`, `_inbox_lead_answered` | send a text, mark texts read, a lead was reached: only where the business has them |
| `_inbox_chats`, `_inbox_chat_lines`, `_inbox_chat_read`, `_inbox_chat_do` | only for a business with its own chat tables |
