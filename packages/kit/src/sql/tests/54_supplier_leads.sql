-- kit supplier leads: a business hears of interest without ever hearing who; contact details never pass between the sides.
select test.suite('kit supplier leads');
create function pg_temp.look(p_browser integer, p_about text) returns text language sql as $$ select app.lead_look(jsonb_build_object('browser', '00000000-0000-4000-8000-00000054' || lpad(p_browser::text, 4, '0'), 'about', p_about, 'visitor', 'v54-' || p_browser)) ->> 'ok' $$;
create function pg_temp.typed(p_browser integer, p_about text, p_email text) returns jsonb language sql as $$ select app.lead_typed(jsonb_build_object('browser', '00000000-0000-4000-8000-00000054' || lpad(p_browser::text, 4, '0'), 'form', 'request', 'visitor', 'v54-' || p_browser, 'about', p_about, 'email', p_email)) $$;
update app.kit_lead_opt set value = 1 where key in ('capture_on', 'finish_on');
create or replace function app.dash_wins(p_from timestamptz) returns table (at timestamptz, lead_id text, email text, phone text, booked boolean, revenue_cents bigint, discount_cents bigint) language sql stable as $$ select null::timestamptz, null::text, null::text, null::text, false, 0::bigint, 0::bigint where false $$;
delete from app.biz_lead;
\set biz '00000000-0000-4000-8000-0000000000b1'

select test.eq('contact details are hidden, our own link stays',
  app.mask_contact('Write me at joe@example.test or 416 555 0100, see www.joes-boats.ca and https://kit.test/item/a'),
  'Write me at [hidden] or [hidden], see [hidden] and https://kit.test/item/a');
select test.eq('spaced, slashed and spoken numbers and short links are hidden, dates stay', app.mask_contact('416 - 555 - 0100 or 416/555/0100, joe at gmail.com, bit.ly/abc, 2026-12-27 to 2026-12-30'), '[hidden] or [hidden], joe at [hidden], [hidden] 2026-12-27 to 2026-12-30');
select test.eq('nobody we can reach: no lead', pg_temp.look(1, '/item/a'), 'false');
select pg_temp.typed(2, '/item/a', 'ann54@example.test');
select test.eq('a known person who looked: one lead', pg_temp.look(2, '/item/b'), 'true');
select test.eq('and only once per item', pg_temp.look(2, '/item/b'), 'false');
select test.eq('a page with no item is nothing', pg_temp.look(2, '/about'), 'false');
select app.lead_follow(now() + interval '11 minutes');
select test.eq('a form left unsent is news for the business, the look beside it too',
  (select string_agg(x ->> 'stage' || ':' || (x ->> 'item'), ',' order by x ->> 'item') from jsonb_array_elements(app.biz_leads(:'biz')) x), 'unfinished:Boat at /item/a,look:Boat at /item/b');
select test.eq('it never says who', app.biz_leads(:'biz')::text ~* '(ann54|example\.test|00000054)', false);
update app.biz_lead set at = now() - interval '1 hour';
select test.eq('due: one business, both', app.biz_lead_due() #>> '{0,n}', '2');
select app.biz_lead_add(jsonb_build_object('business_id', :'biz', 'item_id', md5('/item/c')::uuid, 'item', 'C', 'stage', 'look', 'email', 'x54@example.test'));
update app.biz_lead set at = now() - interval '1 hour';
select test.eq('at most once a day', jsonb_array_length(app.biz_lead_due()), 0);
select test.eq('a request ends the earlier interest',
  app.biz_lead_add(jsonb_build_object('business_id', :'biz', 'item_id', md5('/item/b')::uuid, 'item', 'B', 'stage', 'request', 'email', 'ann54@example.test', 'needs', 'Call 416 555 0100')), true);
select test.eq('its needs are masked', (select needs from app.biz_lead where stage = 'request'), 'Call [hidden]');
select test.eq('and no look after it', app.biz_lead_add(jsonb_build_object('business_id', :'biz', 'item_id', md5('/item/b')::uuid, 'item', 'B', 'stage', 'look', 'email', 'ann54@example.test')), false);
select app.biz_forget('ann54@example.test', null);
select test.eq('an erased person is nobody''s news', (select count(*) from app.biz_lead where email_key = app.biz_email_key('ann54@example.test')), 0::bigint);
select test.eq('the browser roles run none of it', has_function_privilege('anon', 'app.lead_look(jsonb)', 'execute') or has_function_privilege('authenticated', 'app.biz_leads(uuid)', 'execute') or has_table_privilege('anon', 'app.biz_lead', 'select'), false);
