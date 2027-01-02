# ask: an agent asks the right person (REQ-161)

When an agent needs a person, it asks one question: who it is about, what happened, its advice, two or three answers to tap. The question covers the whole screen of the Admins, or of the staff it is for, until one of them answers or puts it off. The answer goes back to the same agent, which finishes the job. It starts off and sends nothing by itself.

It does not fit a business as it is when its tables are not in `app` (`app.todo`, `app.alert`, `app.agent_item`) or its staff door takes a session id: adapt the template there first.

## How it replaces the To do "needs a person"

`app._agent_finished` (agents-always-answer) ended in `app._agent_handback`. It now ends in `app._ask_or_todo`, which picks one of the two for each matter:

| The agent hands back | What a person gets |
|---|---|
| with a question (`ask.question`) | the question, no To do |
| with no question, one is open for that conversation | its words are added to the open question |
| with no question | the To do, as before |
| safety or money out | the To do, and a question that only opens it: no answers to tap |
| paused, a person keeps the conversation, somebody took the To do, or the same was answered in the last two days | the To do, as before |
| an open To do that nobody took, and now a question | the question takes its place, with what the To do said |

Work that started from a To do keeps that To do: it gets a line that says somebody was asked. Switched off, every open question becomes the To do it stood for, within a minute.

## Wire it in

1. **Migration.** `patch-fn.sql.tmpl`, then `ask.sql.tmpl` with `{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}`, `{{TIMEZONE}}`, `{{TODO_PERSON}}` filled as for todo-rules. It goes after role-agents, todo-rules, agents-always-answer and six-misses. Raise the schema marker and the generated types.
2. **Who answers what.** One row for each audience in the same migration. No row: everything goes to the Admins. `sees_money` and `sees_contact` stay false unless that role sees prices and customer contacts already.
   ```sql
   insert into app.ask_audience (key, label, roles) values ('operations', 'Operations', '{ops,crew}');
   update app.ask_setting set admin_url = '/admin/ask', staff_url = '/staff/ask';
   ```
3. **Hooks**, each a `create or replace` with the same arguments:
   - `_ask_about(item, ask)`: what the work is about, from `item.source_ref`: `{entity, ref, name, what, at, test}`. `name` is the customer (staff see the first name only; with no `name` the question goes to the Admins unless the audience has `sees_contact`, so give it whenever you know it, and for work about nobody the name of your business), `at` is when it starts (the answer is needed an hour before), `test` marks a test record (rings nobody).
   - `_ask_open(staff, admin, entity, ref)`: `{url, label}` of that record for this person.
   - `_ask_over(question)`: why nobody has to answer any more ("The order was cancelled"), else null.
   - `_ask_person(audience, item, about)`: one person in place of the whole audience, else null.
   - `_ask_learned(question)`: what the agent learns. Called after each answer; a fault in it stops nothing.
   - `_ask_address(staff, channel, address)`: whether the address is still theirs (answers by number).
   - `_ask_tell`, `_ask_unsend`: work as they are. `_ask_tell` writes `app.alert` with code `ask`; `_ask_unsend` empties every table named `push_outbox` with a `status`. Another queue: replace it.
   - `_agent_person_wrote` of agents-always-answer closes a question when a person wrote to the customer.
4. **Staff door.** Let `ask_read` and `ask_do` through for Admins and staff.
5. **Route** `src/app/api/staff/ask/route.ts`:
   ```ts
   export async function POST(req: Request) {
     const me = await staff(); // 401 when nobody is signed in; the cross-site guard as on every staff route
     return Response.json(await askAction({ read: (what, p) => door(me, 'ask_read', what, p), act: (what, p) => door(me, 'ask_do', what, p) }, await req.json()), { headers: { 'cache-control': 'no-store' } });
   }
   ```
6. **Full screen.** In the Admin and the staff layout, once: `<AskScreen quiet={viewingAs} version={live.ask} onCall={onCall} />` from `@almash/kit/ask/AskScreen`, and `@import '@almash/kit/ask/ask.css'`. `onCall` is a function of the module: `() => voiceState().phase !== 'idle'`. Leave it out where there is no phone. `version` changes with the live topic `ask`. Put `data-ask-hold` on a page that holds the person: a handover, a signature of your own. A payment: the card window of the kit and Stripe's fields are known; put `data-pay-hold` around any other card form while it is open. An error pill, a running save (`aria-busy` on its button or form, or `data-ask-busy`) and a frame with the cursor in it keep the question in one line.
7. **Pages** `/admin/ask` (`<AskPage home="/admin" count />`) and `/staff/ask` (`<AskPage home="/staff" />`), and a menu line "Questions of the agents" in both. An alert opens `?q=<id>` there.
8. **Phone app.** In the signed-in staff portal: `<AskScreen call={(b) => api.post('/api/staff/ask', b)} open={openPath} onPage={path === '/staff/ask'} version={alerts} />` from `@almash/kit/native-app/AskScreen`. Same model and answers as the website. `useAskHolds(focused)` in a signature or handover screen, `setAskCall(on)` from the phone part, `setAskPay(on)` while a card form or a wallet is open, `setAskQuiet(on)` while a customer holds the device. An alert tap opens the page of step 7 (`native-app/alert-taps`). An app with no update yet opens that page too.
9. **Switch on**, as an Admin: `ask_do(staff, 'settings', {"enabled": true})`, or the same through the route: `{action: 'do', do: 'settings', set: {enabled: true}}`. Do this after the runner sends `ask` (below). Without it nothing changes: every hand-back stays a To do.
10. **Deleting a person.** `app.ask_forget(convs, entity, refs)`: every conversation (`lead:<id>`, `chat:<id>`) and every record of theirs. Call it where you delete the rest. To dos of your own with their words in it are yours to clear.
11. **Tests.** The role crawl opens both pages. One DB test with your hooks: a question for staff shows no price and no last name; a cancelled record ends its question.
12. **Guide line.** "When an agent needs you, its question covers your screen. Tap an answer, type one, or choose when it asks again. Close leaves one line at the bottom."

## Rules to keep

- Staff never read a question with money, an owner or the law in it unless their audience has `sees_money`: it goes to the Admins. The words are settings (`safety_words`, `money_out_words`, `private_words`), wide on purpose.
- Money out is never approved with an answer.
- The first answer counts. The second person reads who answered and what.
- Close, or opening the record, puts every waiting question in the line at the bottom. A new one covers the screen again.
- A question of staff that waits three hours (`pass_up_minutes`) goes to the Admins too. That time is ours (`pass_up_by`): "Needed by" and "At 8 am" know only the time the work itself needs it.
- An Admin's answer with money, a contact or a last name in it is shown to staff without that right as "answered by X".
- A question ends when a To do is made for the same matter, when a person takes the conversation, and, when it points to a To do, as soon as somebody takes that To do. A conversation closed to the agents with nobody's name on it goes to the Admins.
- A daily check is one matter, whatever its date.
- "I'll handle it" gives a person the To do it came from only when that To do is for their role; else they get one of their own.

## Calls for the engine

| Call | Arguments | Answer |
|---|---|---|
| `agent_op(key, 'ask_check', …)` | `{id, ask}` | `{ok, ask: true}` or `{ok, ask: false, why, known}`; `people: [{for, label}]` are the audiences |
| `agent_op(key, 'finish', …)` | as today, plus `ask: {question, about, advice, options: [{label, note, recommended}], for}` with `result: 'hand_back'` | as today, plus `question` (its id) when one was asked or added to |
| `agent_op(key, 'next', …)` | as today | `item.detail` carries what people decided before, under "WHAT WE ASKED A PERSON ABOUT THIS". An answer comes as a new item of the same agent: "A person of our team decided: …" |
| `app.ask_read(staff, 'list', {})` | | `{on, questions, later, morning}` |
| `app.ask_read(staff, 'count', {days})` | Admin | `{on, today, open, days: [{day, asked, unread}], agents: [{agent, name, asked, answer_minutes}]}`; `unread` were asked before the agent read anything |
| `app.ask_do(staff, 'answer', …)` | `{id, key}` or `{id, text}`, `via` | `{ok, status, answered_by, answer_text}`; a refusal says who was first |
| `app.ask_do(staff, 'later', …)` | `{id, in}`: minutes of the setting, or `morning` | `{ok, until}` |
| `app.ask_forget(convs, entity, refs)` | `text[], text, text[]` | how many questions lost their words |
| `app.ask_sweep(now)` | runs each minute in `app.reply_watch` | how many changed |

The brief of each agent needs one rule: look on the site and at what the others asked first (`ask_check`), then ask one short question with your advice and two or three answers, and put `for` when staff can answer it.

As tools with one payload each (`app.ask_person`, `app.ask_answer`): `src/agents/PARTS.md`.

On the phone: with the part `reach`, apply `sql/ask-reach.sql.tmpl`, and the three calls below stay unused. They are for a channel of your own (Telegram):

| Call | Arguments | Answer |
|---|---|---|
| `app.ask_due(channel, now)` | | rows `(question_id, staff_id, urgent)`: open, not opened in the app in time, not in quiet hours unless urgent, not sent there yet |
| `app.ask_message(question, staff, channel, address, origin)` | `origin` is `https://host` | `{text, url, urgent, first_no, slots}` and the numbers are kept; null: nothing to send |
| `app.ask_reply(channel, address, text)` | the proven sender | `{handled, reply}`; `handled: false`: an ordinary message |

Just before it sends, that channel checks that `app.ask_question.status` is still `open`. The name of an agent comes from `app.agent_name(key)` once that exists, else from its label.
