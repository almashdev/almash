-- 22: the parity desks (0020, REQ-068): unanswered, desk-wide search, what's new, reports. Each reads only what the
-- person's businesses and role allow.
select test.suite('22 parity desks');

select test.mk_business('pdx');
select test.mk_business('pdy');
update hub.business set status = 'paused' where slug not in ('pdx', 'pdy');
select test.mk_staff('pd_owner', true);
select test.mk_staff('pd_sup');
select test.mk_staff('pd_none');
select test.grant(test.id('staff:pd_sup'), 'pdx', 'support');
insert into hub.comms_line (id, e164, label) values ('pd-test', '+15550200000', 'Shared line') on conflict do nothing;

insert into hub.phone_thread (id, line_id, e164, last_at) values
  ('00000000-0000-4000-8000-0000000000a1', 'pd-test', '+15550200101', now() - interval '30 minutes'),
  ('00000000-0000-4000-8000-0000000000a2', 'pd-test', '+15550200102', now() - interval '30 minutes'),
  ('00000000-0000-4000-8000-0000000000a3', 'pd-test', '+15550200103', now() - interval '2 minutes');
insert into hub.comms_event (thread_id, ext_id, channel, direction, at, status) values
  ('00000000-0000-4000-8000-0000000000a1', 'pd-e1', 'text', 'in', now() - interval '30 minutes', 'received'),
  ('00000000-0000-4000-8000-0000000000a2', 'pd-e2', 'text', 'in', now() - interval '30 minutes', 'received'),
  ('00000000-0000-4000-8000-0000000000a2', 'pd-e3', 'text', 'out', now() - interval '20 minutes', 'sent'),
  ('00000000-0000-4000-8000-0000000000a3', 'pd-e4', 'call', 'in', now() - interval '2 minutes', 'missed');
insert into hub.todo (business, ext_id, kind, title, priority, status, url, opened_at, role) values
  ('pdx', 'pd-t1', 'lead', 'Old unclaimed lead for Rosa', 1, 'open', 'https://pdx.example.test/a', now() - interval '3 days', null),
  ('pdx', 'pd-t2', 'lead', 'Fresh lead', 1, 'open', 'https://pdx.example.test/b', now() - interval '1 hour', null),
  ('pdy', 'pd-t3', 'lead', 'Rosa in the other business', 1, 'open', 'https://pdy.example.test/c', now() - interval '3 days', null);
insert into hub.alert (business, ext_id, severity, title, url, raised_at) values
  ('pdx', 'pd-a1', 'warn', 'Backup late', 'https://pdx.example.test/x', now() - interval '2 hours');
insert into hub.count_day (business, day, metric, value) values ('pdx', current_date - 1, 'open_leads', 4), ('pdy', current_date - 1, 'open_leads', 9);
insert into hub.count_now (business, metric, value) values ('pdx', 'open_leads', 5), ('pdy', 'open_leads', 8);
insert into hub.tech_update (business, title, summary) values ('pdx', 'New booking page', 'Faster booking'), ('pdy', 'Other business update', 'Only pdy'), (null, 'Hub change', 'For everyone');

select test.eq('unanswered: only the text nobody answered, older than the limit',
  (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.portal_unanswered(test.id('staff:pd_sup')) -> 'line') x where x ->> 'number' like '+155502%'), '+15550200101');
select test.eq('unanswered: only the unclaimed To do past its limit, in the person''s own business',
  (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.portal_unanswered(test.id('staff:pd_sup')) -> 'todos') x), 'pd-t1');
select test.eq('unanswered: an alert nobody saw', (select count(*) from jsonb_array_elements(app.portal_unanswered(test.id('staff:pd_sup')) -> 'alerts') x), 1::bigint);
insert into hub.alert_seen (staff_id, business, ext_id) values (test.id('staff:pd_sup'), 'pdx', 'pd-a1');
select test.eq('unanswered: a seen alert drops out', (select count(*) from jsonb_array_elements(app.portal_unanswered(test.id('staff:pd_sup')) -> 'alerts') x), 0::bigint);
select test.eq('unanswered: a person with no business sees nothing',
  (select jsonb_array_length(app.portal_unanswered(test.id('staff:pd_none')) -> 'line') + jsonb_array_length(app.portal_unanswered(test.id('staff:pd_none')) -> 'todos')), 0);
update hub.setting set value = '{"line": 1, "approval": 240, "alert": 60, "todo": 99999}' where key = 'unanswered.minutes';
select test.eq('unanswered: the limit is a setting', (select count(*) from jsonb_array_elements(app.portal_unanswered(test.id('staff:pd_sup')) -> 'line') x where x ->> 'number' like '+155502%'), 2::bigint);
update hub.setting set value = '{"line": 10, "approval": 240, "alert": 60, "todo": 1440}' where key = 'unanswered.minutes';

select test.eq('search: a To do in my business is found, the other business is not',
  (select string_agg(x ->> 'id', ',') from jsonb_array_elements(app.portal_search(test.id('staff:pd_sup'), 'Rosa') -> 'todos') x), 'pd-t1');
select test.eq('search: the owner finds both', (select count(*) from jsonb_array_elements(app.portal_search(test.id('staff:pd_owner'), 'rosa') -> 'todos') x), 2::bigint);
select test.eq('search: a one letter search finds nothing', jsonb_array_length(app.portal_search(test.id('staff:pd_owner'), 'r') -> 'todos'), 0);
select test.eq('search: percent and underscore are not wildcards', jsonb_array_length(app.portal_search(test.id('staff:pd_owner'), '%%') -> 'todos'), 0);
select test.eq('search: a thread is found by number', (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.portal_search(test.id('staff:pd_sup'), '555 0200 101') -> 'threads') x), '+15550200101');
select test.eq('search: a person with no business finds nothing', jsonb_array_length(app.portal_search(test.id('staff:pd_none'), 'rosa') -> 'todos'), 0);

select test.eq('whats new: my business and the hub, not the other business',
  (select string_agg(x ->> 'title', ',' order by x ->> 'title') from jsonb_array_elements(app.portal_whats_new(test.id('staff:pd_sup'))) x where x ->> 'title' in ('Hub change', 'New booking page', 'Other business update')), 'Hub change,New booking page');
select test.eq('whats new: a person with no business sees none', jsonb_array_length(app.portal_whats_new(test.id('staff:pd_none'))), 0);

select test.eq('reports: the day series covers my business only',
  (select string_agg(x ->> 'business', ',') from jsonb_array_elements(app.portal_reports(test.id('staff:pd_sup'), current_date - 7, current_date) -> 'days') x), 'pdx');
select test.eq('reports: the counts now for the owner cover both',
  (select count(*) from jsonb_array_elements(app.portal_reports(test.id('staff:pd_owner'), current_date - 7, current_date) -> 'now') x where x ->> 'business' in ('pdx', 'pdy')), 2::bigint);
select test.eq('reports: a range is capped at 400 days', jsonb_array_length(app.portal_reports(test.id('staff:pd_owner'), current_date - 1000, current_date) -> 'days'), 0);
