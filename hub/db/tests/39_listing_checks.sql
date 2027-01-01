-- 39: the weekly read of listings and links, their To dos, and the ready posts (0041, REQ-112).
select test.suite('39 listing checks');
select test.mk_business('lclive'); select test.mk_business('lcother'); select test.mk_business('lcsetup', 'setup');
select test.mk_staff('lc_admin'); select test.mk_staff('lc_none');
select test.grant(test.id('staff:lc_admin'), 'lclive', 'admin'); select test.grant(test.id('staff:lc_none'), 'lclive', 'support');
select app._growth_seed(b) from unnest(array['lclive', 'lcsetup']) b;
create function pg_temp.tgt(p_name text) returns uuid language sql as $$ select id from hub.growth_target where business = 'lclive' and name = p_name $$;
create function pg_temp.live(p_name text, p_url text) returns uuid language sql as $$ select app.growth_target_save(test.id('staff:lc_admin'), jsonb_build_object('id', pg_temp.tgt(p_name), 'outcome', 'live', 'live_url', p_url)) $$;
create function pg_temp.due(p_after interval) returns text language sql as $$ select coalesce(string_agg(t.name, ',' order by t.name), '') from jsonb_array_elements(app.growth_read_due(20, now() + p_after)) x join hub.growth_target t on t.id = (x ->> 'id')::uuid where t.business = 'lclive' $$;
create function pg_temp.read(p_name text, p_result text, p_after interval) returns void language sql as $$ select app.growth_read_store(id, live_url, p_result, now() + p_after) from hub.growth_target where id = pg_temp.tgt(p_name) $$;
create function pg_temp.todo(p_key text) returns text language sql as $$ select status from hub.todo where business = 'lclive' and ext_id = 'hub:growth:' || p_key $$;
create function pg_temp.seen(p_name text) returns jsonb language sql as $$ select t from jsonb_array_elements(app.growth_view(test.id('staff:lc_admin')) -> 'targets') t where t ->> 'name' = p_name $$;

update hub.growth_target set status = 'live', live_url = 'https://setup.example.test/', live_at = now() where business = 'lcsetup' and name = 'Foursquare';
select pg_temp.live('Foursquare', 'https://a.example.test/us'); select pg_temp.live('Yelp for Business', 'https://b.example.test/us'); select pg_temp.live('Competitor backlink gap', 'https://c.example.test/');
select test.eq('live pages are due, a monthly step is not', pg_temp.due('0'), 'Foursquare,Yelp for Business');
select test.ok('nor is a business that is not open', not exists (select 1 from jsonb_array_elements(app.growth_read_due(20)) x where x ->> 'url' like '%setup%'));
select pg_temp.read('Foursquare', 'same', '0'), pg_temp.read('Yelp for Business', 'unreadable', '0');
select test.eq('read once a week', pg_temp.due('6 days') || '|' || pg_temp.due('7 days'), '|Foursquare,Yelp for Business');

select pg_temp.read('Foursquare', 'gone', '7 days');
select test.eq('a gone page opens a To do', pg_temp.todo('lost'), 'open');
select test.eq('and is read again the next day', pg_temp.due('8 days'), 'Foursquare,Yelp for Business');
select pg_temp.read('Foursquare', 'unreadable', '8 days');
select test.eq('one refused read clears nothing', pg_temp.todo('lost') || ',' || (pg_temp.seen('Foursquare') ->> 'check'), 'open,gone');
select pg_temp.read('Foursquare', 'gone', '9 days');
select test.eq('it counts once as lost', (select count(*) from hub.growth_log where business = 'lclive' and outcome = 'lost'), 1::bigint);
select pg_temp.read('Foursquare', 'same', '10 days');
select test.eq('back on the page, the To do closes', pg_temp.todo('lost'), 'done');
select pg_temp.read('Foursquare', 'no_link', '17 days');
select test.eq('lost again, it asks again', pg_temp.todo('lost'), 'open');
select app.growth_read_store(pg_temp.tgt('Foursquare'), 'https://old.example.test/', 'same', now() + interval '18 days');
select test.eq('a read of another page says nothing', pg_temp.todo('lost'), 'open');
select pg_temp.live('Foursquare', 'https://a.example.test/new');
select test.eq('a new page recorded closes it and is read at once', pg_temp.todo('lost') || ',' || pg_temp.due('0'), 'done,Foursquare');

-- nobody has seen the page the server cannot read (the reads above ran 17 days ahead: start clean)
delete from hub.todo where business = 'lclive' and ext_id = 'hub:growth:look';
select app._growth_todos('lclive', app._today() + 13);
select test.eq('not before two weeks', pg_temp.todo('look'), null);
select app._growth_todos('lclive', app._today() + 14);
select test.eq('then a person is asked to look', pg_temp.todo('look'), 'open');
select pg_temp.live('Yelp for Business', 'https://b.example.test/us');
select test.eq('recorded, it closes', pg_temp.todo('look'), 'done');

select test.eq('a second look at the same page is not a new link', (select string_agg(outcome, ',' order by id) from hub.growth_log where target_id = pg_temp.tgt('Yelp for Business')), 'live,seen');
select pg_temp.read('Yelp for Business', 'no_link', '20 days');
select test.eq('a link the server never saw is not called lost', pg_temp.seen('Yelp for Business') ->> 'check', 'unreadable');

-- ready posts
create function pg_temp.post(p_who text, p jsonb) returns void language sql as $$ select app.growth_post_save(test.id('staff:' || p_who), '{"business":"lclive","code":"a-post","name":"How to choose"}'::jsonb || p) $$;
select test.throws('a colleague without the job cannot record a post', $$select pg_temp.post('lc_none', '{"url":"https://p.example.test/1"}')$$, 'Only that business');
select test.throws('published needs its page', $$select pg_temp.post('lc_admin', '{}')$$, 'published post');
select pg_temp.post('lc_admin', '{"skip":true}');
select pg_temp.post('lc_admin', '{"undo":true}');
select pg_temp.post('lc_admin', '{"url":"https://www.p.example.test/1","links":true}');
select test.throws('and only once', $$select pg_temp.post('lc_admin', '{"url":"https://p.example.test/2"}')$$, 'published already');
select test.ok('a published post is read every week like any link', pg_temp.due('0') like '%Post: How to choose%');
select test.eq('the view shows it with its page', app.growth_view(test.id('staff:lc_admin')) -> 'posts' -> 0 ->> 'url', 'https://www.p.example.test/1');
-- the reads above ran up to 20 days ahead: in the first half of a month they would count in this one
delete from hub.growth_log where business = 'lclive' and at > now();
select test.eq('the month: made, lost, live now, sites that link to us', (select concat_ws(',', m ->> 'made', m ->> 'live', m ->> 'sites') from jsonb_array_elements(app.growth_view(test.id('staff:lc_admin')) -> 'months') m where (m ->> 'month')::date = date_trunc('month', app._today())::date), '3,3,1');
select app.growth_post_save(test.id('staff:lc_admin'), '{"business":"lclive","code":"b-post","name":"An answer","url":"https://q.example.test/1"}');
-- the reads above ran up to 17 days ahead: what they lost falls in this month only early in a month, so it is left out of the count
delete from hub.growth_log where business = 'lclive' and outcome = 'lost' and at > now() + interval '1 day';
select pg_temp.read('Post: How to choose', 'gone', '0');
select test.eq('an answer without a link, and a page that is gone, are no site that links to us', (select concat_ws(',', m ->> 'lost', m ->> 'live', m ->> 'sites') from jsonb_array_elements(app.growth_view(test.id('staff:lc_admin')) -> 'months') m where (m ->> 'month')::date = date_trunc('month', app._today())::date), '1,3,0');
set role hub_app;
select test.throws('the server reads no table', 'select * from hub.growth_check', 'permission denied');
reset role;
