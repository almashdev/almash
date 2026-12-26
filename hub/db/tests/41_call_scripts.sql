-- 41: the call scripts a business starts with (0043, REQ-046).
select test.suite('41 call scripts');
insert into hub.business (slug, name, internal_url, public_url, sso_redirect, status)
select s, s, 'http://' || s || '-web:3000', 'https://' || s || '.example.test', 'https://' || s || '.example.test/sso/callback', 'live' from unnest(array['ajar', 'boook']) s
on conflict do nothing;
delete from hub.business_script where business in ('ajar', 'boook');
insert into hub.business_script (business, scripts) values ('boook', '{"situations": [{"code": "own-0", "title": "Own", "steps": ["Kept"]}], "faq": []}');
\ir ../migrations/0043_call_scripts.sql
select test.ok('a business without scripts gets its own', (select jsonb_array_length(scripts -> 'situations') >= 5 and jsonb_array_length(scripts -> 'faq') >= 3 from hub.business_script where business = 'ajar'));
select test.eq('scripts an Admin saved are kept', (select scripts #>> '{situations,0,title}' from hub.business_script where business = 'boook'), 'Own');
select test.ok('a business the hub does not have is left out', not exists (select 1 from hub.business_script s where not exists (select 1 from hub.business b where b.slug = s.business)));
