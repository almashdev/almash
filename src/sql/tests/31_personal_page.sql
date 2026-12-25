-- kit/personal-page (personal-page.sql.tmpl): handles, plain text, publishing, takedown, leads, the free limit and the own domain.
select test.suite('kit personal page');
select test.mk_staff('page-admin', 'admin', true), test.mk_staff('page-rep', 'sales');
create function test.page(p_subject uuid, p jsonb) returns jsonb language sql as $$ select app.page_save(p_subject, '{"kind":"staff","handle":"jordan-lee","name":"Jordan Lee"}'::jsonb || p) $$;
select test.eq('the editor before the first save', (select concat_ws(' ', v ->> 'item_limit', v ->> 'own_domain', v ->> 'badge', coalesce(v ->> 'page', 'none')) from app.page_get(test.id('staff:page-rep')) v), '10 false true none');
select test.throws('a reserved handle', $$select test.page(test.id('staff:page-rep'), '{"handle":"admin"}')$$, 'taken');
select test.throws('a handle with two dashes', $$select test.page(test.id('staff:page-rep'), '{"handle":"jordan--lee"}')$$, 'small letters');
select test.throws('a handle of one letter', $$select test.page(test.id('staff:page-rep'), '{"handle":"j"}')$$, 'small letters');
select test.throws('no HTML', $$select test.page(test.id('staff:page-rep'), '{"bio":"<img src=x onerror=alert(1)>"}')$$, 'plain text');
select test.throws('a length limit', $$select test.page(test.id('staff:page-rep'), jsonb_build_object('headline', repeat('a', 101)))$$, 'at most 100');
select test.throws('a photo key is a stored file, not an address', $$select test.page(test.id('staff:page-rep'), '{"photo_key":"https://example.test/a.png"}')$$, 'photo');
select test.throws('nor a path that climbs', $$select test.page(test.id('staff:page-rep'), '{"photo_key":"a/../b.png"}')$$, 'photo');
select test.throws('nor a file of somebody else', $$select test.page(test.id('staff:page-rep'), '{"photo_key":"documents/other/passport.jpg"}')$$, 'photo');
select test.throws('someone who is not staff has no staff page', $$select test.page(gen_random_uuid(), '{}')$$, 'cannot have a page');
select test.throws('free shows ten', $$select test.page(test.id('staff:page-rep'), jsonb_build_object('items', (select jsonb_agg('i' || n) from generate_series(1, 11) n)))$$, 'Your plan shows 10');
select test.lives('a page is saved', $$select test.page(test.id('staff:page-rep'), '{"headline":"Homes in the east end","bio":"Line one.\r\n\r\n\r\n\r\nLine two.","items":["a","b","a"]}'::jsonb || jsonb_build_object('photo_key', 'pages/' || test.id('staff:page-rep') || '/photo.jpg'))$$);
select test.eq('blank lines close up, items once and in order', (select replace(v #>> '{page,bio}', E'\n', '/') || (v #>> '{page,items}') from app.page_get(test.id('staff:page-rep')) v), 'Line one.//Line two.["a", "b"]');
select test.lives('saved again without a photo', $$select test.page(test.id('staff:page-rep'), '{"headline":"Homes in the east end","bio":"Line one.\n\nLine two.","items":["a","b"]}')$$);
select test.ok('keeps the photo it had', app.page_get(test.id('staff:page-rep')) #>> '{page,photo_key}' like 'pages/%/photo.jpg');
select test.ok('a draft is not public', app.page_public('{"handle":"jordan-lee"}') is null);
select app.page_publish(test.id('staff:page-rep'), true);
select test.eq('live, with the badge', (app.page_public('{"handle":"JORDAN-LEE"}') ->> 'name') || (app.page_public('{"handle":"jordan-lee"}') ->> 'badge'), 'Jordan Leetrue');
select test.throws('a live page keeps its address', $$select test.page(test.id('staff:page-rep'), '{"handle":"jordan"}')$$, 'Unpublish');
select test.throws('no owner has a page until the brand allows owners', $$select app.page_save(test.id('page-owner'), '{"kind":"owner","handle":"casey","name":"Casey"}')$$, 'cannot have a page');
create or replace function app.page_owner_ok(p_subject uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$ select true $$;
select test.throws('a staff member cannot call themselves an owner', $$select app.page_save(test.id('staff:page-admin'), '{"kind":"owner","handle":"casey","name":"Casey"}')$$, 'cannot have a page');
select test.throws('a handle has one owner', $$select app.page_save(test.id('page-owner'), '{"kind":"owner","handle":"jordan-lee","name":"Other"}')$$, 'taken');

-- leads
create temp table t_lead as select (app.page_lead('{"handle":"jordan-lee","name":"Sam","email":"sam@example.test","rate_key":"k1"}') ->> 'lead_id')::uuid as id;
select test.eq('a message becomes the person''s own lead', (select l.owner_id::text || l.source from app.lead l join t_lead using (id)), test.id('staff:page-rep') || 'page:jordan-lee');
select test.throws('a message needs a way to answer', $$select app.page_lead('{"handle":"jordan-lee","name":"Sam","rate_key":"k1"}')$$, 'email address or a phone');
select test.throws('and a rate key', $$select app.page_lead('{"handle":"jordan-lee","name":"Sam","email":"sam@example.test"}')$$, 'rate key');
select app.page_lead('{"handle":"jordan-lee","name":"Sam","email":"sam@example.test","rate_key":"k2"}') from generate_series(1, 5);
select test.throws('five an hour from one address', $$select app.page_lead('{"handle":"jordan-lee","name":"Sam","email":"sam@example.test","rate_key":"k2"}')$$, 'a lot of messages');
select test.eq('the page is credited with a visitor it sent', app.page_ref('jordan-lee') ->> 'subject', test.id('staff:page-rep')::text);

-- the own domain is paid, proven, and off with the plan
select test.throws('free has no own domain', $$select app.page_domain_set(test.id('staff:page-rep'), 'www.example.com')$$, 'paid plan');
select app.plan_grant(test.id('staff:page-admin'), jsonb_build_object('subject', test.id('staff:page-rep'), 'plan', 'pro'));
select test.eq('written', app.page_domain_set(test.id('staff:page-rep'), 'https://WWW.Example.com/home') #>> '{page,domain,name}', 'www.example.com');
select test.ok('not served before it is proven', not app.page_host_allowed('www.example.com') and app.page_public('{"host":"www.example.com"}') is null);
select app.page_domain_result(app.page_domains_due() -> 0 || '{"found":true}');
select test.ok('served once it is', app.page_host_allowed('WWW.example.com') and app.page_public('{"host":"www.example.com"}') ->> 'handle' = 'jordan-lee');
select test.eq('no badge on a paid page', app.page_public('{"handle":"jordan-lee"}') ->> 'badge', 'false');
select app.page_domain_result(jsonb_build_object('id', (select id from app.personal_page where handle = 'jordan-lee'), 'domain', 'www.example.com', 'found', null));
select test.ok('a failed lookup changes nothing', app.page_host_allowed('www.example.com'));
select test.lives('a paid page may show more', $$select test.page(test.id('staff:page-rep'), jsonb_build_object('items', (select jsonb_agg('i' || n) from generate_series(1, 30) n)))$$);
select app.plan_grant_end(test.id('staff:page-admin'), jsonb_build_object('subject', test.id('staff:page-rep')));
select test.ok('back on free: the domain stops, the page stays, ten items show', not app.page_host_allowed('www.example.com') and jsonb_array_length(app.page_public('{"handle":"jordan-lee"}') -> 'items') = 10);
-- a domain nobody has proven holds nobody up
select app.page_save(test.id('page-owner'), '{"kind":"owner","handle":"casey-owner","name":"Casey"}');
select app.plan_grant(test.id('staff:page-admin'), jsonb_build_object('subject', test.id('page-owner'), 'plan', 'pro'));
select test.throws('a proven domain has one owner', $$select app.page_domain_set(test.id('page-owner'), 'www.example.com')$$, 'another page');
select app.page_domain_result(jsonb_build_object('id', (select id from app.personal_page where handle = 'jordan-lee'), 'domain', 'www.example.com', 'found', false));
select test.eq('one that lapsed is free again', app.page_domain_set(test.id('page-owner'), 'www.example.com') #>> '{page,domain,verified}', 'false');

-- Admin, and a person who leaves
select test.throws('a takedown needs a reason', $$select app.page_takedown(test.id('staff:page-admin'), '{"handle":"jordan-lee"}')$$, 'reason');
select test.throws('and an administrator', $$select app.page_takedown(test.id('staff:page-rep'), '{"handle":"jordan-lee","reason":"test"}')$$, 'administrators');
select app.page_takedown(test.id('staff:page-admin'), jsonb_build_object('subject', test.id('staff:page-rep'), 'reason', 'Wrong photo'));
select test.ok('down at once', app.page_public('{"handle":"jordan-lee"}') is null);
create temp table t_plans as select value from app.plan_setting;
update app.plan_setting set value = replace(replace(value::text, '"items"', '"products"'), '"no_badge", ', '')::jsonb;
select test.eq('plans that name no page feature do not break the page', (select concat_ws(' ', coalesce(v ->> 'item_limit', 'none'), v ->> 'badge') from app.page_get(test.id('staff:page-rep')) v), 'none true');
update app.plan_setting set value = (select value from t_plans);
select test.throws('its owner cannot publish it again', $$select app.page_publish(test.id('staff:page-rep'), true)$$, 'Wrong photo');
select app.page_takedown(test.id('staff:page-admin'), '{"handle":"jordan-lee","on":false}');
select app.page_publish(test.id('staff:page-rep'), true);
select test.ok('lifted and live', app.page_public('{"handle":"jordan-lee"}') is not null);
update app.staff set active = false where id = test.id('staff:page-rep');
select test.ok('a suspended person has no page', app.page_public('{"handle":"jordan-lee"}') is null and app.page_ref('jordan-lee') is null);
select test.throws('and takes no messages', $$select app.page_lead('{"handle":"jordan-lee","name":"Sam","email":"sam@example.test","rate_key":"k3"}')$$, 'not taking messages');
