# Kit 0.131.0: what the role agents need (REQ-162), and three repairs of the chat, texts and follow-ups (REQ-150)

Every part for the agents ships OFF. Installing the tag asks nobody, writes to no customer and changes no reminder. Each part is switched on by an Admin of the business.

**What is on from the first day**, because it has its own default or is a repair:

- Hub 0067: the greeting to the team on ten holidays (`hub.setting` `team.greetings` is `true`). Every active person of the team gets that email. To keep it off, set it to `false` before the next holiday.
- Hub: an automatic text of a business keeps to 300 letters, in whole sentences.
- The website's chat never gives the same answer twice in a row.
- With `follow-watch-tick`: the To do "follow-ups to leads are late" comes without the agents' box. Closed by a person while they are late, it stays closed for a day.

| Part | What it is | Off by |
|---|---|---|
| ask: `sql/ask.sql.tmpl`, `ask`, `native-app/AskScreen` | An agent asks the right person one question with its advice and two or three answers. It covers the screen until somebody answers or puts it off, and the answer goes back to the agent. A question or a To do for each matter, never both. Safety and money out stay a To do. Staff never read money, last names or contacts they may not see | `ask_setting.enabled` |
| reach: `sql/staff-reach.sql.tmpl`, `reach`, `comms/whatsapp.ts`, `comms/hub-staff.ts` | A staff alert nobody opened in the app goes on to WhatsApp, then a text, or to an email where there is no phone line. Dropped when they opened it or it is done. One neutral line and a link. Needs hub 0068 | `staff_reach_set.is_on`, and an empty list of alerts |
| ask with reach: `sql/ask-reach.sql.tmpl` | A question reaches the phone with numbered answers, the answer comes back once. First names only. About money, with no known name, or with a street, a code, a figure of three digits or a second name in it: only the link. The sentence that confirms an answer passes the same check | both of the above |
| outreach: `sql/outreach.sql.tmpl`, `outreach`, seeds of eight brands | The Growth agent finds papers, blogs and businesses, the site proves the address on their own page and sends one letter and one follow-up. `runOutbox` asks the database for each letter right before it leaves (`mayLeave`) | every kind, until an Admin has read its sample |
| review asks: `sql/review-asks.sql.tmpl` | One ask and one reminder for every customer, unhappy ones too | its switch |
| collect: `sql/collect.sql.tmpl`, `collect` | The finance agent asks for what customers owe, from one amount and with one owner of reminders. It records, moves and promises no money. Card disputes get one complete answer. A question about a customer that waits for a person holds the requests to them | `collect_setting` |
| calls of the engine: `sql/agent-calls.sql.tmpl` | `ask_person`, `ask_answer`, `outreach_next`, `outreach_add`, `outreach_record`, `outreach_sent`, `collect_next`, `collect_ask`, `collect_pay_link`, `reach_send`: payload, answer and refusals in `packages/kit/src/agents/PARTS.md`. `reach_send` is new: a message to a customer by the app, WhatsApp or a text. The rule says whether it is an answer, news or marketing, not the agent | every part's own switch; `reach_send` by its two empty hooks |
| chat, texts, follow-ups (REQ-150) | The chat never gives the same answer twice in a row, automatic texts keep to 300 letters, late follow-ups are counted by the site's own tick: `docs/changes/2027-01-02-six-changes.md`. These are repairs and work with the tag and their migration | not a switch |

Changed in functions that exist: `app._agent_finished`, `app.agent_op` (`finish` takes `ask`, new step `ask_check`), `app.reply_watch`, `app.inbound_mail_take` (column `in_reply_to`), all by `patch_fn`. `app.outreach_claim` says no to a letter that went already, also when the sender works on an old list.

With the five agents of 0.128.0: a role that is now a desk counts as its agent for who may do what, for the name people read and for "one question a matter". `cs` and `ops` of the parts are customer_service and operations, and `growth` is the agent of that team whatever its role is called. Answered calls, learning and exact words are the ones of 0.128.0. A person who answers a question with `say exactly "..."` has those words sent. A question about a phone call, and its answer, stay in the caller's conversation (`about_ref`).

Repairs after the last reading:

- An item of a phone call writes to its caller only: one person, never somebody the caller named.
- After a question about a call is answered, words that sell stay marketing. Any other answer is an answer.
- `app.ask_forget` also clears the question on an item of a phone call of that person.
- Hub: a sign-in or signing code never goes by WhatsApp, because the hub keeps it hidden.

## A business's steps, in order

1. The hub first: migrations 0067 and 0068 are live. 0063 to 0066 (kit 0.128.0) come before them.
2. Install the tag. Take the inbox of 0.127.2 when it is not in yet.
3. One migration with `patch-fn.sql.tmpl` in front, in this order, leaving out what does not fit the business. With five agents, `five-agents` and its templates (`src/agents/FIVE.md`) come before all of it: `text-fit`, `follow-watch-tick`, `staff-reach`, `ask`, `outreach`, `review-asks`, `collect`, `ask-reach`, `agent-calls`. `ask-reach` only with both `ask` and `staff-reach`. `agent-calls` always last.
4. The hooks of each part, in the same migration. The tables are in each README: `src/ask`, `src/reach`, `src/outreach`, `src/collect`, and `src/agents/PARTS.md` for `reach_send`. `_ask_about` with the customer's name is the one that decides most: without it a question goes to the Admins and the phone only gets a link.
5. Rows: `ask_audience` (who answers what), one neutral line for each staff alert, the seed of the letters, the settings of collect.
6. The tick: `runReach`, `runOutreach` after the email sender with `mayLeave`, `app.review_asks`, `app.collect_watch`. The site's own reminders ask `app.collect_site_may_remind` first.
7. Routes and pages: `/api/staff/ask`, `/api/staff/outreach`, `/api/staff/collect`, `POST /comms/answer` of the internal API, and the pages in the READMEs. Every role that sees them, and the phone app.
8. `app._agent_own` passes the ten names to `app.agent_part`, `app._agent_work` adds `app.outreach_work` and `app.collect_work`, and `agents.json` gets the tools.
9. Security tests and types: the new tables and functions. One test for each hook.
10. Switch on, one part at a time: reach with two urgent alerts, ask once the runner asks, then one kind of letter, review asks, and collect last.

PiggyBank stands alone with its own schema: outreach fits it, the others need its own version. TokenRocket has no phone line: reach with `after_app = 'email'`.

Tests: `sql/tests/77` to `84` (`84_agents_parts.sql` runs the parts together), `src/outreach/outreach.pg.test.ts` with the real sender, `hub/db/tests/53_whatsapp.sql` with a question exactly as the kit gives it, and the unit tests of each part.

Agent instructions: each business: the brief says when to call `ask_check` and `ask_person`, and the sections OUTREACH and COLLECT; the runner does not finish an item after `ask_person`
Guide: each business: "When an agent needs you, its question covers your screen", "Alerts outside the app", "Outreach", "Money owed"
What's new: none here, each business writes its own lines when it switches a part on
Deck: none, shared code
