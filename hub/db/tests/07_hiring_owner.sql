-- 07: hiring across the businesses, and the owner-only pages (Staff, Businesses, Audit).
select test.suite('07 hiring and owner pages');

select test.mk_business('hira');
select test.mk_business('hirb');
select test.mk_staff('hire_owner_hal', true);
select test.mk_staff('hire_admin_ida');
select test.mk_staff('hire_support_sue');
select test.grant(test.id('staff:hire_admin_ida'), 'hira', 'admin');
select test.grant(test.id('staff:hire_support_sue'), 'hira', 'support');

set role hub_app;
select test.ok('an admin of a business adds a candidate there',
  app.hire_add(test.id('staff:hire_admin_ida'), 'hira', 'support', 'Cam Didate', 'cam@example.test', '+14165550111', 'referral') is not null);
select test.throws('an admin cannot add a candidate to another business',
  format('select app.hire_add(%L, ''hirb'', ''support'', ''X'', ''x@example.test'', null, null)', test.id('staff:hire_admin_ida')), 'cannot hire');
select test.throws('support staff cannot hire', format('select app.hire_add(%L, ''hira'', ''support'', ''X'', ''x@example.test'', null, null)', test.id('staff:hire_support_sue')), 'cannot hire');
select test.eq('support staff see no candidates', jsonb_array_length(app.hire_list(test.id('staff:hire_support_sue'))), 0);
select test.eq('the owner sees the candidate', jsonb_array_length(app.hire_list(test.id('staff:hire_owner_hal'))), 1);
reset role;
do $$
declare v uuid := (select id from hub.hire_candidate where email = 'cam@example.test'); r jsonb;
begin
  perform app.hire_move(test.id('staff:hire_admin_ida'), v, 'interview', 'Strong phone screen', 82, 'Video call', now() + interval '1 day');
  perform test.eq('moving a stage keeps score and note', (select stage || ':' || score from hub.hire_candidate where id = v) || ':' || (select count(*) from hub.hire_note where candidate_id = v), 'interview:82:1');
  perform test.throws('hired is only reached through Hire', format('select app.hire_move(%L, %L, ''hired'')', test.id('staff:hire_admin_ida'), v), 'Use Hire');
  perform test.throws('only the owner hires', format('select app.hire_make_staff(%L, %L, ''scrypt$x'')', test.id('staff:hire_admin_ida'), v), 'Only the owner');
  r := app.hire_make_staff(test.id('staff:hire_owner_hal'), v, 'scrypt$x');
  perform test.eq('hiring makes an invited staff account with the role', (select status from hub.staff where id = (r ->> 'staff_id')::uuid) || ':' || (r -> 'push' ->> 'role'), 'invited:support');
  perform test.eq('the candidate is hired and linked', (select stage || ':' || (staff_id = (r ->> 'staff_id')::uuid) from hub.hire_candidate where id = v), 'hired:true');
  perform test.eq('the list says not enrolled yet (onboarding)', (select x ->> 'enrolled' from jsonb_array_elements(app.hire_list(test.id('staff:hire_owner_hal'))) x), 'false');
end $$;

-- owner pages
set role hub_app;
select test.throws('the Staff page is owner only', format('select app.portal_staff(%L)', test.id('staff:hire_admin_ida')), 'Only the owner');
select test.throws('the Businesses page is owner only', format('select app.portal_businesses(%L)', test.id('staff:hire_admin_ida')), 'Only the owner');
select test.throws('the Audit page is owner only', format('select app.portal_audit(%L)', test.id('staff:hire_admin_ida')), 'Only the owner');
select test.ok('the owner''s Staff page lists memberships', (select x -> 'memberships' -> 0 ->> 'role' from jsonb_array_elements(app.portal_staff(test.id('staff:hire_owner_hal'))) x where x ->> 'email' = 'hire_admin_ida@example.test') = 'admin');
select test.ok('the owner''s Businesses page lists keys and sync', (select x -> 'keys' -> 0 ->> 'key_id' from jsonb_array_elements(app.portal_businesses(test.id('staff:hire_owner_hal'))) x where x ->> 'slug' = 'hira') = 'hub-to-hira-t');
select test.throws('a business''s sign-in return address must be on its own site',
  format('select app.business_save(%L, ''hirc'', ''C'', ''http://hirc-web:3000'', ''https://hirc.example.test'', ''https://evil.example.test/cb'', ''setup'')', test.id('staff:hire_owner_hal')), 'own site');
select test.lives('the owner adds a business', format('select app.business_save(%L, ''hirc'', ''C'', ''http://hirc-web:3000'', ''https://hirc.example.test'', ''https://hirc.example.test/staff/sso/callback'', ''setup'')', test.id('staff:hire_owner_hal')));
reset role;

-- key rotation with overlap
select app.service_key_add(test.id('staff:hire_owner_hal'), 'hira', 'hub_to_biz', 'hub-to-hira-2026b', '\x09', interval '1 hour');
select test.ok('during rotation both keys verify', app.service_key_lookup('hub-to-hira-t') is not null and app.service_key_lookup('hub-to-hira-2026b') is not null);
select test.eq('the new key signs', app.service_key_for('hira') ->> 'key_id', 'hub-to-hira-2026b');
update hub.service_key set retired_at = now() - interval '1 second' where key_id = 'hub-to-hira-t';
select test.eq('after the overlap the old key is refused', app.service_key_lookup('hub-to-hira-t'), null);

-- jobs
select app.job_run_record('backup-dump', 'hira', now() - interval '2 minutes', now(), false, 'pg_dump exited 1');
select test.ok('a failed job raises an urgent alert in that business', exists (select 1 from hub.alert where business = 'hira' and ext_id = 'hub:job:backup-dump' and severity = 'urgent' and cleared_at is null));
select app.job_run_record('backup-dump', 'hira', now() - interval '1 minute', now(), true, null);
select test.ok('the next good run clears it', exists (select 1 from hub.alert where business = 'hira' and ext_id = 'hub:job:backup-dump' and cleared_at is not null));
select app.jobs_watch();
select test.ok('a live business with no dump in 26 hours gets an alert', exists (select 1 from hub.alert where business = 'hirb' and ext_id = 'hub:job:backup-dump-missing' and cleared_at is null));
select test.ok('a business with a recent dump does not', not exists (select 1 from hub.alert where business = 'hira' and ext_id = 'hub:job:backup-dump-missing' and cleared_at is null));
select test.ok('tick_clean runs', app.tick_clean() ? 'codes');
