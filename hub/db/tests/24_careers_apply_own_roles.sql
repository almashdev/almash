-- 24: a business's own key applies for its own roles; almash.ca for any role.
select test.suite('24 careers apply own roles');
select test.mk_business('cao');
select test.mk_business('cap');
select test.mk_staff('cao_admin');
select test.grant(test.id('staff:cao_admin'), 'cao', 'admin');
set role hub_app;
select app.hire_role_save(test.id('staff:cao_admin'), '{"slug":"cao-crew","business":"cao","grant_role":"support","title":"Field Crew","summary":"Cleans windows and gutters for homes and shops in the city.","applicant_countries":["CA"]}');
select test.eq('a business applies for its own role', (app.careers_apply('cao', '{"role":"cao-crew","name":"Ann","email":"ann@example.test","country":"CA","source":"cao app"}')->>'duplicate')::boolean, false);
select test.throws('a business cannot apply for another business''s role', $$select app.careers_apply('cap', '{"role":"cao-crew","name":"Bo","email":"bo@example.test","country":"CA"}')$$, 'own business');
select test.ok('almash.ca still applies for any role', (app.careers_apply('almash', '{"role":"cao-crew","name":"Cy","email":"cy@example.test","country":"CA","source":"almash.ca"}')->>'id') is not null);
reset role;
select test.eq('the candidate carries the role business and the source', (select business || '/' || source from hub.hire_candidate where email = 'ann@example.test' and role = 'support' and hire_role_id is not null and source like '%cao app'), 'cao/careers:cao app');
