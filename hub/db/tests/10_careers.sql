-- 10: the central careers hub: roles, the feed almash.ca reads, applications into the one pipeline.
select test.suite('10 careers');
select test.eq('Almash is a business of the hub with the two roles it hires for', (select string_agg(slug, ',' order by sort) from hub.hire_role where business = 'almash'), 'executive-assistant-customer-service-operations,sales');
select test.eq('no pay figure comes from a migration', (select count(*) from hub.hire_role where pay is not null), 0::bigint);
select test.eq('the feed lists the open roles with the shared hiring steps', (app.careers_feed()->'roles'->0->>'slug') || '/' || (app.careers_feed()->'roles'->0->'process'->>1), 'executive-assistant-customer-service-operations/AI video interview');

select test.mk_business('carb');
select test.mk_business('carc');
select test.mk_staff('car_owner_olu', true);
select test.mk_staff('car_admin_bea');
select test.mk_staff('car_support_sid');
select test.grant(test.id('staff:car_admin_bea'), 'carb', 'admin');
select test.grant(test.id('staff:car_support_sid'), 'carb', 'support');

set role hub_app;
select test.ok('a business admin adds a role for their business',
  app.hire_role_save(test.id('staff:car_admin_bea'), '{"slug":"carb-crew","business":"carb","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops in the city.","duties":["Clean windows"," "],"work_mode":"in_person","applicant_countries":["ca"],"brands":["carb"]}') is not null);
select test.throws('but not for another business', format($$select app.hire_role_save(%L, '{"slug":"carc-crew","business":"carc","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops."}')$$, test.id('staff:car_admin_bea')), 'cannot hire');
select test.throws('support staff cannot add roles', format($$select app.hire_role_save(%L, '{"slug":"carb-x","business":"carb","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops."}')$$, test.id('staff:car_support_sid')), 'cannot hire');
select test.throws('the staff role a hire gets must be one of that business', format($$select app.hire_role_save(%L, '{"slug":"carb-y","business":"carb","grant_role":"wizard","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops."}')$$, test.id('staff:car_admin_bea')), 'Choose a role');
select test.throws('a country is a two-letter code', format($$select app.hire_role_save(%L, '{"slug":"carb-z","business":"carb","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops.","applicant_countries":["Canada"]}')$$, test.id('staff:car_admin_bea')), 'two-letter');
select test.throws('one business cannot take another business''s role address', format($$select app.hire_role_save(%L, '{"slug":"carb-crew","business":"carc","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops."}')$$, test.id('staff:car_owner_olu')), 'another business');
select test.eq('the new role is in the feed, tagged with its business, codes upper case, blank lines dropped',
  (select (r->>'business') || '/' || (r->'applicant_countries'->>0) || '/' || jsonb_array_length(r->'duties') from jsonb_array_elements(app.careers_feed()->'roles') r where r->>'slug' = 'carb-crew'), 'carb/CA/1');
select test.eq('an admin sees only their business''s roles', (select count(*) from jsonb_array_elements(app.hire_roles(test.id('staff:car_admin_bea')))), 1::bigint);

-- applications
select test.eq('an application lands in the pipeline of the role''s business',
  (app.careers_apply('almash', '{"role":"carb-crew","name":"Ann Applicant","email":"Ann@Example.test","country":"ca","answers":{"experience":"Two years on a crew."},"source":"almash.ca"}')->>'duplicate')::boolean, false);
reset role;
select test.eq('tagged with the business, the role, the country and where they applied',
  (select business || '/' || role || '/' || country || '/' || source || '/' || (hire_role_id is not null) from hub.hire_candidate where email = 'ann@example.test'), 'carb/support/CA/careers:almash.ca/true');
select test.ok('their answers are kept as the first note', exists (select 1 from hub.hire_note n join hub.hire_candidate c on c.id = n.candidate_id where c.email = 'ann@example.test' and n.text like '%Two years on a crew.%'));
set role hub_app;
select test.eq('applying twice for the same role is one candidate', (app.careers_apply('almash', '{"role":"carb-crew","name":"Ann Applicant","email":"ann@example.test","country":"CA"}')->>'duplicate')::boolean, true);
select test.throws('a country the role is not open in is refused', $$select app.careers_apply('almash', '{"role":"carb-crew","name":"Pat","email":"pat@example.test","country":"PH"}')$$, 'not open to applicants');
select test.throws('an application needs an email', $$select app.careers_apply('almash', '{"role":"carb-crew","name":"Pat","country":"CA"}')$$, 'email');
select test.eq('the business admin sees the applicant in Hiring', (select count(*) from jsonb_array_elements(app.hire_list(test.id('staff:car_admin_bea'))) c where c->>'email' = 'ann@example.test'), 1::bigint);

-- pause and fill
select app.hire_role_status(test.id('staff:car_admin_bea'), (select (r->>'id')::uuid from jsonb_array_elements(app.hire_roles(test.id('staff:car_admin_bea'))) r), 'paused');
select test.eq('a paused role leaves the feed', (select count(*) from jsonb_array_elements(app.careers_feed()->'roles') r where r->>'slug' = 'carb-crew'), 0::bigint);
select test.throws('and takes no more applications', $$select app.careers_apply('almash', '{"role":"carb-crew","name":"Late","email":"late@example.test","country":"CA"}')$$, 'no longer open');
select test.throws('support staff cannot pause a role', format($$select app.hire_role_status(%L, %L, 'open')$$, test.id('staff:car_support_sid'), (select (r->>'id')::uuid from jsonb_array_elements(app.hire_roles(test.id('staff:car_admin_bea'))) r)), 'No such role');
reset role;
