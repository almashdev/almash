-- kit ai-spend.sql.tmpl: costs add up per Toronto month, one To do at each line, the stop line stops background work.
select test.suite('kit ai spend');
set role service_role;
select app.ai_served_add('{"purpose": "seo_copy", "provider": "workers_ai", "ok": true, "ms": 900, "usd": "0.0012"}');
reset role;
select test.eq('a paid call is recorded with its cost', (select usd from app.ai_served where purpose = 'seo_copy'), 0.0012::numeric(12,6));
set role service_role;
select app.ai_served_add('{"ok": "not a boolean"}');
reset role;
select test.eq('a bad row is dropped, not an error', (select count(*) from app.ai_served), 1::bigint);
delete from app.ai_served;
insert into app.ai_served (purpose, provider, ok, usd, at) values
  ('a', 'workers_ai', true, 2, (date '2026-03-02' + time '10:00') at time zone 'America/Toronto'),
  ('b', 'workers_ai', true, 100, (date '2026-02-27' + time '10:00') at time zone 'America/Toronto');
set role service_role;
select test.eq('only this month counts, under the lines: running', (app.ai_spend((date '2026-03-15' + time '10:00') at time zone 'America/Toronto') ->> 'stopped')::boolean, false);
reset role;
select test.eq('no alert under the line', (select count(*) from app.todo where source = 'ai_spend_alert:2026-03'), 0::bigint);
insert into app.ai_served (purpose, provider, ok, usd, at) values ('c', 'workers_ai', true, 18, (date '2026-03-04' + time '10:00') at time zone 'America/Toronto');
set role service_role;
select app.ai_spend((date '2026-03-15' + time '10:00') at time zone 'America/Toronto');
reset role;
set role service_role;
select app.ai_spend((date '2026-03-16' + time '10:00') at time zone 'America/Toronto');
reset role;
select test.eq('one To do at the alert line, not two', (select count(*) from app.todo where source = 'ai_spend_alert:2026-03'), 1::bigint);
set role service_role;
select test.eq('still running at the alert line', (app.ai_spend((date '2026-03-15' + time '10:00') at time zone 'America/Toronto') ->> 'stopped')::boolean, false);
reset role;
insert into app.ai_served (purpose, provider, ok, usd, at) values ('d', 'workers_ai', true, 20, (date '2026-03-05' + time '10:00') at time zone 'America/Toronto');
set role service_role;
select test.eq('stopped at the stop line', (app.ai_spend((date '2026-03-15' + time '10:00') at time zone 'America/Toronto') ->> 'stopped')::boolean, true);
reset role;
select test.eq('one stop To do', (select count(*) from app.todo where source = 'ai_spend_stop:2026-03'), 1::bigint);
set role service_role;
select test.eq('the next month starts running again', (app.ai_spend((date '2026-04-02' + time '10:00') at time zone 'America/Toronto') ->> 'stopped')::boolean, false);
reset role;
