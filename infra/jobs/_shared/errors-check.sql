-- Read only, for a public log: which errors, waiting customers and quiet jobs of the last 7 days need a look. No name, address,
-- number, quoted value or full path is printed: a message keeps only its fixed words, a path only its first two parts.
create function pg_temp.words(p text) returns text language sql as $$
  select left(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(p, ''),
    '(DETAIL|CONTEXT|HINT|Key)[ :(].*$', '', 's'), '"[^"]*"|''[^'']*''|\([^)]*\)|`[^`]*`', '<value>', 'g'), '\S*@\S*|https?://\S+', '<value>', 'g'), '/\S+', '<path>', 'g'), '\S*\d\S*', '<n>', 'g')), 110) $$;
create function pg_temp.place(p text) returns text language sql as $$
  select '/' || array_to_string((array(select case when x ~ '[0-9@%]' or length(x) > 24 then '*' else x end from unnest(string_to_array(ltrim(split_part(p, '?', 1), '/'), '/')) x))[1:2], '/') $$;
set default_transaction_read_only = on;
\echo == errors of 7 days: kind, times, newest, version of the words, where
select kind, count(*), to_char(max(at), 'Mon DD HH24:MI') as newest, pg_temp.words(max(message)) as words, string_agg(distinct pg_temp.place(path), ' ') as pages
  from app.site_error where at > now() - interval '7 days' group by kind, signature order by count(*) desc limit 40;
\echo == errors of 24 hours by the minute: a burst is one visitor or one release, a steady line is a fault
select to_char(at, 'Mon DD HH24:MI') as minute, kind, count(*), count(distinct digest) as digests, max(digest) as digest, pg_temp.place(path) as page, left(pg_temp.words(message), 50) as words
  from app.site_error where at > now() - interval '24 hours' group by date_trunc('minute', at), 1, kind, 6, 7 order by date_trunc('minute', max(at)) desc limit 40;
\echo == self-heal: open or handed on, 7 days
select source, pg_temp.words(title) as title, state, status, sum(seen_count) as seen, to_char(max(last_seen), 'Mon DD HH24:MI') as newest from app.heal_incident where last_seen > now() - interval '7 days' group by 1, 2, 3, 4 order by 5 desc limit 40;
\echo == bug reports
select status, severity, count(*), to_char(max(created_at), 'Mon DD') as newest, string_agg(distinct pg_temp.place(page_path), ' ') as pages from app.bug_report group by 1, 2 order by 1, 2;
\echo == jobs: last good run, last failed run, fails in a row, words
select to_regclass('app.job_run') is not null as has_job_run \gset
\if :has_job_run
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
