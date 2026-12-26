-- kit social-plan (REQ-008): a month is written per channel from the brand's topics, a second run writes nothing, staff
-- approve, edit, write again or set aside, and nothing is marked posted unapproved, not even straight in the table.
select test.suite('kit social plan');
insert into app.social_topic (pillar, format, caption, path, sort) values
  ('How it works', 'carousel', 'How it works in {month}: ask, get a clear price, pick a day.', '/how-it-works', 1),
  ('Our team', 'photo', 'Meet the people who answer when you write to us.', '/about', 2),
  ('Season', 'video', 'Plan ahead for {month} {year}.', null, 3);
create or replace function app.social_config() returns jsonb language sql stable set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('on', true, 'channels', jsonb_build_array('instagram', 'facebook', 'tiktok', 'Not a channel!'), 'per_channel', 10, 'plan_day', 20,
    'post_time', '17:30', 'hashtags', '#kit #test', 'hashtag_channels', jsonb_build_array('instagram', 'tiktok'), 'video_channels', jsonb_build_array('tiktok'), 'role', 'sales') $$;
set role service_role;
select test.eq('a month is written for each valid channel', (app.social_generate('{"month": "2027-03-15"}') ->> 'created')::int, 30);
select test.eq('a second run writes nothing', (app.social_generate('{"month": "2027-03-01"}') ->> 'created')::int, 0);
reset role;
select test.ok('spread over the month with the time and three formats',
  (select count(distinct channel) = 3 and min(day) = '2027-03-01' and max(day) <= '2027-03-31' and bool_and(post_time = '17:30') and count(distinct format) = 3 from app.social_plan_post where month = '2027-03-01'));
select test.ok('video channels post video', (select bool_and(format = 'video') from app.social_plan_post where channel = 'tiktok'));
select test.ok('hashtags only where asked', (select bool_and(caption like '%#kit #test') from app.social_plan_post where channel = 'instagram')
  and (select bool_and(caption not like '%#kit%') from app.social_plan_post where channel = 'facebook'));
select test.ok('the month token is filled', not exists (select 1 from app.social_plan_post where caption like '%{month}%' or caption like '%{year}%'));
select test.ok('one To do waits', (select count(*) = 1 from app.todo where source = 'social:2027-03-01' and done_at is null));
select test.eq('the hub sees each draft', jsonb_array_length(app.social_approvals()), 30);
select test.eq('as social posts for the configured role', (select string_agg(distinct (x ->> 'kind') || '/' || (x ->> 'role'), ',') from jsonb_array_elements(app.social_approvals()) x), 'social_post/sales');
select id as sp, caption as c0 from app.social_plan_post where channel = 'facebook' order by day limit 1 \gset
select test.throws('nothing is marked posted unapproved', format($$select app.social_decide('{"id": "%s", "do": "posted"}')$$, :'sp'), 'Approve');
select test.throws('not even straight in the table', format($$update app.social_plan_post set status = 'posted' where id = %L$$, :'sp'), 'Approve');
select app.social_decide(jsonb_build_object('id', :'sp', 'do', 'regenerate'));
select test.ok('writing again changes the words and keeps the day and channel', (select caption <> :'c0' and status = 'draft' and day = '2027-03-01' and channel = 'facebook' from app.social_plan_post where id = :'sp'));
select test.throws('an edit needs a sentence', format($$select app.social_decide('{"id": "%s", "do": "save", "caption": "short"}')$$, :'sp'), 'sentence');
select app.social_decide(jsonb_build_object('id', :'sp', 'do', 'approve'));
select test.throws('a bad link is refused', format($$select app.social_decide('{"id": "%s", "do": "posted", "url": "ftp://x"}')$$, :'sp'), 'https');
select app.social_decide(jsonb_build_object('id', :'sp', 'do', 'posted', 'url', 'https://example.test/p/1'));
select test.eq('an approved post is marked posted with its link', (select status || ' ' || posted_url from app.social_plan_post where id = :'sp'), 'posted https://example.test/p/1');
select test.throws('a posted post is not edited', format($$select app.social_decide('{"id": "%s", "do": "save", "caption": "A new caption for this post."}')$$, :'sp'), 'already out');
select test.throws('an unknown action is refused', format($$select app.social_decide('{"id": "%s", "do": "delete"}')$$, :'sp'), 'not available');
select app.social_decide(jsonb_build_object('id', (select id from app.social_plan_post where status = 'draft' limit 1), 'do', 'approve_all'));
select test.eq('approve all leaves no draft', (select count(*)::int from app.social_plan_post where status = 'draft'), 0);
select test.ok('and the To do closes', not exists (select 1 from app.todo where source = 'social:2027-03-01' and done_at is null));
select test.eq('the hub feed is empty again', jsonb_array_length(app.social_approvals()), 0);
select test.eq('browser roles have no grant', has_table_privilege('anon', 'app.social_plan_post', 'select') or has_function_privilege('authenticated', 'app.social_decide(jsonb)', 'execute'), false);
