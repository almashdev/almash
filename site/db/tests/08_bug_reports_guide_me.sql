-- kit bug-report (bug-report.sql.tmpl): staff report, an Admin triages, the hub lists the new ones.
select test.suite('08 bug reports and guide me');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000000b1', 'br-admin@example.test', 'Ada Admin', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000000b2', 'br-sam@example.test', 'Sam Staff', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000000b3', 'br-gone@example.test', 'Gone Staff', 'sales', false, false);
select test.throws('a signed-out or suspended person cannot report', $$select app.bug_report_create('00000000-0000-4000-8000-0000000000b3', '{"happened": "The save button does nothing at all when pressed", "severity": "annoying", "page_path": "/staff"}')$$, 'for staff');
select test.throws('too short', $$select app.bug_report_create('00000000-0000-4000-8000-0000000000b2', '{"happened": "broken", "severity": "annoying", "page_path": "/staff"}')$$, '30 characters');
select test.throws('a picture outside its folder is refused', $$select app.bug_report_create('00000000-0000-4000-8000-0000000000b2', '{"id": "00000000-0000-4000-8000-0000000000c1", "happened": "The save button does nothing at all when pressed", "severity": "annoying", "page_path": "/staff", "screenshots": [{"path": "other/x.png", "mime": "image/png", "bytes": 10}]}')$$, 'folder');
select test.eq('a report gets its number', app.bug_report_create('00000000-0000-4000-8000-0000000000b2', '{"happened": "The save button does nothing at all when pressed", "severity": "blocks_work", "page_path": "/staff/orders?x=1", "portal": "staff"}') ->> 'number' ~ '^BR-\d+$', true);
reset role;
select test.eq('the hub inbox lists the new report', jsonb_array_length(app.internal_approvals()), 1);
select test.eq('the hub inbox item is a bug report', app.internal_approvals() -> 0 ->> 'kind', 'bug_report');
reset role;
select test.eq('blocks work: an urgent Admin To do', (select count(*)::int from app.todo where source like 'bug:%' and done_at is null), 1);
select app.internal_approval_decide('00000000-0000-4000-8000-0000000000b1', 'bug_report:' || (select id from app.bug_report limit 1), true, null);
select test.eq('approved in the hub: triaged', app.bug_reports_read('00000000-0000-4000-8000-0000000000b1', '{}') -> 'reports' -> 0 ->> 'status', 'triaged');
select app.guide_me_do('staff', '00000000-0000-4000-8000-0000000000b2', '{"op": "pref", "on": true}');
select test.eq('Guide me kept on', app.guide_me_state('staff', '00000000-0000-4000-8000-0000000000b2') ->> 'on', 'true');
reset role;
