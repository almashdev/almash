-- Read only, for a public log: which errors, waiting customers and quiet jobs of the last 7 days need a look. No name, address,
-- number, quoted value or full path is printed: a message keeps only its fixed words, a path only its first two parts.
create function pg_temp.words(p text) returns text language sql as $$
  select left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
    '(DETAIL|CONTEXT|HINT|Key)[ :(].*$', '', 's'), '"[^"]*"|''[^'']*''|\([^)]*\)|`[^`]*`', '<value>', 'g'), '\S*@\S*|https?://\S+', '<value>', 'g'), '/\S+', '<path>', 'g'), '\S*\d\S*', '<n>', 'g')), 110) $$;
create function pg_temp.place(p text) returns text language sql as $$
  select '/' || array_to_string((array(select case when x ~ '[0-9@%]' or length(x) > 24 then '*' else x end from unnest(string_to_array(ltrim(split_part(p, '?', 1), '/'), '/')) x))[1:2], '/') $$;
-- first the helpers, then read only
\echo == WHO WAITS (60 days). One line each: record, state, age in hours, who wrote last, what was sent. No name, words, address or number of a person.
create function pg_temp.mine(j jsonb) returns text language sql as $$
  select case when j::text ~* '(test by our|our own team|team test|almash team)' then 'own test' when j ->> 'email' ~* '@(almash\.|carmacars\.)' or j ->> 'email' ~* 'example' then 'our address' else 'real' end $$;
create function pg_temp.reach(j jsonb) returns text language sql as $$
  select concat_ws('+', case when j ->> 'email' <> '' then 'email' end, case when coalesce(j ->> 'phone', j ->> 'renter_phone') <> '' then 'phone' end) $$;
create function pg_temp.ago(t text) returns text language sql as $$ select round(extract(epoch from now() - t::timestamptz) / 3600, 1)::text $$;
set default_transaction_read_only = on;
-- the tables differ by business: a part that a business does not have says so, and the rest goes on
\set ON_ERROR_STOP 0
\echo -- leads: kind, state, age, taken by, last contact, reach, source, whose
select coalesce(j ->> 'form', j ->> 'kind') as form, j ->> 'status' as state, pg_temp.ago(j ->> 'created_at') as age_h, case when j ->> 'owner_id' is null then '-' when exists (select 1 from app.agent_role r where r.staff_id::text = j ->> 'owner_id') then 'agent' else 'person' end as taken,
  case when j ->> 'last_contact_at' is null then 'NEVER' else round(extract(epoch from (j ->> 'last_contact_at')::timestamptz - (j ->> 'created_at')::timestamptz) / 60)::text || ' min' end as answered_after, pg_temp.reach(j) as reach,
  left(regexp_replace(j ->> 'source', '[^a-z_ -]', '', 'g'), 24) as source, length(coalesce(j ->> 'message', '')) as words_len, pg_temp.mine(j) as whose
  from (select to_jsonb(l) j from app.lead l where l.created_at > now() - interval '60 days') x order by j ->> 'created_at' desc limit 60;
select to_regclass('app.chat_conversation') is not null as conv, to_regclass('app.chat_thread') is not null as thr, to_regclass('app.booking') is not null as bk, to_regclass('app.rent_request') is not null as rr,
  to_regclass('app.item_ask') is not null as ia, to_regclass('app.quote_request') is not null as qr, to_regclass('zil.orders') is not null as zo, to_regclass('zil.quotes') is not null as zq \gset
\echo -- chats of 14 days: state, age, who wrote (minutes since the first message), reach, whose
\if :conv
select c.status as state, pg_temp.ago(c.created_at::text) as age_h, x.who, pg_temp.reach(to_jsonb(c)) as reach, case when x.words ~* '(test by our|our own team|team test)' then 'own test' else pg_temp.mine(to_jsonb(c)) end as whose
  from app.chat_conversation c cross join lateral (select string_agg(m.sender || case when m.sender = 'staff' and exists (select 1 from app.agent_role r where r.staff_id = m.staff_id) then '(agent)' when m.meta ->> 'model' like 'site-ai%' then '(site ai)' else '' end || ' ' || round(extract(epoch from m.at - c.created_at) / 60), ', ' order by m.id) as who, string_agg(m.body, ' ') as words
    from app.chat_message m where m.conversation_id = c.id) x where c.created_at > now() - interval '14 days' and x.who like '%visitor%' order by c.created_at desc limit 60;
\endif
\if :thr
select c.status as state, pg_temp.ago(c.created_at::text) as age_h, x.who, pg_temp.reach(to_jsonb(c)) as reach, case when x.words ~* '(test by our|our own team|team test)' then 'own test' else pg_temp.mine(to_jsonb(c)) end as whose
  from app.chat_thread c cross join lateral (select string_agg(m.author || case when exists (select 1 from app.agent_role r where r.staff_id = m.staff_id) then '(agent)' else '' end || ' ' || round(extract(epoch from m.created_at - c.created_at) / 60), ', ' order by m.id) as who, string_agg(m.body, ' ') as words
    from app.chat_message m where m.thread_id = c.id) x where c.created_at > now() - interval '14 days' and x.who like '%guest%' order by c.created_at desc limit 60;
\endif
\echo -- requests of 60 days: state, how many, newest, oldest, with an answer
\if :bk
select 'booking' as what, status, count(*), pg_temp.ago(max(placed_at)::text) as newest_h, pg_temp.ago(min(placed_at)::text) as oldest_h, count(answered_at) as answered from app.booking where placed_at > now() - interval '60 days' and not is_placeholder group by status;
\endif
\if :rr
select 'rent_request' as what, status, count(*), pg_temp.ago(max(created_at)::text) as newest_h, pg_temp.ago(min(created_at)::text) as oldest_h, count(answered_at) as answered from app.rent_request where created_at > now() - interval '60 days' group by status;
\endif
\if :ia
select 'item_ask' as what, a.status, count(*), pg_temp.ago(max(a.created_at)::text) as newest_h, pg_temp.ago(min(a.created_at)::text) as oldest_h, count(a.answered_at) as answered, pg_temp.mine(to_jsonb(r)) as whose from app.item_ask a left join app.account r on r.id = a.renter_id where a.created_at > now() - interval '60 days' group by a.status, 7;
\endif
\if :qr
select 'quote_request' as what, q.status, count(*), pg_temp.ago(max(q.created_at)::text) as newest_h, pg_temp.ago(min(q.created_at)::text) as oldest_h, pg_temp.mine(to_jsonb(q)) as whose from app.quote_request q where q.created_at > now() - interval '60 days' group by q.status, 6;
\endif
\if :zo
select 'order' as what, status, count(*), pg_temp.ago(max(created_at)::text) as newest_h, pg_temp.ago(min(created_at)::text) as oldest_h from zil.orders where created_at > now() - interval '60 days' group by status;
select 'quote' as what, status, count(*), pg_temp.ago(max(created_at)::text) as newest_h, pg_temp.ago(min(created_at)::text) as oldest_h from zil.quotes where created_at > now() - interval '60 days' group by status;
\endif
\echo -- agents: limits, what they took today, what waits in their queue
select r.role, r.enabled, r.max_per_hour, r.max_per_day, count(i.id) filter (where i.created_at > now() - interval '24 hours') as items_24h, count(i.id) filter (where i.status in ('queued', 'running')) as waits, (select count(*) from app._agent_work(r.role) w where w.source = 'inbox') as inbox_seen
  from app.agent_role r left join app.agent_item i on i.role = r.role group by r.role, r.enabled, r.max_per_hour, r.max_per_day order by 1;
\echo -- open To dos: what raised them (a code, with the month it is about; never the title)
select kind, role, about, count(*), pg_temp.ago(min(created_at)::text) as oldest_h from (select to_jsonb(t) ->> 'kind' as kind, to_jsonb(t) ->> 'role' as role,
    substring(to_jsonb(t) ->> 'source' from '^[a-z_]{2,40}(?=:|$)') || coalesce(' ' || substring(to_jsonb(t) ->> 'source' from ':(20[0-9]{2}-[0-9]{2})-[0-9]{2}$'), '') as about, t.created_at
  from app.todo t where to_jsonb(t) ->> 'done_at' is null) x group by 1, 2, 3 order by 4 desc, 5 desc limit 40;
\echo == errors of 7 days: kind, times, newest, version of the words, where
select kind, count(*), to_char(max(at), 'Mon DD HH24:MI') as newest, pg_temp.words(max(message)) as words, string_agg(distinct pg_temp.place(path), ' ') as pages
  from app.site_error where at > now() - interval '7 days' group by kind, signature order by count(*) desc limit 40;
\echo == errors of 24 hours by the minute: a burst is one visitor or one release, a steady line is a fault
select to_char(at, 'Mon DD HH24:MI') as minute, kind, count(*), count(distinct digest) as digests, max(digest) as digest, pg_temp.place(path) as page, left(pg_temp.words(message), 50) as words
  from app.site_error where at > now() - interval '24 hours' group by date_trunc('minute', at), 1, kind, 6, 7 order by date_trunc('minute', max(at)) desc limit 40;
\echo == self-heal: open or handed on, 7 days
select source, pg_temp.words(title) as title, state, status, sum(seen_count) as seen, to_char(max(last_seen), 'Mon DD HH24:MI') as newest from app.heal_incident where last_seen > now() - interval '7 days' group by 1, 2, 3, 4 order by 5 desc limit 40;
\echo == minutes of 3 days in which Google or Bing got no answer or waited 5 seconds (a minute with no answer, then a restart: the repair program)
select to_regclass('app.crawler_minute') is not null as has_crawl \gset
\if :has_crawl
select to_char(c.minute, 'Mon DD HH24:MI') as minute, c.engine, c.hits, c.down, c.slow, (c.ms_sum / greatest(c.hits, 1))::int as average_ms,
  (select string_agg(distinct pg_temp.place(q ->> 0) || ' ' || (q ->> 1), ', ') from jsonb_array_elements(c.paths) q) as pages
  from app.crawler_minute c where c.minute > now() - interval '3 days' and (c.down > 0 or c.slow > 0) order by c.minute desc limit 40;
\endif
\echo == what the repair program did on the server, 3 days
select action, status, to_char(created_at, 'Mon DD HH24:MI:SS') as asked, to_char(finished_at, 'HH24:MI:SS') as finished, pg_temp.words(result) as words from app.heal_request where created_at > now() - interval '3 days' order by created_at desc limit 30;
\echo == bug reports
select status, severity, count(*), to_char(max(created_at), 'Mon DD') as newest, string_agg(distinct pg_temp.place(page_path), ' ') as pages from app.bug_report group by 1, 2 order by 1, 2;
\echo == jobs: last good run, last failed run, fails in a row, words
select exists (select 1 from pg_attribute where attrelid = to_regclass('app.job_run') and attname = 'last_fail_at' and not attisdropped) as has_job_run,
  exists (select 1 from pg_attribute where attrelid = to_regclass('app.job_run') and attname = 'ok' and not attisdropped) as has_job_log \gset
\if :has_job_log
select distinct on (name) name, ok, to_char(at, 'Mon DD HH24:MI') as last_run,
  (select count(*) from app.job_run f where f.name = r.name and not f.ok and f.at > now() - interval '24 hours') as fails_24h, pg_temp.words(error) as words
  from app.job_run r order by name, at desc;
\elif :has_job_run
select name, to_char(last_ok_at, 'Mon DD HH24:MI') as ok, to_char(last_fail_at, 'Mon DD HH24:MI') as failed, fails, pg_temp.words(last_error) as words from app.job_run order by last_fail_at desc nulls last, name;
\else
select job, ok, to_char(at, 'Mon DD HH24:MI') as last_run, fails_24h, pg_temp.words(error) as words from app.heal_tick_run order by ok, fails_24h desc, job;
\endif
\echo == mail of 7 days by state
select status, category, to_jsonb(o) ->> 'code' as code, count(*), min(created_at)::date as oldest, pg_temp.words(max(last_error)) as words from app.notification_outbox o where created_at > now() - interval '7 days' or status not in ('sent', 'skipped') group by 1, 2, 3 order by 1, 4 desc;
\echo == customers who wrote last in a chat and got no answer
select c.status, count(*), to_char(min(c.last_visitor_at), 'Mon DD HH24:MI') as oldest from app.chat_conversation c
  where (select m.sender from app.chat_message m where m.conversation_id = c.id and m.sender <> 'system' order by m.id desc limit 1) = 'visitor' group by 1;
\echo == staff agents, 7 days
select role, status, count(*) from app.agent_item where created_at > now() - interval '7 days' group by 1, 2 order by 1, 2;
select count(*) filter (where state = 'refused') as refused, count(*) as calls from app.agent_call where at > now() - interval '7 days';
\echo == hub emails about people who wait, 30 days: accepted by Amazon SES, then delivered or came back (needs the SES topic with the event DELIVERY)
select to_regclass('hub.email_outbox') is not null as has_hub_mail \gset
\if :has_hub_mail
select template, status, count(*), to_char(max(sent_at), 'Mon DD HH24:MI') as last_sent, count(delivered_at) as delivered, to_char(max(delivered_at), 'Mon DD HH24:MI') as last_delivered, count(returned_at) as came_back
  from hub.email_outbox where template in ('waiting_new', 'waiting_day') and created_at > now() - interval '30 days' group by 1, 2 order by 1, 2;
\endif
