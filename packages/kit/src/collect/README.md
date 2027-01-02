# collect: the finance agent asks for what customers owe (REQ-162)

One line for each customer who owes, with the day of the next request. The finance agent asks at most six times in about three weeks, once a day, between 9 and 20 local time. In any 30 days it asks at most eight times, also when they answer in between (`window_days`, `window_max`). It stops when they paid, named a day, asked something, or when somebody looks at their money. Everything starts off.

| Part | What |
| --- | --- |
| `sql/collect.sql.tmpl` | tables, hooks and every rule |
| `collect/CollectList` | the page of Finance and Admins: who owes, what happens next, who is not asked and why, "Stop asking" |
| `collect/OwedLines` | the lines a sum is made of, on the customer's pay page |
| `collect` | `collectAction(deps, body)` for the one route, `answerDispute(deps, id)`, and for the phone app `collectBlocks`, `collectPersonBlocks`, `owedLineBlocks` |
| `collect/collect.css` | `--brand --on-brand --text --bg --muted --line --focus --radius` on `.akc` and `.akc-lines` |

## Two rules that are never broken

**One amount.** What somebody owes comes from `app._collect_owed_rows` and from nowhere else. Write it over `app._bank_owed()`, which the business filled for bank payments, and add what that one lacks: the person, since when, and the reason to wait. Never add up a second sum.

**One owner of reminders.** `app.collect_owner()` answers `site` or `agent`.

- `site`: the business's own reminder jobs. So it is while this part is off, and by itself again as soon as the agent is switched off or only previews.
- `agent`: the switch is on and its agent runs. The jobs of the site stop, because each asks `app.collect_site_may_remind(item)` first.
- What the site sent counts: `app._collect_reminded` gives those times, they are part of the six, and the wait starts at the last one. In the other direction the site waits 72 hours after a request of the agent.
- "Do not chase", a named day and money that is being checked stop both. A stop on a person covers every item of theirs, small ones and other accounts too.
- A named day holds for what was due when they named it, for both, until 10:00 the day after. What falls due later is asked for by itself, without the promised sum.
- A question nobody answered holds the agent for as long as it takes. After 3 days a To do `collect_unanswered` asks for an answer. An item of the agents' inbox that ended as done counts as answered.

## Being checked is not owed

These stop every request about everything that person owes, and the agent sees the reason without an amount: an e-Transfer with status `new` that carries their number, their full name or exactly the amount; a payment with status `pending`; cash that somebody only mentioned; and any `hold` of the business that starts with `being checked` (a transfer they told us about). So do an open refund and an open card dispute. Money that was given back stops the one item, for the reminders of the site too and also while this part is off. A To do says so, and a person lowers the total or presses "It is owed" under Not asked. More given back later asks again. Nobody is told that an order is paid: `app.collect_text_error` refuses those words, and also "your payment did not arrive", words that give time ("pay later, no problem"), an amount above what is due beside owe, pay or due, and in a request every web or email address that is not the page of what they owe, with or without `https`. A smaller amount is taken only when the customer offered to pay it from now on.

## A card dispute is answered once

`answerDispute` claims, sends, and writes down the end. A timeout, or an end that could not be written down, leaves it `unknown`: it may have gone out. It is never sent again by itself. A To do asks a person to look at the card company and press "It went out" or "It did not go out" on Money owed.

## Wire it in, step by step

1. **Migration.** Needs `payments`, `bank-receipts`, `role-agents`, `agents-always-answer` and `todo-rules`. Copy `collect.sql.tmpl`, fill `{{TIMEZONE}}` and `{{STAFF_TABLE}}`. Then the hooks below, with `create or replace` and the same signatures. Then the change of step 3.
2. **Hooks.**

| Hook | Gives | Left as it is |
| --- | --- | --- |
| `_collect_owed_rows(now)` | the one amount, a row for each open item. `person`: the customer's id, never an address. `since` is needed. `open_cents` is all of it, `due_cents` what is due by now. A test record and what was never accepted are not listed | nobody owes |
| `_collect_owed_near(item, now)` | the same rows for the customer of one item: that item and all else they owe, also on other accounts. Same query as the first hook, with the person of the item in the `where` | it works, and reads everybody for each reminder. **Write it** before step 3 |
| `_collect_lines(item)` | what it is made of, paid parts with a minus. They must add up to `open_cents` | no lines are shown |
| `_collect_keys(person)` | other accounts of this human and their conversations (`chat:<id>`), as the agents name them | the person alone |
| `_collect_words(person, from)` | what was written and said, and by whom | no answer stops a request. **Must be written** |
| `_collect_reminded(person, from)` | when the site's own reminders went | they do not count. **Must be written** |
| `_collect_ways(person)` | `text`, `email`, `chat` that work now, after stops, bounces and consent | nobody can be written to |
| `_collect_send(staff, person, way, body)` | sends one message as staff do, answers its id | refuses |
| `_collect_link(staff, item, cents)` | the pay page for that much. It charges nothing, and works the amount out again when it is opened | refuses; the `url` of the item still works |
| `_collect_cash_recorded(item, number, since)` | cash was recorded | reads `app.payment` |
| `_collect_dispute_file(dispute)` | the parts of the file, done or not | no file, so no answer |

3. **The site's own reminders.** In each job of the table below, before it sends: `continue when not app.collect_site_may_remind(r.id::text);` (with the same `item` as the hook). Use `pg_temp.patch_fn`. A reminder before the due day is no request for a debt: leave it.
4. **Tick.** `select app.collect_watch()` every 20 minutes. It opens and closes the To dos.
5. **To dos.** Put the business's own role on the rules: `update app.todo_rule set role = '<who calls>' where src = 'collect_no_answer'`, and `<Finance>` on `collect_check`, `cash_not_recorded`, `collect_unanswered` and `collect_dispute`. Put its page in `collect_setting.page_url` and in `todo_rule.url`.
6. **Settings**, one row in `app.collect_setting`: `agent`, `link_roles`, `see_roles` (the business's names), `gap_hours`, hours, `min_cents`, `at_once`, `per_day`, `ways`.
7. **Route** `POST /api/staff/collect`: prove who asks, then `collectAction({ read: () => door('collect_page', by), act: (p) => door('collect_do', by, p) }, body)`. Put both names on the door's list.
8. **Page** `/staff/collect`: `<CollectList money={money} day={day} link={(p) => '/staff/customers/' + p} />` and the css. One menu line "Money owed", for Finance and Admins.
9. **Pay page**: `<OwedLines lines={lines} money={money} />` with `app.collect_lines(item, ask)`, after the page proved that it is theirs.
10. **Phone app**: a view `/staff/collect` with `collectBlocks`, one person with `collectPersonBlocks` (acts `collect_stop`, `collect_resume`, `collect_owed` and, on the list, `collect_dispute`, which call `collectAction` with `stop`, `resume`, `owed` and `dispute`), and `owedLineBlocks` under the amount on the pay screen.
11. **Agent**: see the calls below.
12. **Tests**: a row of each kind of debt against the business's own "what is owed"; each reminder job stays silent while the agent owns it; a role without money is refused.
13. **Guide** for Finance: "Money owed shows who owes and when they are asked next. Stop asking needs a reason. A To do tells you whom to call."
14. Switch it on in Settings on the page. It refuses while one of the first hooks is still the empty one. Nothing old floods out: four at a time, twenty a day, and the clock of "nobody asks" starts at the switch.

## The businesses today

Read on Jan 2 2027 in each `main`.

| Business | What is owed | The amount today | Reminders today | Fits |
| --- | --- | --- | --- | --- |
| Ajar | rentals, monthly payments, extensions, charges, company invoices | `app.owed_open()` behind `app._bank_owed()` (`0277_etransfer_match.sql`), `app.owed_cents`, `app.owed_rows` (`0204_still_to_pay.sql`) | `app.notice_rounds`: `renter_balance_reminder` every `balance_chase_days`, counted in `app.rental_chase` (`0264_carry_emails.sql`); company invoices soon and overdue (`0060`) | Yes. A transfer they told us about is a hold. Accepted and never paid is no debt |
| Boook | stays and damage claims | `app.owed_cents` (`0203_still_to_pay.sql`) behind `app._bank_owed()` (`0262_etransfer_match.sql`) | `app.balance_reminders()` at 24 and 72 hours, a To do at 96 (`0144_card_money.sql`) | Yes |
| CleanGuys | invoices, finished jobs with no invoice, deposits of signed quotes | `app.client_owed`, `app.invoice_left` (`0168_what_is_owed.sql`) behind `app._bank_owed()` (`0224_etransfer_match.sql`) | `app.job_balance_chase()` on days 1, 7 and 14 (`0033_job_money.sql`); `app.deposit_rest_chase()` (`0224`) | Yes. `app.etransfer_told` is a hold |
| Zillions | orders | `app.order_owed`, `app.order_due` (`0154_price_changes.sql`) behind `app._bank_owed()` (`0216_etransfer_match.sql`) | `app.orders_owed_chase()` on `owed_remind_days` (`0212_follow_ups.sql`) | Yes. `app.order_said_sent` is a hold. A new order that was never paid is no debt |
| AdRunners | booked slots and tips | `app.booking_due_cents`, `app.owed_rows` (`0136_still_to_pay.sql`) behind `app._bank_owed()` (`0184_etransfer_match.sql`) | `app.job_promo_balance()` every `balance_chase_days` (`0029`, changed in `0136`) | Yes. `app.etransfer_waiting` is a hold |
| BuyBack | nothing: it pays the seller | none | none about money owed | No. Only the rule for disputes could be used, and it has its own `app.dispute` with a pack (`0054`) |
| TokenRocket | invoices of projects, paid in crypto | `app.client_owed` (`0108_owed.sql`). No `app._bank_owed()` | none to the client; a To do `invoice_overdue` (`0024_projects.sql`) | In part. Crypto only: `ways` is `{email}`, the link is the invoice page, a transfer seen on the chain and not confirmed is a hold, and there are no card disputes and no cash. Needs `payments` and `bank-receipts` for the tables this part reads |
| PiggyBank | nothing: paid ahead in crypto | none | `app.reminders_due()` is about quotes that end (`0010_account_extras.sql`) | No |

## Calls for the engine

The runner, the briefs and the role map are not in this part. `app.collect_agent(staff, name, p)` is for the business's `app._agent_own`. `staff` is the agent's own account. A refusal is an exception in plain words.

| Call | Arguments | Answer |
| --- | --- | --- |
| `app.collect_work(role)` | the role | rows for `app._agent_work`: source `routine`, ref `collect:<person>@<day>` or `dispute:<id>@<day>`, kind `collect` or `dispute`. Empty for every other role |
| `owes` (read) | `person` | `{person, owes: [{number, item, what, owed, one_link_at_most_cents, made_of, page, they_pay_by}] or [{number, do_not_ask}], asked_on}` |
| `check` (read) | `person, body, ask` | `{error}`, null when it may go out. For every message of an agent about money to somebody who owes |
| `link` (do) | `item, cents` | `{url, cents, for}`, no more than is due. Finance and customer service |
| `ask` (do) | `person, body` | `{sent, way, request}`. Only from its own item of today. Checks all again, then sends once |
| `promised` (do) | `person, day` | `{quiet_until}`, 14 days at most |
| `disputes` (read) | none | the disputes that wait, the earliest deadline first, with what is missing |
| `answerDispute` (TypeScript) | the dispute id | claims (`dispute_claim`), sends, then `dispute_sent`, `dispute_failed` or `dispute_unknown`. `send` answers refused only on a clear no (4xx), and throws on a timeout or a fault of the card company |

What the brief COLLECT has to say: read `owes` first; empty or `do_not_ask` sends nothing. They say they paid: ask once for the day and the name it was sent under, and hand back. Cash: ask for nothing, hand back. They question the amount: answer once with `made_of`, then hand back. Else at most three short sentences: what it is for, the amount, the link; a later one says something new. A part they offer is taken. A day they name: thank them and call `promised`. What has `they_pay_by` is not asked for. A plan, a lower price, a refund or a reproach is never the agent's.

On an agent's tool list `ask`, `link` and `promised` are writes and need `owes` first. The other agents leave out of their follow-ups whoever `app.collect_rows()` lists.

## What was left out

Recording or moving money, a card charge, a lower price, partner costs and car switches. The reference platform asks from its message desk. Here the request has a door of its own, so the count, the hour and the words are checked in the transaction that sends it.

The calls of an agent with one payload each, and what they refuse: `src/agents/PARTS.md`.
