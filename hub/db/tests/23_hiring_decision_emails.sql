-- 23: the applicant and the new hire hear back (0021, REQ-035).
select test.suite('23 hiring decision emails');
select test.mk_business('hde');
select test.mk_staff('hde_owner', true);
select test.mk_staff('hde_admin');
select test.grant(test.id('staff:hde_admin'), 'hde', 'admin');
do $$
declare a uuid; b uuid; c uuid; r jsonb; adm uuid := test.id('staff:hde_admin'); own uuid := test.id('staff:hde_owner');
begin
  a := app.hire_add(adm, 'hde', 'support', 'Dee Cline', 'dee@example.test', null, 'direct');
  b := app.hire_add(adm, 'hde', 'support', 'Ola Offer', 'ola@example.test', null, 'direct');
  c := app.hire_add(adm, 'hde', 'support', 'Wes Draw', 'wes@example.test', null, 'direct');
  perform app.hire_move(adm, a, 'screen');
  perform test.eq('moving to screen sends nothing', (select count(*) from hub.email_outbox where to_email = 'dee@example.test'), 0::bigint);
  perform app.hire_move(adm, a, 'declined');
  perform test.eq('declined emails the applicant', (select count(*) from hub.email_outbox where to_email = 'dee@example.test' and template = 'applicant_declined'), 1::bigint);
  perform app.hire_move(adm, a, 'declined', 'note again');
  perform test.eq('the same stage twice sends once', (select count(*) from hub.email_outbox where to_email = 'dee@example.test'), 1::bigint);
  perform app.hire_move(adm, c, 'withdrawn');
  perform test.eq('withdrawn emails the applicant', (select count(*) from hub.email_outbox where to_email = 'wes@example.test' and template = 'applicant_withdrawn'), 1::bigint);
  perform app.hire_move(adm, b, 'offer');
  perform test.eq('offer emails the applicant', (select count(*) from hub.email_outbox where to_email = 'ola@example.test' and template = 'applicant_offer'), 1::bigint);
  perform test.ok('the declined email never names another business', (select text not ilike '%carma%' from hub.email_outbox where template = 'applicant_declined' and to_email = 'dee@example.test'));
  r := app.hire_make_staff(own, b, 'scrypt$x');
  perform test.eq('hiring welcomes the new hire', (select count(*) from hub.email_outbox where to_email = 'ola@example.test' and template = 'staff_hired_welcome'), 1::bigint);
  perform test.eq('hiring still enrols onboarding', (select count(*) from hub.staff_onboarding where staff_id = (r ->> 'staff_id')::uuid), 1::bigint);
end $$;
