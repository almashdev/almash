# Five agents in a business (REQ-162)

Olivia (customer service), Felix (sales), Gordon (operations), Victoria (finance), Skye (growth). A role whose agent goes becomes a **desk** of one of them: same account, tools, brief, limits and history; no key and no switch of its own. Names are for the staff only.

Follow this page from top to bottom. It takes a brand through all six templates in one migration. More on a part: `WORDS.md` (words, waiting, supply), `KNOWLEDGE.md` (what our people tell customers), `docs/changes/kit-agents-calls.md` (the steps of a call). The examples are Boook's and run as they stand.

## Who is who
| | customer_service | sales | operations (desks) | finance | growth |
|---|---|---|---|---|---|
| ajar | support | NEW sales, split from support: `lead`, `follow_up` | trust_safety (admin) | finance | marketing |
| boook | guest_support | sales | operations (crew, admin) | finance | NEW growth |
| zillions | support | sales | production (admin) | finance | NEW growth |
| cleanguys | NEW support, split from sales: `client_chat` | sales | dispatch (admin) | finance | NEW growth |
| buyback | NEW support, split from sales: `client_chat`, `sale` | sales | intake (admin) | finance | NEW growth |
| adrunners | NEW support, split from sales: `client_chat`, `client_text` | sales | ops (admin) | finance | NEW growth |
| tokenrocket | NEW support, split from sales: `client_chat` | sales | delivery (admin) | finance | NEW growth |

A NEW agent works as an existing staff role: `"staff_role": "sales"` (ajar's sales: `"support"`). It starts off; until it is on and trained, the old one keeps the work.

## 1. Before the migration
The kit installs from a tag only (`#kit-vX.Y.Z`): a branch or a commit of almash has no `dist/` and the package is not at its top. To try what has no tag yet, copy the templates from the branch into a test migration and wait for the tag with the rest.

`docs/agents/`: the new agents in `agents.json` with a brief each; `"preview": false` on the admin desk's plain tools (close, snooze or assign a To do, give a lead, notes, answer a crew, a shop or a guest, update a bug report). The table refuses it when the tool, its name or its fixed values hold one of these: approve, accept, reject, decline, verify, confirm, settle, release, offer_send, send_offer, review, decide, publish, catalog, listing, or a word about money. Those stay a preview: leave `"preview": false` out there, or the migration stops. A To do that only an Admin settles (`admin_only` in `app.todo_rule`: two answers, social, bugs, crashes, AI spend) is refused by the kit, whatever the tool allows. Your `todo_rule` row needs its `admin_only` words for that. What a colleague wrote (`staff`, `manual`) an agent may close, snooze and assign, except when its words are about money or an approval. Change `admin.md` to say so, and name `pass_to` in each brief where work goes to another team.

Where the supply side has its own role (zillions, cleanguys, adrunners), that role needs a lead read and a lead message tool (`needs` starts with `lead`, with a `body_key`). Without them ROLE keeps those leads.

## 2. The migration, in this order
| | What | Fill in |
|---|---|---|
| a | `patch-fn.sql.tmpl`, once at the top | |
| b | `five-agents.sql.tmpl` | nothing |
| c | `agents-words.sql.tmpl` (tokenrocket: write `_agent_people` above it) | `{{THEIRS}}` `{{THEIRS_TAG}}` `{{THEIRS_OK}}` `{{PHONE}}` |
| d | `agents-waiting.sql.tmpl` | `{{TIMEZONE}}` |
| e | your `_agent_supply`, then `agents-supply.sql.tmpl` | `{{ROLE}}` `{{OPEN}}` `{{SUPPLY_ROLE}}` `{{SUPPLY_OPEN}}` |
| f | `agents-knowledge.sql.tmpl`, then your `_agent_tokens` and `_agent_site_said` | `{{STAFF_TABLE}}` `{{TIMEZONE}}` `{{QUIZ_ROLE}}` `{{AGENTS_URL}}` |
| g | your `_agent_call_who`, then `agents-calls.sql.tmpl` | nothing |
| h | your change of `app._agent_work`, the seed, `app._agent_five(...)` | |

`agents-learn` and follow-ups are in all seven brands already: do not apply them again. Values that `WORDS.md` does not have:

| Brand | THEIRS_OK | QUIZ_ROLE |
|---|---|---|
| ajar | `confirmed\|active\|returned\|closed` | support |
| boook | `confirmed\|checked_in\|checked_out\|completed` | guest_support |
| zillions | `paid\|in_production\|shipped\|delivered` | support |
| cleanguys | `scheduled\|assigned\|en_route\|in_progress\|completed` | sales |
| buyback | `accepted\|label_sent\|dropoff_booked\|received\|inspected\|final_offer_sent\|final_offer_accepted\|paid_out\|closed` | sales |
| adrunners | `booked\|artwork_ok\|printed\|delivered` | sales |
| tokenrocket | `signed\|deposit_paid\|live\|delivered\|closed` | sales |

Write the bars without the backslash. `THEIRS_OK` must be the words that the read with the tag `THEIRS_TAG` shows as `"status"`: open one and look. `QUIZ_ROLE` is a role that is on today; change it to the new support agent in a later migration, once that one is on. `STAFF_TABLE` is the one of agents-learn, `AGENTS_URL` is `/admin/agents` (adrunners: `/staff/agents`), `TIMEZONE` is `America/Toronto`.

## 3. The functions you write
Every one: `security definer`, a fixed `search_path`, and `revoke all ... from public, anon, authenticated`. No grant: only the kit's functions call them. The templates grant the server two functions, `site_knowledge` and `_agent_call_steps`, and only where it calls `app` functions as `service_role` (it may call `app.agent_op`); a brand whose server comes in another way opens the two as it opens `agent_op`. They grant no table. A closing block that revokes more does no harm.

| Function | Answers | Who has to write it |
|---|---|---|
| `app._agent_people(p_ref text) returns text[]` | the emails (or ids) of the people a ref is about; the ref of an item, of a To do and of a conversation; null when nobody | tokenrocket; the others have it |
| `app._agent_talk(p_from timestamptz) returns table (key text, ref text, email text, at timestamptz, ours boolean, body text, name text)` | each message of a person and of ours | all have it: check that `ref` is the id the agents' items use |
| `app._agent_follow_ok(l app.lead) returns boolean` | may this lead get a follow-up | all have it. buyback lets `partner` through, adrunners `wants` |
| `app._agent_follow_about(uuid)`, `_agent_follow_last(text, timestamptz)`, `_agent_follow_site(text, timestamptz)` | as in follow-ups | all have them, no change |
| `app._agent_supply(l app.lead) returns text` | what somebody is who wants to work with us, null for a customer | all |
| `app._agent_tokens() returns table (token text, about text, value text)` | each price and number an answer may name, as a customer reads it | all |
| `app._agent_site_said(p_from timestamptz) returns table (ref text, at timestamptz, body text)` | what the website's own code and AI wrote | all whose `_agent_talk` leaves that out |
| `app._agent_call_who(p_phone text) returns table (role text, conv text, words text)` | whose number it is, and who serves them now | all but tokenrocket |

Before agents-supply. A word a customer never chose about themselves is no proof: take the field of the form.
```sql
create function app._agent_supply(l app.lead) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case l.role_hint when 'property_owner' then 'an owner who may list a property' when 'vehicle_owner' then 'an owner who may list a vehicle' end $$;
revoke all on function app._agent_supply(app.lead) from public, anon, authenticated;
```
After agents-knowledge. A setting that is empty or 0 gives null: then no line can name it. A line says `{late_checkout}` and shows today's amount.
```sql
create or replace function app._agent_tokens() returns table (token text, about text, value text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.token, x.about, replace(to_char(nullif(app.setting_int(x.key), 0) / 100.0, 'FM$999,999,990.00'), '.00', '')
    from (values ('deposit', 'the usual damage deposit hold', 'deposit_default_cents'), ('late_checkout', 'the late check-out fee', 'late_checkout_fee_cents')) x (token, about, key)
  union all select 'check_in', 'the usual check-in time', app.setting_text('check_in_time')
  union all select 'check_out', 'the usual check-out time', app.setting_text('check_out_time') $$;
create or replace function app._agent_site_said(p_from timestamptz) returns table (ref text, at timestamptz, body text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select m.thread_id::text, m.created_at, m.body from app.chat_message m where m.author = 'system' and m.created_at > p_from $$;
```
Before agents-calls. `conv` is written the way `app._agent_person_wrote` reads it, so that an agent never writes over a person; with no conversation yet, the ref of the work item. Look how `_agent_person_wrote` reads that ref: where a work item itself counts as "a person wrote", give the person's own ref (`client:<id>`), else every call waits for nothing. Name the new agent of a team also while it is off: until it is on, the kit gives the steps to the one it was split from. At most one row: what they have with us now goes before a lead.
```sql
create function app._agent_call_who(p_phone text) returns table (role text, conv text, words text) language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select x.role, x.conv, x.words from (
    select case when k.status = 'checked_in' then 'operations' else 'guest_support' end as role, coalesce('chat:' || t.id, 'request:' || k.id) as conv,
           'Open their stay with read_stay, id ' || k.id || '.' || coalesce(' Open their conversation with read_chat, id ' || t.id || '.', '') as words, 1 as place, k.check_in::timestamptz as at
      from app.customer c join app.booking k on k.customer_id = c.id
      left join lateral (select h.id from app.chat_thread h where h.booking_id = k.id order by h.last_at desc limit 1) t on true
     where c.deleted_at is null and app.booking_holds(k.status) and not k.is_placeholder
       and (c.phone = p_phone or exists (select 1 from app.customer_number f where f.customer_id = c.id and f.phone = p_phone))
    union all
    select 'sales', 'lead:' || l.id, 'Open their lead with read_lead, id ' || l.id || '.', 2, l.created_at from app.lead l
     where l.phone = p_phone and l.merged_into is null and l.status in ('new', 'contacted', 'qualified', 'quoted')) x
  order by x.place, case when x.place = 1 then x.at end, x.at desc limit 1 $$;
revoke all on function app._agent_call_who(text) from public, anon, authenticated;
```

## 4. Work, seed and the five
Splitting: `split_kinds` are values of `kind` in `app._agent_work(old role)`. Give the rows that move their own kind there (`client_chat` for somebody with a paid or confirmed order, `chat` stays for a visitor). A new agent's tools for these conversations need the names the old one has (`app._agent_hold_call` uses them). A check on earlier items in that function asks `i.role = any (app._agent_pair(p_role))`, not `i.role = p_role`.

Boook whole:
```sql
select pg_temp.patch_fn('app._agent_work(text)'::regprocedure, $o$from app._agent_follow_work(p_role) w$o$, $n$from app._agent_follow_work(p_role) w
  union all
  select 'routine', g.what || ':' || to_char((select d from t), 'IYYY-IW'), g.what, g.title, g.detail, 4 from (
    select 'social' as what, 'Social drafts of the next 14 days' as title, count(*) || ' drafts: open them with social_posts, better the weakest three.' as detail, count(*) as n
      from app.social_plan_post s where s.status = 'draft' and s.day between (select d from t) and (select d from t) + 14
    union all select 'leads', 'Where the leads of this week come from', 'Open leads_figures for 7 and for 30 days. One To do for a person when a source fell or grew.', 1
    union all select 'review_asks', 'Was every guest asked for a review', string_agg(k.number, ', ') || ': no ask went out. Open a To do for guest support.', count(*)
      from app.booking k where k.status in ('checked_out', 'completed') and k.source <> 'owner' and k.check_out between (select d from t) - 10 and (select d from t) - 3
       and not exists (select 1 from app.review r where r.booking_id = k.id) and not exists (select 1 from app.booking_moment m where m.booking_id = k.id and m.moment = 'review_request')) g
   where p_role = 'growth' and g.n > 0$n$);
-- here the output of: node node_modules/@almash/kit/bin/agents-sql.mjs   (agents.json with the growth agent and the free admin tools)
select app._agent_five('{
  "customer_service": {"role": "guest_support"},
  "sales":            {"role": "sales"},
  "operations":       {"role": "operations", "desks": ["crew", "admin"]},
  "finance":          {"role": "finance"},
  "growth":           {"role": "growth", "staff_role": "sales"}}');
```
Names: add `"name": "..."` to a team to change one. Outreach (src/outreach) joins Skye as tools in `agents.json`, nothing else. Questions to people, outreach, money owed and messages to phones (kit 0.131.0) come after step g: `PARTS.md`.

## 5. The site
- Internal API: `'POST /calls/steps': callStepsRoute((steps) => rpc('_agent_call_steps', { p: steps }))`, by the way the brand calls `app` functions as the server. tokenrocket: `callStepsRoute(null)`, and no step g.
- The website's AI: read `app.site_knowledge()` with the facts it caches, and pass it as `known` in its `BrandChat`.
- The Agents page, `/api/agent` and the keys work with both shapes: nothing to do. `app.agent_overview` has `desks` in each card; a native Agents screen shows `name`, and `desks` for what belongs to whom, and `knowledge` (KNOWLEDGE.md, 5).

## 6. Tests of the brand that change
- "free" in a message becomes "at no charge" or "included"; "your booking is confirmed" needs the record read first.
- One person has one open item: finish an item before the next one about the same person is taken.
- A seed in a test names every agent and desk. `agents.roles` stays the list of staff roles.
- Pinned lists: the tables `agent_knowledge` and `agent_review`; the functions the server may call, `site_knowledge` and `_agent_call_steps`.
- Add: `_agent_supply` on one customer and one supply lead; `_agent_call_who` on an open order, a lead and an unknown number; each token has a value with the settings of the seed.
- `agents-sql.mjs --check` as before.

- Pinned lists of To do rules: `knowledge_new` (Admin: may the website say what our team said). Pinned columns: `app.agent_item.about_ref`.
- A line learned from the team is on the website only after an Admin pressed Yes: a test that waits 7 days for it now calls `know_on`.
- `pass_to` is refused after the agent wrote to that person, and for what a colleague asked (an Admin's request may be passed on).
- A call while an agent is on that person answers `later`. The steps are kept: the hub sends them again.

## 7. On the server, one live site after the other
1. The kit, `agents/`, `infra/agents/site-agents.sh` first: `agents.sh install`. They work with both shapes of the database.
2. Order: zillions, cleanguys, ajar, boook. buyback, adrunners and tokenrocket get keys when they go live. Before each: `agents.sh status`, and note how many wait.
3. Deploy the release with the migration. Old keys still open their agent, desks are on with it, new agents are off.
4. `agents.sh install` again: it runs `keys` (the lines of the desks go, the new agents get one) and starts the runner again. Old marks in `state/agents/seen` do no harm.
5. `agents.sh academy`, `agents.sh once`, `ONLY=<site> agents.sh switch-on`. A new agent raises no `agents-stopped-<site>` until it was on once; the check lists it as "not switched on yet". So look yourself that the new one works: a wrong key from the first day raises no alarm either.
6. Check: no more people wait than before, nobody over 15 minutes, no `agents-stopped-*`, five cards on the page, and one chat "TEST by our own team" answered. Then the next site.
7. Way back for a desk, as a migration: `update app.agent_role set gone_to = null where role = '<desk>'`, then `agents.sh install` and `switch-on`.
