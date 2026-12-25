-- 16: staff onboarding gate: agreement before academy, locked group links, nudges, suspension emails (0014).
select test.suite('16 staff onboarding');

select test.mk_business('onba');
select test.mk_staff('onb_owner', true);
select test.mk_staff('onb_admin');
select test.mk_staff('onb_newbie', false, false);
select test.grant(test.id('staff:onb_admin'), 'onba', 'admin');
select test.grant(test.id('staff:onb_newbie'), 'onba', 'support');
insert into hub.staff_onboarding (staff_id) values (test.id('staff:onb_newbie'));

do $$
declare n uuid := test.id('staff:onb_newbie'); o uuid := test.id('staff:onb_owner'); a uuid := test.id('staff:onb_admin'); v_ver text; st jsonb;
begin
  select value #>> '{}' into v_ver from hub.setting where key = 'onboarding.agreement_version';
  perform test.eq('a person with no onboarding row is not gated', app.onboarding_state(o), null);
  st := app.onboarding_state(n);
  perform test.eq('the first step is the agreement', st ->> 'current', 'agreement');
  perform test.eq('a contractor agreement has the non-compete', jsonb_array_length(st -> 'terms' -> 'clauses'), 3);
  perform app.onboarding_kind_set(o, n, 'employee');
  perform test.eq('an employee agreement has no non-compete', jsonb_array_length(app.onboarding_state(n) -> 'terms' -> 'clauses'), 2);
  perform test.throws('only the owner sets the kind', format('select app.onboarding_kind_set(%L, %L, ''contractor'')', a, n), 'Only the owner');
  perform test.throws('the academy is closed before the agreement', format('select app.academy_progress(%L, true)', n), 'before the academy');
  perform test.throws('the group links are closed before the agreement', format('select app.whatsapp_joined(%L)', n), 'open after');
  perform test.ok('the links are not in the state yet', (app.onboarding_state(n) -> 'links') = 'null'::jsonb);
  perform test.throws('signing needs the account name', format('select app.agreement_sign(%L, ''Someone Else'', %L)', n, v_ver), 'full name');
  perform test.throws('signing needs the current version', format('select app.agreement_sign(%L, ''Onb Newbie'', ''old'')', n), 'updated');
  st := app.agreement_sign(n, '  onb   newbie ', v_ver);
  perform test.eq('signing moves on to the academy', st ->> 'current', 'academy');
  perform test.eq('signing queues a receipt', (select count(*) from hub.email_outbox where staff_id = n and template = 'staff_agreement_signed'), 1::bigint);
  perform test.throws('signing twice is refused', format('select app.agreement_sign(%L, ''Onb Newbie'', %L)', n, v_ver), 'already signed');
  perform test.throws('the kind is fixed once signed', format('select app.onboarding_kind_set(%L, %L, ''contractor'')', o, n), 'already signed');
  perform test.throws('the db refuses an academy done without an agreement', $q$insert into hub.staff_onboarding (staff_id, academy_done_at) values (gen_random_uuid(), now())$q$, 'violates');
  perform app.onboarding_links_save(o, 'https://chat.whatsapp.com/AbCdEfGhIjKl', '');
  perform test.throws('a link must be a WhatsApp invite', format('select app.onboarding_links_save(%L, ''https://example.test/x'', '''')', o), 'chat.whatsapp.com');
  perform test.throws('links stay locked until the academy is done', format('select app.whatsapp_joined(%L)', n), 'open after');
  perform app.academy_progress(n, false);
  st := app.academy_progress(n, true);
  perform test.eq('then the group step', st ->> 'current', 'whatsapp');
  perform test.eq('the team link is shown once open', st -> 'links' ->> 'team', 'https://chat.whatsapp.com/AbCdEfGhIjKl');
  perform test.throws('an admin cannot tag before the person joined', format('select app.whatsapp_tag(%L, %L)', a, n), 'not said');
  perform app.whatsapp_joined(n);
  perform test.throws('someone with no admin right cannot tag', format('select app.whatsapp_tag(%L, %L)', n, n), 'cannot tag');
  perform app.whatsapp_tag(a, n);
  perform test.eq('tagged is done', app.onboarding_state(n) ->> 'current', 'done');
  perform test.ok('the owner roster lists the person', app.onboarding_roster(o) @> jsonb_build_array(jsonb_build_object('staff_id', n, 'tagged', true)));
end $$;

-- nudges
select test.mk_staff('onb_late', false, false);
insert into hub.staff_onboarding (staff_id, created_at) values (test.id('staff:onb_late'), now() - interval '2 days');
select test.eq('one agreement nudge goes out', app.onboarding_nudges(), 1);
select test.eq('and not again inside the wait', app.onboarding_nudges(), 0);
update hub.staff_onboarding set last_nudge_at = now() - interval '1 day' where staff_id = test.id('staff:onb_late');
select test.eq('on day 2 it nudges again', app.onboarding_nudges(), 1);
select test.eq('two agreement emails are queued', (select count(*) from hub.email_outbox where staff_id = test.id('staff:onb_late') and template = 'staff_agreement_reminder'), 2::bigint);
update hub.staff_onboarding set last_nudge_at = now() - interval '1 day' where staff_id = test.id('staff:onb_late');
select test.eq('day 3 is quiet: the third is for day 4', app.onboarding_nudges(), 0);
select app.agreement_sign(test.id('staff:onb_late'), 'Onb Late', (select value #>> '{}' from hub.setting where key = 'onboarding.agreement_version'));
select test.eq('signing starts the count again', (select nudge_count from hub.staff_onboarding where staff_id = test.id('staff:onb_late')), 0);
select test.eq('no academy email on the day they sign', app.onboarding_nudges(), 0);
update hub.staff_onboarding set agreement_signed_at = now() - interval '1 day' where staff_id = test.id('staff:onb_late');
select test.eq('a signed person gets the academy nudge', app.onboarding_nudges(), 1);
select test.eq('the academy email is queued', (select count(*) from hub.email_outbox where staff_id = test.id('staff:onb_late') and template = 'staff_academy_reminder'), 1::bigint);
update hub.staff set status = 'suspended' where id = test.id('staff:onb_late');
update hub.staff_onboarding set last_nudge_at = now() - interval '2 days' where staff_id = test.id('staff:onb_late');
select test.eq('a suspended person is never nudged', app.onboarding_nudges(), 0);
update hub.staff_onboarding set nudge_count = 3, agreement_signed_at = now() - interval '30 days', last_nudge_at = now() - interval '2 days' where staff_id = test.id('staff:onb_late');
update hub.staff set status = 'active' where id = test.id('staff:onb_late');
select test.eq('the nudge count is capped', app.onboarding_nudges(), 0);

-- suspension emails
select app.staff_set_status(test.id('staff:onb_owner'), test.id('staff:onb_admin'), 'suspended');
select test.eq('suspending sends the person an email', (select count(*) from hub.email_outbox where staff_id = test.id('staff:onb_admin') and template = 'staff_access_suspended'), 1::bigint);
select test.ok('the suspension email gives no reason', (select text from hub.email_outbox where template = 'staff_access_suspended' and staff_id = test.id('staff:onb_admin')) !~* 'reason');
select app.staff_set_status(test.id('staff:onb_owner'), test.id('staff:onb_admin'), 'active');
select test.eq('reactivating sends one too', (select count(*) from hub.email_outbox where staff_id = test.id('staff:onb_admin') and template = 'staff_access_active'), 1::bigint);
select test.eq('Hire creates the onboarding row', (select pg_get_functiondef('app.hire_make_staff(uuid,uuid,text)'::regprocedure) like '%staff_onboarding%'), true);
