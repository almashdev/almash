# Five agents in a business (REQ-162)

Olivia (customer service), Felix (sales), Gordon (operations), Victoria (finance), Skye (growth). A role whose agent goes becomes a **desk** of one of them: same account, tools, brief, limits and history; no key and no switch of its own. Names are for the staff only.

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

## What you write, in this order
1. `docs/agents/`: the new agents in `agents.json` with a brief each; `"preview": false` on the admin desk's plain tools (close, snooze or assign a To do, give a lead, notes, answer a crew, a shop or a guest, update a bug report). The table refuses it for approvals, decisions, reviews, publishing and money: those stay a preview. Change `admin.md` to say so, and name `pass_to` in each brief where work goes to another team.
2. One migration: `patch-fn.sql.tmpl`, `five-agents.sql.tmpl` (it has nothing to fill in), your `app._agent_work` change, the seed, then `app._agent_five(...)`. The other templates of this release follow it: agents-words, agents-waiting, agents-supply, agents-knowledge, agents-calls.
3. Splitting: `split_kinds` are values of `kind` in `app._agent_work(old role)`. Give the rows that move their own kind there (`client_chat` for somebody with a paid or confirmed order, `chat` stays for a visitor). A new agent's tools for these conversations need the names the old one has (`app._agent_hold_call` uses them). A check on earlier items in that function asks `i.role = any (app._agent_pair(p_role))`, not `i.role = p_role`.
4. `db/tests`: `agents.roles` stays the list of staff roles. `agents-sql.mjs --check` as before. A test seed must name every agent and desk.
5. Nothing on the site: the page, `/api/agent` and the keys work with both shapes. `app.agent_overview` has `desks` in each card; a native Agents screen shows `name`, and `desks` for what belongs to whom.

## Boook, whole (after patch-fn.sql.tmpl and five-agents.sql.tmpl)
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
Names: add `"name": "..."` to a team to change one. Later outreach tools (src/outreach) join Skye as tools in `agents.json`, nothing else.

## On the server, one live site after the other
1. The kit, `agents/`, `infra/agents/site-agents.sh` first: `agents.sh install`. They work with both shapes of the database.
2. Order: zillions, cleanguys, ajar, boook. buyback, adrunners and tokenrocket get keys when they go live. Before each: `agents.sh status`, and note how many wait.
3. Deploy the release with the migration. Old keys still open their agent, desks are on with it, new agents are off.
4. `agents.sh install` again: it runs `keys` (the lines of the desks go, the new agents get one) and starts the runner again. Old marks in `state/agents/seen` do no harm.
5. Within the hour (a new key that does no work raises `agents-stopped-<site>`): `agents.sh academy`, `agents.sh once`, `ONLY=<site> agents.sh switch-on`.
6. Check: no more people wait than before, nobody over 15 minutes, no `agents-stopped-*`, five cards on the page, and one chat "TEST by our own team" answered. Then the next site.
7. Way back for a desk, as a migration: `update app.agent_role set gone_to = null where role = '<desk>'`, then `agents.sh install` and `switch-on`.
