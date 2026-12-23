-- 28: growth for every business (0030, REQ-047): who may work it, the weekly run, the promo approval and the To dos.
select test.suite('28 growth');
select test.mk_business('grlive'); select test.mk_business('grother'); select test.mk_business('grsetup', 'setup');
select test.mk_staff('gr_owner', true); select test.mk_staff('gr_admin'); select test.mk_staff('gr_op'); select test.mk_staff('gr_none');
select test.grant(test.id('staff:gr_admin'), 'grlive', 'admin'); select test.grant(test.id('staff:gr_op'), 'grlive', 'support');
select test.grant(test.id('staff:gr_none'), 'grlive', 'support'); select test.grant(test.id('staff:gr_none'), 'grother', 'admin');

-- the date rules, against known calendars
create function pg_temp.occ(p_code text, y int) returns date language sql as $$ select app._occasion_on(o, y) from hub.occasion o where o.code = p_code $$;
select test.eq('the date rules', array[pg_temp.occ('easter', 2027), pg_temp.occ('victoria_day', 2027), pg_temp.occ('family_day', 2027), pg_temp.occ('thanksgiving', 2027), pg_temp.occ('black_friday', 2027), pg_temp.occ('mothers_day', 2027), pg_temp.occ('cne', 2024)]::text,
  array['2027-03-26', '2027-05-24', '2027-02-15', '2027-10-11', '2027-11-26', '2027-05-09', '2024-08-16']::date[]::text);
select test.eq('a moving holiday with no date yet has none', pg_temp.occ('diwali', 2031), null::date);

create function pg_temp.at(p_days int, p_hour int) returns timestamptz language sql as $$ select ((app._today() + p_days)::timestamp + make_interval(hours => p_hour)) at time zone 'America/Toronto' $$;
create function pg_temp.todo(p_biz text, p_key text) returns text language sql as $$ select status from hub.todo where business = p_biz and ext_id like 'hub:growth:' || p_key $$;
create function pg_temp.tgt(p_name text) returns uuid language sql as $$ select id from hub.growth_target where business = 'grlive' and name = p_name $$;
create function pg_temp.prm(p_name text) returns uuid language sql as $$ select id from hub.promo where business = 'grlive' and name = p_name $$;

select test.eq('nothing runs before 9:00', app.growth_tick(pg_temp.at(0, 8)), 0);
select test.ok('the first run of the day does every business', app.growth_tick(pg_temp.at(0, 10)) >= 3);
select test.eq('and only once a day', app.growth_tick(pg_temp.at(0, 11)), 0);
select test.ok('each business has its own list', (select count(*) from hub.growth_target where business = 'grlive') = 12 and (select count(*) from hub.growth_target where business = 'grother') = 12);
select test.ok('promos are made ahead', exists (select 1 from hub.promo where business = 'grlive' and on_date > app._today()) and not exists (select 1 from hub.promo where business = 'grlive' and on_date < app._today() + 7));
select test.eq('a live business gets its To dos', pg_temp.todo('grlive', 'links') || ',' || pg_temp.todo('grlive', 'owner'), 'open,open');
select test.eq('the owner''s sign-ins go to the owner', (select assignee from hub.todo where business = 'grlive' and ext_id = 'hub:growth:owner'), test.id('staff:gr_owner'));
select test.eq('a business not live yet gets none', (select count(*) from hub.todo where business = 'grsetup' and ext_id like 'hub:growth:%'), 0::bigint);

-- who may see and work it
select test.eq('a person with another role sees only the business they run', (select string_agg(b ->> 'slug', ',') from jsonb_array_elements(app.growth_view(test.id('staff:gr_none')) -> 'businesses') b), 'grother');
select test.ok('and no row of the other', not exists (select 1 from jsonb_array_elements(app.growth_view(test.id('staff:gr_none')) -> 'targets') t where t ->> 'business' <> 'grother'));
select test.throws('nor can they record there', format('select app.growth_target_save(%L, %L)', test.id('staff:gr_none'), jsonb_build_object('id', pg_temp.tgt('Foursquare'), 'outcome', 'declined')), 'Only that business');
select test.throws('or add a promo there', format('select app.growth_promo_save(%L, %L)', test.id('staff:gr_none'), jsonb_build_object('business', 'grlive', 'name', 'Sale', 'on_date', app._today() + 9)), 'Only that business');
select test.throws('only the owner names an operator', format('select app.growth_operator_set(%L, ''grlive'', %L, true)', test.id('staff:gr_admin'), test.id('staff:gr_op')), 'owner');
select test.throws('an operator works in that business already', format('select app.growth_operator_set(%L, ''grother'', %L, true)', test.id('staff:gr_owner'), test.id('staff:gr_op')), 'role in that business');
select test.ok('before the job the person cannot open it', not app.growth_can(test.id('staff:gr_op')));
select app.growth_operator_set(test.id('staff:gr_owner'), 'grlive', test.id('staff:gr_op'), true);
select test.ok('the operator can', app.growth_can(test.id('staff:gr_op')));
select test.eq('and the To do is theirs', (select assignee from hub.todo where business = 'grlive' and ext_id = 'hub:growth:links'), test.id('staff:gr_op'));
select test.eq('the team list is the owner''s only', app.growth_view(test.id('staff:gr_op')) -> 'businesses' -> 0 ->> 'team', null);

-- the listings
select test.throws('live needs the page', format('select app.growth_target_save(%L, %L)', test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.tgt('Foursquare'), 'outcome', 'live')), 'live page');
select app.growth_target_save(test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.tgt(n), 'outcome', 'live', 'live_url', 'https://listing.example.test/' || i)) from (values ('Foursquare', 1), ('Yellow Pages Canada', 2), ('Competitor backlink gap', 3)) x (n, i);
select test.eq('the last one done closes the To do', pg_temp.todo('grlive', 'links'), 'done');
select test.eq('the week''s log counts them', (select jsonb_array_length(w -> 'links') from jsonb_array_elements(app.growth_view(test.id('staff:gr_op')) -> 'weeks') w where w ->> 'business' = 'grlive'), 3);
select app.growth_tick(pg_temp.at(40, 10));
select test.eq('a new month puts the monthly step back', (select string_agg(name, ',') from hub.growth_target where business = 'grlive' and status = 'todo' and not needs_owner), 'Competitor backlink gap');
select test.eq('and opens the To do again', pg_temp.todo('grlive', 'links'), 'open');

-- the owner is asked once for each site
delete from hub.todo where business = 'grlive' and ext_id = 'hub:growth:owner';
select app.growth_tick(pg_temp.at(40, 34));
select test.eq('a cleared To do does not come back', pg_temp.todo('grlive', 'owner'), null);
select app.growth_target_save(test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.tgt('Foursquare'), 'outcome', 'needs_owner'));
select test.eq('a new ask for the owner opens one', pg_temp.todo('grlive', 'owner'), 'open');

-- a promo: the operator proposes, an admin approves, the start day asks to switch it on
select app.growth_promo_save(test.id('staff:gr_op'), jsonb_build_object('business', 'grlive', 'name', 'Spring sale', 'on_date', app._today() + 20));
select app.growth_promo_save(test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'plan', 'offer', '10% off', 'starts_on', app._today(), 'ends_on', app._today() + 20));
select test.eq('an operator''s offer waits', (select status from hub.promo where id = pg_temp.prm('Spring sale')), 'proposed');
select test.throws('the operator cannot approve it', format('select app.growth_promo_save(%L, %L)', test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'approve')), 'admin');
select test.throws('nor start it unapproved', format('select app.growth_promo_save(%L, %L)', test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'start')), 'does not fit');
select app.growth_promo_save(test.id('staff:gr_admin'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'approve'));
select test.eq('approved, the approve To do closes and the start To do opens', pg_temp.todo('grlive', 'promo:' || pg_temp.prm('Spring sale') || ':approve') || ',' || pg_temp.todo('grlive', 'promo:' || pg_temp.prm('Spring sale') || ':start'), 'done,open');
select app.growth_promo_save(test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'plan', 'offer', '50% off', 'starts_on', app._today(), 'ends_on', app._today() + 20));
select test.eq('changing an approved offer needs approval again', (select status || ',' || (approved_by is null) from hub.promo where id = pg_temp.prm('Spring sale')), 'proposed,true');
select test.eq('and asks for it again', pg_temp.todo('grlive', 'promo:' || pg_temp.prm('Spring sale') || ':approve'), 'open');
select app.growth_promo_save(test.id('staff:gr_admin'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'approve'));
select test.eq('approved again, the start To do is back', pg_temp.todo('grlive', 'promo:' || pg_temp.prm('Spring sale') || ':start'), 'open');
select app.growth_promo_save(test.id('staff:gr_op'), jsonb_build_object('id', pg_temp.prm('Spring sale'), 'do', 'start'));
select test.eq('started, its To do closes', pg_temp.todo('grlive', 'promo:' || pg_temp.prm('Spring sale') || ':start'), 'done');
select app.growth_tick(pg_temp.at(42, 10));
select test.eq('it ends by itself', (select status from hub.promo where id = pg_temp.prm('Spring sale')), 'ended');

-- access ends with the job and with the membership
update hub.membership set status = 'ended', ended_at = now() where staff_id = test.id('staff:gr_op') and business = 'grlive';
select test.ok('a person who left the business is out', not app.growth_can(test.id('staff:gr_op')));
select test.grant(test.id('staff:gr_op'), 'grlive', 'support');
select test.ok('and does not get the job back with a new role', not app.growth_can(test.id('staff:gr_op')));
set role hub_app;
select test.throws('the server reads no table', 'select * from hub.promo', 'permission denied');
reset role;
