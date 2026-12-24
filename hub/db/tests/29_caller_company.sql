-- 29: a business client's company on the shared line (0032): kept from the live lookup, shown on the call pop-up, and first in
-- the Quo contact's company with the Almash business behind it. A person with no company keeps the text of 0018.
select test.suite('29 caller company');

select test.mk_business('ccln');
select test.mk_business('czil');
select test.mk_staff('cc_cal');
select test.grant(test.id('staff:cc_cal'), 'ccln', 'support');
select test.grant(test.id('staff:cc_cal'), 'czil', 'support');
insert into hub.comms_line (id, e164, label) values ('cc-test', '+15550190000', 'Shared line') on conflict do nothing;
set role hub_app;
select app.comms_record('+15550190000', '{"ext_id":"AC-cc1","channel":"call","direction":"in","number":"+15550190001","status":"ringing"}');
reset role;

do $$
declare cal uuid := test.id('staff:cc_cal'); ev uuid; th uuid; d boolean;
begin
  select id, thread_id into ev, th from hub.comms_event where ext_id = 'AC-cc1';
  perform app.comms_match_save(cal, th, array['ccln','czil'], '[{"business":"ccln","customer_id":"c-1"},{"business":"czil","customer_id":"z-1"}]');
  perform test.eq('no company: the businesses, as before', app._quo_person(th) ->> 'company', 'Ccln, Czil');
  perform test.eq('the pop-up says no company', app.call_popup(cal, ev) -> 'matches' -> 0 ->> 'company', null);

  update hub.comms_quo_contact set dirty = false where thread_id = th;
  perform app.comms_match_save(cal, th, array['ccln','czil'], '[{"business":"ccln","customer_id":"c-1"},{"business":"czil","customer_id":"z-1","company":"  Example Property Ltd "}]');
  perform test.eq('the client''s company comes first with its business, then the other business', app._quo_person(th) ->> 'company', 'Example Property Ltd (Czil), Ccln');
  perform test.eq('a customer still', app._quo_person(th) ->> 'role', 'Customer');
  select dirty into d from hub.comms_quo_contact where thread_id = th;
  perform test.ok('a new company sends the contact to Quo again', d);
  perform test.eq('the pop-up has it on that business''s match only',
    (select string_agg((m ->> 'business') || ':' || coalesce(m ->> 'company', '-'), ',' order by m ->> 'business') from jsonb_array_elements(app.call_popup(cal, ev) -> 'matches') m), 'ccln:-,czil:Example Property Ltd');

  perform app.comms_match_save(cal, th, array['ccln'], '[{"business":"ccln","customer_id":"c-1","company":"Example Property Ltd"}]');
  perform test.eq('the same company in two businesses is named once', app._quo_person(th) ->> 'company', 'Example Property Ltd (Ccln, Czil)');

  perform app.comms_match_save(cal, th, array['czil'], jsonb_build_array(jsonb_build_object('business', 'czil', 'customer_id', 'z-1', 'company', repeat('Long name ', 30))));
  perform test.eq('a long company is kept to 120 characters', (select length(company) <= 120 from hub.phone_thread_match where thread_id = th and business = 'czil'), true);
  perform test.ok('and the business still shows behind it', app._quo_person(th) ->> 'company' like '%(Czil)%');

  update hub.comms_quo_contact set dirty = false where thread_id = th;
  perform app.comms_match_save(cal, th, array['ccln','czil'], '[{"business":"ccln","customer_id":"c-1"},{"business":"czil","customer_id":"z-1","company":""}]');
  perform test.eq('a removed company goes from the contact', app._quo_person(th) ->> 'company', 'Ccln, Czil');
  select dirty into d from hub.comms_quo_contact where thread_id = th;
  perform test.ok('and the contact is sent again', d);
  perform app.comms_match_save(cal, th, array['ccln','czil'], '[]');
  perform test.eq('no business: an unassigned lead with no company', concat_ws('/', app._quo_person(th) ->> 'company', app._quo_person(th) ->> 'role'), 'Unassigned lead');
end $$;
