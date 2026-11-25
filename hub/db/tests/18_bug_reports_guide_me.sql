-- 18: Report a bug and Guide me in the hub (0016).
select test.suite('18 bug reports and guide me');
select test.mk_business('bugco');
select test.mk_staff('br_sam');
select test.mk_staff('br_own', true);
select test.grant(test.id('staff:br_sam'), 'bugco', 'support');
set role hub_app;
select test.eq('a report gets its number', app.bug_report_create(test.id('staff:br_sam'), '{"happened": "The inbox does not load after I approve a post", "severity": "blocks_work", "page_path": "/inbox?x=1"}') ->> 'number' ~ '^BR-', true);
reset role;
select id as br from hub.bug_report limit 1 \gset
set role hub_app;
select app.bug_report_shot_add(test.id('staff:br_sam'), :'br', 0, 'image/png', '\x89504e47'::bytea);
reset role;
select test.eq('the page is kept without its query', (select page_path from hub.bug_report limit 1), '/inbox');
select test.eq('blocks work: a push to the owner', (select count(*)::int from hub.push_outbox where dedupe_key like 'bug:%'), 1);
set role hub_app;
select test.eq('the owner reads the picture', app.bug_report_shot_get(test.id('staff:br_own'), :'br', 0) ->> 'mime', 'image/png');
select test.throws('another staff member cannot add to it', format($$select app.bug_report_shot_add(%L, %L, 1, 'image/png', '\x00'::bytea)$$, test.id('staff:br_own'), :'br'::uuid), 'No such bug report');
select test.throws('staff cannot triage', format($$select app.bug_report_update(%L, jsonb_build_object('id', %L, 'status', 'fixed'))$$, test.id('staff:br_sam'), :'br'::uuid), 'Only an Admin');
select test.eq('the owner triages', app.bug_report_update(test.id('staff:br_own'), jsonb_build_object('id', :'br', 'status', 'fixed', 'fixed_in', 'R4')) ->> 'status', 'fixed');
select test.eq('the reporter sees it fixed', app.bug_reports_read(test.id('staff:br_sam'), '{}') -> 'reports' -> 0 ->> 'status', 'fixed');
select app.guide_me_do('staff', test.id('staff:br_sam'), '{"op": "pref", "on": true}');
select test.eq('Guide me kept on', app.guide_me_state('staff', test.id('staff:br_sam')) ->> 'on', 'true');
select test.eq('the owner sees the Guide me report', jsonb_typeof(app.guide_me_report(test.id('staff:br_own')) -> 'flows'), 'array');
reset role;
