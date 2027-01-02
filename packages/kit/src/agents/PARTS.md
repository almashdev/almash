# What the engine of the agents calls (REQ-162)

The parts `ask`, `outreach`, `collect` and `reach` as tools of a role agent. SQL: `sql/agent-calls.sql.tmpl`, after the parts a business takes. A part that is not there refuses in plain words, and so does one that is switched off. Everything starts off.

Every function takes one `jsonb` with `role` (`app.agent_role.role`) and `item` (the id of the `app.agent_item` that runs), and answers `{"ok": true, ...}` or `{"ok": false, "refused": true, "message": "..."}`. The message is for the agent: it says what to do. An error that is raised is a fault, not a refusal: try again, or hand back. For all of them: "This agent is switched off, or there is none with that role." and "That item is not running for this agent."

| Call | Payload, beside `role` and `item` | Answer, beside `ok` | Refuses when | Part and what does the work |
|---|---|---|---|---|
| `app.ask_person(p)` | `question`, `advice`, `options`: 2 or 3 of `{label, note, recommended}`, `about` (what happened), `for` (key of an audience, left out: the Admins) | `{id, kind: "question", for, asked_of, message}`: `for` is who may answer. Or `{id, kind: "todo", for, message}`: safety, money out, or a person has it already. Then `id` is the To do and no answer comes back by itself | only previews (unless its tool has `"preview": false`); questions are off; no question, no advice; not 2 or 3 different answers; too long | ask: the hand-back `app._agent_finished`. **The item is over**: the runner does not finish it. A `finish` that comes all the same gets its state, not an error |
| `app.ask_answer(p)` | none. `item` may be over | `{id, question, status: open, answered, ended or todo, answer, key, by, why, next_item}` of the question this item asked, or whose answer it brings. `by` is "An Admin" or "A person of our team", never a name | the item asked nobody | ask: read where it stands, nothing is copied, so `app.ask_forget` still removes a person's words |
| `app.outreach_next(p)` | none | `{kinds: [{kind, label, who, openings, needs_story, wanted}], stories, contacts}`: only kinds that want somebody | nobody is wanted now: off, full, or no working hour | outreach: `app.outreach_tool` |
| `app.outreach_add(p)` | `kind, organization, email, page_url, country` (CA or US), `opening` (1 to 9), `person, role_title, city, story` | `{id, status, next}` | we know them, they are on the stop list, the address is not theirs, a field is wrong | outreach: `app.outreach_save` with no id. The site reads the page and sends |
| `app.outreach_record(p)` | `id, outcome` (`published`, `declined`, `close`, `note`), `published_url, note` | the contact | not this agent's kind | outreach: `app.outreach_save` with an id |
| `app.outreach_sent(p)` | none | `{today, letters: [{contact, kind, organization, letter, state, sent_at, they}]}`, 30 days, at most 50. No addresses | not an agent of these letters | outreach. Read only: the site sends and writes down what was sent (`app.outreach_claim`, the outbox). An agent marks nothing as sent |
| `app.collect_next(p)` | `person`, only when the item is not `collect:<person>@<day>` | `{person, owes: [{number, item, what, owed, one_link_at_most_cents, made_of, page, they_pay_by}] or [{number, do_not_ask}], asked_on}` | the item is not about them; only previews | collect: `app.collect_agent(staff, 'owes')`. Which person is next comes as an item of `app.collect_work` |
| `app.collect_ask(p)` | `words`, `person` as above | `{sent, way, request}`: it picks the text or the email itself | switched off; not its own item of today; outside the hours; paid, answered, promised, on hold, or a question about them waits for a person; a wrong amount, a threat, a discount, more time | collect: `'ask'` |
| `app.collect_pay_link(p)` | `owed`: number or item, `cents` (left out: all that is due) | `{url, cents, for}` | nothing is due; more than is due; on hold; somebody else's | collect: `'link'` |
| `app.reach_send(p)` | `customer` (id of the record or the conversation), `words`, `kind`: `reply`, `notice` or `marketing` | `{sent, way: app, whatsapp or text, id, counted_as}` | the item is not about them; only a person writes to them; written to already in this item; a phone number, a gift, a wrong figure; it asks for money (that is `collect_ask`); no way that they allow; only previews | new here, with two hooks. The order is app, WhatsApp, text. Advertising never goes by WhatsApp. `reply` counts only in a conversation with that person; elsewhere, and for `notice`, the rule decides: words that sell, or a lead we follow up, are marketing (`counted_as` says so), and need that consent. An item of a phone call writes only to its caller, and after a question about a call words that sell stay marketing. When one way says no, the next is tried |

**With five agents** (`FIVE.md`; apply `five-agents.sql.tmpl` before the parts): the calls take the agent's role for an item of its desk, and the desk does it with its own account and limits. A desk counts as its agent for letters, pay links, one question a matter and the name people read. The work (`app.outreach_work`, `app.collect_work`) comes to the row that has the tools: give `outreach_*` to the agent of growth and `collect_*` to `finance`. `pass_to` is no question: an item that waits for a person is not passed on.

Not in the table, because they have a name and a caller already:

| Need | Call |
|---|---|
| look before asking: what others asked and what was answered | `agent_op(key, 'ask_check', {id, ask})` |
| work that waits | `app.outreach_work(role)`, `app.collect_work(role)` in the business's `app._agent_work` |
| is this email an answer to a letter, and what to do | `app.outreach_answer(from, subject, ref)` |
| may these words about money go out; they named a day | `app.collect_agent(staff, 'check', {person, body, ask})`, `(staff, 'promised', {person, day})` |
| card disputes | `app.collect_agent(staff, 'disputes')` and `answerDispute` of `@almash/kit/collect` |
| a question on the phone of staff | nothing to call: `ask_person` rings, and `sql/ask-reach.sql.tmpl` takes it to WhatsApp |

## The answer of a person

It is on the same item (`ask_answer`), and it arrives as the next item of the same agent: "A person of our team decided: ...", with what the agent had found. That item has the same conversation (`<conversation>@decided-...`), or source `staff` when it was no conversation. It comes once. "I'll handle it" brings no item: a person does it.

## As tools of a business

```sql
-- in app._agent_own(p_staff, p_name, p), before the business's own names
if p_name in ('ask_person', 'ask_answer', 'outreach_next', 'outreach_add', 'outreach_record', 'outreach_sent', 'collect_next', 'collect_ask', 'collect_pay_link', 'reach_send') then
  return app.agent_part(p_staff, p_name, p);
end if;
```

`app.agent_part` takes the role from the agent's account and the item from the run, whatever the model wrote, and raises a refusal, so the step is written down as refused. In `agents.json` a tool is `{"tool": "ask_person", "call": "own_do", "name": "ask_person", ...}`; the reads (`ask_answer`, `outreach_next`, `outreach_sent`, `collect_next`) are `own_read`. `collect_ask` and `collect_pay_link` need `owes` read first (tag `collect_next`). `collect_pay_link` has `"prepares": true`: it asks a person to pay and moves nothing. `reach_send` has `"body_key": "words", "target_key": "customer"`. `options` has `"type": "array"`. A preview asks nobody and sends nothing.

## What a business writes for reach_send

| Hook | Gives | Until it is written |
|---|---|---|
| `app._reach_ways(customer, kind) returns text[]` | some of `app`, `whatsapp`, `text`: how they can be written to now, after stops, bounces and consent for this kind | nobody is written to |
| `app._reach_sells(words) returns boolean` | does this text sell something: then it is marketing | the kit's own list of words |
| `app._reach_send_as(staff, customer, way, words, kind) returns text` | sends it as any message of staff goes, and answers its id. Raises when it cannot, and keeps nothing then. On the shared line both phone ways are the business's text queue, with `by: 'whatsapp'` for WhatsApp | it refuses |
