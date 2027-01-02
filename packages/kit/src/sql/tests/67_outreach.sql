-- outreach.sql.tmpl: letters to the press and to businesses (REQ-161)
select test.suite('kit outreach');
select test.mk_staff('o_admin', 'admin'), test.mk_staff('o_sales', 'sales'), test.mk_staff('o_agent', 'admin'), test.mk_staff('o_sagent', 'sales');
insert into app.agent_role (role, label, brief, staff_id, enabled) values ('growth', 'Growth', repeat('Find who to write to. ', 4), test.id('staff:o_agent'), true), ('sales', 'Sales', repeat('Answer the people who ask. ', 4), test.id('staff:o_sagent'), true)
  on conflict (role) do update set staff_id = excluded.staff_id;
create function test.o_words(p_story boolean) returns text language sql as $$ select E'{{hello}}\n\n{{opening}}\n\nWe are {{brand}}. We lend tents to 3 towns.' || case when p_story then E'\n\n{{article}}' else '' end || E'\n\n{{site}}/about\n\n{{brand}}' $$;
create function test.o_kind(p_kind text, p_role text, p_story boolean default false, p_more text default '', p_facts jsonb default '[{"say": "We lend tents to 3 towns", "page": "/about"}]') returns void language sql as $$
  insert into app.outreach_kind (kind, label, agent_role, needs_story, who, openings, reply_steps, subject, letter, follow_up, facts)
  values (p_kind, initcap(p_kind), p_role, p_story, 'Anybody who fits this test of the letters', array['We are writing because {{organization}} lends things.'], 'Answer from our public pages only.', 'Tents for {{organization}}',
    test.o_words(p_story) || p_more, 'We wrote to {{organization}} last week about tents. {{brand}}', p_facts) $$;

-- the words
select test.throws('a figure without its page is refused', $$select test.o_kind('press', 'growth', false, ' We have 900 tents.')$$, '%figure 900 has no fact%');
select test.throws('a fact that is not in the letter is refused', $$select test.o_kind('press', 'growth', false, '', '[{"say": "We lend tents to 3 towns", "page": "/about"}, {"say": "We deliver by boat", "page": "/about"}]')$$, '%not in the letter%');
select test.throws('a letter without any fact is refused', $$select test.o_kind('press', 'growth', false, '', '[]')$$, '%facts:%');
select test.throws('the word for costing nothing is refused', $$select test.o_kind('press', 'growth', false, ' Joining is free.')$$, '%at no charge%');
select test.throws('a long dash is refused', format($$select test.o_kind('press', 'growth', false, %L)$$, ' Tents ' || chr(8212) || ' good ones.'), '%long dash%');
select test.throws('a placeholder nobody fills is refused', $$select test.o_kind('press', 'growth', false, ' {{price}}')$$, '%placeholder%');
select test.o_kind('press', 'growth', true), test.o_kind('partner', 'sales'), test.o_kind('shop', 'sales');
insert into app.outreach_story (slug, title, pitch, article, sources, good_until) values ('tents', 'How to dry a tent after the rain', 'It explains three steps for a dry tent.', repeat('Dry the tent before you pack it. ', 8), '{https://facts.test/tents}', '2031-12-31');
select test.eq('all kinds and stories arrive off', (select count(*) filter (where enabled) from app.outreach_kind) + (select count(*) filter (where is_active) from app.outreach_story), 0::bigint);
select test.throws('a kind is never on unread, not even by a direct change', $$update app.outreach_kind set enabled = true where kind = 'press'$$, '%outreach_kind_seen%');

-- who we are and who switches
create function test.o_set(p jsonb, p_by text default 'o_admin') returns jsonb language sql as $$ select app.outreach_settings_save(test.id('staff:' || p_by), p) $$;
create function test.o_read(p_kind text) returns jsonb language sql as $$ select test.o_set(jsonb_build_object('kind', p_kind, 'seen', app._outreach_words(k))) from app.outreach_kind k where k.kind = p_kind $$;
select test.throws('without our mailing address the sample cannot be approved', $$select test.o_read('press')$$, '%mailing address%');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "legal_name": "Sample Tents Inc.", "site": "https://tents.test", "address": "1 Sample Street, Toronto, ON M5V 0A1"}'::jsonb $$;
select test.throws('unread: it cannot be switched on', $$select test.o_set('{"kind": "press", "enabled": true}')$$, '%Read the sample%');
select test.throws('other words than those on the screen are not approved', $$select test.o_set('{"kind": "press", "seen": "old"}')$$, '%words changed%');
select test.throws('staff who are no Admin change nothing', $$select test.o_set('{"kind": "press", "enabled": true}', 'o_sales')$$, '%Admin does this%');
select test.throws('an agent cannot approve or switch, though its account is an Admin''s', $$select test.o_set('{"kind": "press", "enabled": true}', 'o_agent')$$, '%Admin does this%');
select test.throws('an agent does not read the page with the addresses', $$select app.outreach_read(test.id('staff:o_agent'))$$, '%Admin only%');
select test.o_read('press');
select test.throws('a letter that carries a story needs one that is on', $$select test.o_set('{"kind": "press", "enabled": true}')$$, '%Switch on a story%');
select test.o_set('{"story": "tents", "is_active": true}');
select test.ok('the sample shows both letters, filled, with our address, before anybody is on the list', (select s ->> 'letter' ~ 'Sample Business lends things' and s ->> 'letter' ~ 'facts.test/tents' and s ->> 'follow_up' ~ 'Following up' and s::text !~ '\{\{' and s #>> '{footer,address}' ~ 'Sample Street' from app.outreach_sample('press') s));

-- who may be written to
create function test.o_add(p_kind text, p_org text, p_mail text, p_page text, p_more jsonb default '{}', p_by text default 'o_agent') returns uuid language sql as $$
  select (app.outreach_save(test.id('staff:' || p_by), jsonb_build_object('kind', p_kind, 'organization', p_org, 'email', p_mail, 'page_url', p_page, 'story', 'tents', 'opening', '1', 'country', 'CA') || p_more) ->> 'id')::uuid $$;
create function test.o_seen(p_id uuid, p jsonb default '{}') returns text language sql as $$ select app.outreach_checked(jsonb_build_object('id', p_id, 'read', true, 'shown', true, 'named', true) || p) $$;
create function test.o_state(p_org text) returns text language sql as $$ select status || coalesce('|' || reason, '') from app.outreach_contact where organization = p_org $$;
select test.throws('until the site says whom it knows, nobody may be written to', $$select test.o_add('press', 'Alpha News', 'news@alphanews.test', 'https://alphanews.test/contact')$$, '%has not said yet%');
create table test.o_known (email text, domain text, name text, why text);
create table test.o_else (email text);
grant usage on schema test to kit_owner; grant select on test.o_known, test.o_else to kit_owner;
create or replace function app._outreach_known(p_email text, p_domain text) returns text language sql stable as $$ select why from test.o_known where email = p_email or domain = p_domain limit 1 $$;
create or replace function app._outreach_known_name(p_name text) returns text language sql stable as $$ select why from test.o_known where name = p_name limit 1 $$;
create or replace function app._outreach_elsewhere(p_email text, p_domain text) returns text language sql stable as $$ select 'We invited them last week' from test.o_else where email = p_email or app.outreach_mail_domain(email) = p_domain limit 1 $$;
insert into test.o_known values ('boss@knownlead.test', 'knownlead.test', null, 'Already a lead'), (null, null, 'knownpartner', 'Already a partner');
insert into test.o_else values ('hello@invited.test');
select test.throws('a directory page is refused', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://www.yelp.ca/biz/a-paper')$$, '%directory%');
select test.throws('the first line is one of ours, never words of the agent or of a page that steers it', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://apaper.test/contact', '{"opening": "Somebody cheats its customers."}')$$, '%number of one of the openings%');
select test.throws('a jobs mailbox is refused', $$select test.o_add('press', 'A Paper', 'careers@apaper.test', 'https://apaper.test/contact')$$, '%something else%');
select test.throws('a machine''s mailbox is refused', $$select test.o_add('press', 'A Paper', 'no-reply@apaper.test', 'https://apaper.test/contact')$$, '%machine%');
select test.throws('our own company is refused', $$select test.o_add('press', 'A Paper', 'news@tents.test', 'https://tents.test/contact')$$, '%Our own company%');
select test.throws('a government address is refused', $$select test.o_add('press', 'City Office', 'news@city.gc.ca', 'https://city.gc.ca/contact')$$, '%government%');
select test.throws('a country whose rules are not built in is refused', $$select test.o_add('press', 'A Paper', 'news@apaper.test', 'https://apaper.test', '{"country": "FR"}')$$, '%CA or US%');
select test.throws('and so is its own ending on the address', $$select test.o_add('press', 'A Paper', 'news@apaper.fr', 'https://apaper.fr')$$, '%Outside Canada%');
select test.throws('somebody we know is refused by the domain of the page too, when it shows another address', $$select test.o_add('shop', 'Some Tents', 'sometents@gmail.com', 'https://www.knownlead.test/contact')$$, '%Already a lead%');
select test.throws('and by name', $$select test.o_add('shop', 'The Known Partner Inc.', 'info@otherdomain.test', 'https://otherdomain.test')$$, '%Already a partner%');
select test.throws('one that got another letter of ours is refused', $$select test.o_add('shop', 'Invited', 'owner@invited.test', 'https://invited.test')$$, '%invited them last week%');
select app.email_suppress('news@stopped.test', 'unsubscribe');
select test.throws('an address on the stop list is refused', $$select test.o_add('press', 'Stopped', 'news@stopped.test', 'https://stopped.test')$$, '%stop list%');
insert into app.inbound_mail (message_id, from_address, to_address, subject, received_at, status) values ('o-wrote', 'joe@wrotetous.test', 'hi@tents.test', 'Hello', now(), 'waiting');
select test.throws('a colleague of somebody who wrote to us is refused', $$select test.o_add('shop', 'Wrote To Us', 'info@wrotetous.test', 'https://wrotetous.test')$$, '%already write to us%');
select test.throws('staff are refused', format($$select test.o_add('press', 'A Paper', %L, 'https://apaper.test/contact')$$, (select email from app.staff where id = test.id('staff:o_sales'))), '%Our own staff%');
update app.outreach_setting set refuse = '(insurance|broker)';
select test.throws('companies a business never writes to are refused', $$select test.o_add('shop', 'Maple Brokers', 'info@maple.test', 'https://maple.test')$$, '%does not write to companies of that kind%');
update app.outreach_setting set refuse = null;
select test.throws('a name in other letters than ours is refused', $$select test.o_add('shop', 'Acme ' || chr(1073) || chr(1077), 'info@acme.test', 'https://acme.test')$$, '%plain signs only%');
select test.throws('the Sales agent takes answers, it adds nobody', $$select test.o_add('shop', 'Acme', 'info@acme.test', 'https://acme.test', '{}', 'o_sagent')$$, '%Growth agent%');
select test.throws('staff add nobody', $$select test.o_add('shop', 'Acme', 'info@acme.test', 'https://acme.test', '{}', 'o_sales')$$, '%Growth agent%');

-- the page check
select test.o_add('press', 'Alpha News', 'news@alphanews.test', 'https://alphanews.test/contact') as alpha \gset
select test.throws('a second address at the same business is refused', $$select test.o_add('press', 'Alpha', 'editor@alphanews.test', 'https://alphanews.test/team')$$, '%already on the list%');
select test.eq('switched off: no page is read, nothing is wanted, Growth has no work', format('%s|%s|%s', app.outreach_checks_due(), (select coalesce(sum(app.outreach_wanted(kind)), 0) from app.outreach_kind), (select count(*) from app.outreach_work('growth', '2031-07-08 15:00+00'))), '[]|0|0');
select test.o_add('press', 'Beta News', 'news@betanews.test', 'https://betanews.test') as beta \gset
select test.o_add('press', 'Gamma News', 'news@gammanews.test', 'https://gammanews.test') as gamma \gset
select test.o_add('press', 'Delta News', 'news@deltanews.test', 'https://deltanews.test') as delta \gset
select test.o_add('press', 'Epsilon News', 'news@epsilonnews.test', 'https://epsilonnews.test') as eps \gset
select test.eq('only a page that shows the address, names the business and has no note against it makes it ready',
  test.o_seen(:'alpha') || ',' || test.o_seen(:'beta', '{"shown": false}') || ',' || test.o_seen(:'gamma', '{"named": false}') || ',' || test.o_seen(:'delta', '{"refuses": "No solicitation"}') || ',' || test.o_seen(:'eps'), 'ready,held,held,held,ready');
select test.eq('a directory''s page for one shop, with the shop''s name and gmail address, is not the shop''s website; its own site is, and a name the page does not show is dropped',
  test.o_seen(test.o_add('shop', 'Smith Tents', 'smithtents@gmail.com', 'https://sampledirectory.test/biz/smith-tents')) || '|' || test.o_state('Smith Tents') || '|' ||
  test.o_seen(test.o_add('shop', 'The Jones Tents Ltd.', 'jonestents@gmail.com', 'https://www.jones-tents.test/contact', '{"person": "Sam Jones"}'), '{"person": false}') || '|' || coalesce((select person from app.outreach_contact where organization = 'The Jones Tents Ltd.'), 'no name'),
  'held|held|The page is not this business''s own website|ready|no name');
select test.eq('a directory that shows its own address is not the shop either', test.o_seen(test.o_add('shop', 'Joes Print Shop', 'info@torontoshopfinder.test', 'https://torontoshopfinder.test/shops/joes-print-shop')), 'held');
select test.eq('a page that moved to another site is not theirs', test.o_seen(test.o_add('shop', 'Moved Away', 'info@movedaway.test', 'https://movedaway.test'), '{"url": "https://www.facebook.com/movedaway"}') || '|' || test.o_state('Moved Away'), 'held|held|The page is a directory or a social page');
select test.eq('a site whose address carries the name is its own: shortened, accented, hyphened; a town or a trade alone is not',
  (select string_agg(app.outreach_own_site(n, h, s)::text, ',' order by i) from (values (1, 'Jones Print Shop', 'jonesprintshop.ca', true), (2, 'Café Déjà Vue', 'www.cafe-deja-vue.ca', true), (3, 'Toronto Star', 'thestar.com', false),
    (4, 'The Toronto Print Shop Ltd.', 'torontoprintshop.ca', true), (5, 'Markham Cleaning Centre', 'markhambusiness.ca', false), (6, 'Jones Print Shop', 'jonesdirectory.ca', true)) v(i, n, h, s)), 'true,true,true,true,false,false');
update app.outreach_contact set status = 'closed' where kind = 'shop';
update app.outreach_contact set proof_at = '2031-07-07 16:00+00', created_at = '2031-07-07 16:00+00' where status = 'ready';
update app.outreach_contact set created_at = '2031-07-07 16:01+00' where id = :'eps';

-- sending. Tue Jul 8 2031, 11:00 in Toronto
create function test.o_go(p_at timestamptz) returns integer language plpgsql as $$
declare r jsonb := app.outreach_run(p_at); l jsonb; n integer := 0;
begin
  for l in select * from jsonb_array_elements(r -> 'letters') loop
    if app.outreach_queue(jsonb_build_object('id', l ->> 'id', 'unsubscribe_url', 'https://tents.test/u?a=1&t=' || (l ->> 'id'),
      'html', '<p>' || (l ->> 'reason') || '</p>Tent &amp; Co<br>1 Sample Street, Toronto, ON M5V 0A1<a href="https://tents.test/u?a=1&amp;t=' || (l ->> 'id') || '">Unsubscribe</a>',
      'text', (l ->> 'body') || E'\n' || (l ->> 'reason') || E'\nTent & Co\n1 Sample Street,\nToronto, ON M5V 0A1\nhttps://tents.test/u?a=1&t=' || (l ->> 'id'))) then n := n + 1; end if;
  end loop;
  return n;
end $$;
create function test.o_sent(p_at timestamptz) returns void language sql as $$ update app.notification_outbox set status = 'sent', sent_at = p_at where template = 'outreach_letter' and status = 'queued' $$;
create function test.o_box() returns text language sql as $$ select count(*) filter (where status = 'queued') || '/' || count(*) filter (where status = 'sent') from app.notification_outbox where template = 'outreach_letter' $$;
select test.eq('switched off: nothing is made', test.o_go('2031-07-08 15:00+00'), 0);
select test.o_set('{"kind": "press", "enabled": true, "daily_max": 1}');
update app.outreach_kind set enabled_at = '2031-07-08 14:00+00' where kind = 'press';
select test.eq('not on a Sunday, not before ten, not on a holiday', test.o_go('2031-07-06 15:00+00') + test.o_go('2031-07-08 12:00+00') + test.o_go('2031-07-01 15:00+00'), 0);
select test.eq('working days leave out the holidays of Canada and the United States', (select string_agg(app._outreach_day(d)::text, ',' order by o) from unnest('{2031-07-08,2031-07-04,2031-09-01,2031-10-13,2031-11-27,2031-12-26,2031-05-19,2031-05-26,2031-04-11,2031-02-17,2031-03-17}'::date[]) with ordinality x(d, o)), 'true,false,false,false,false,false,false,false,false,false,true');
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "site": "https://tents.test", "address": null}'::jsonb $$;
select test.eq('without our mailing address nothing is sent, though the kind is on', test.o_go('2031-07-08 15:00+00'), 0);
create or replace function app._outreach_brand() returns jsonb language sql stable as $$ select '{"name": "Tent & Co", "legal_name": "Sample Tents Inc.", "site": "https://tents.test", "address": "1 Sample Street, Toronto, ON M5V 0A1"}'::jsonb $$;
select app.outreach_run('2031-07-08 15:00+00') as made \gset
select (:'made'::jsonb #>> '{letters,0,id}') as letter \gset
select test.throws('a letter without its unsubscribe link does not enter the outbox', format($$select app.outreach_queue(jsonb_build_object('id', %L, 'html', 'x', 'text', 'x'))$$, :'letter'), '%unsubscribe link%');
select test.throws('a letter that does not show our mailing address does not enter the outbox', format($$select app.outreach_queue(jsonb_build_object('id', %L, 'html', 'Tent &amp; Co', 'text', 'Tent & Co', 'unsubscribe_url', 'https://tents.test/u'))$$, :'letter'), '%does not show 1 Sample Street%');
select test.eq('a letter that was not handed over is given again, not written twice, and then it is the day''s only one', test.o_go('2031-07-08 15:01+00') || '|' || test.o_go('2031-07-08 15:05+00') || '|' || test.o_box(), '1|0|1/0');
select test.eq('it is marketing, with its unsubscribe link', (select string_agg(format('%s|%s|%s', to_address, category, unsubscribe_url is not null), ';') from app.notification_outbox where template = 'outreach_letter'), 'news@alphanews.test|marketing|t');
select test.ok('the letter holds the line, the article with its source, and no open placeholder', (select body ~ 'because Alpha News lends things' and body ~ 'facts\.test/tents' and body !~ '\{\{' and subject = 'Tents for Alpha News' from app.outreach_message));
select test.o_sent('2031-07-08 15:10+00');
select test.eq('the day''s number is used up', test.o_go('2031-07-08 15:20+00'), 0);
select test.eq('the next day the next one', test.o_go('2031-07-09 15:00+00'), 1);
select test.o_sent('2031-07-09 15:10+00');
select test.eq('no follow-up before a week', test.o_go('2031-07-14 15:00+00'), 0);
-- Epsilon answers before its follow-up
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps0', 'sales@epsilonnews.test', 'hi@tents.test', 'A tent for the weekend', 'Do you have one? Please do not email me offers.', now(), 'waiting');
select test.eq('another person at the company who writes about something else is no answer to the letter', test.o_state('Epsilon News') || '|' || (app.outreach_answer('sales@epsilonnews.test', 'A tent for the weekend') is null), 'sent|true');
delete from app.inbound_mail where message_id = 'o-eps0';
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps1', 'news@epsilonnews.test', 'hi@tents.test', 'Automatic reply: away', 'I am away. Do not email me until Monday.', now(), 'system');
select test.eq('an out of office answer is no answer', test.o_state('Epsilon News'), 'sent');
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-eps', 'writer@epsilonnews.test', 'hi@tents.test', 'RE: Tents for Epsilon News', E'Thank you, can we print it?\n\n________________________________\nFrom: Tent\nSent: Tuesday\nUnsubscribe at any time', now(), 'waiting');
select test.eq('an answer of a colleague counts, and the unsubscribe line of our own letter below it does not', test.o_state('Epsilon News') || '|' || coalesce(app._outreach_stopped('news@epsilonnews.test'), 'may'), 'replied|may');
select test.eq('the engine learns whose it is, what we wrote and that an answer goes out', (select format('%s|%s|%s|%s', a ->> 'role', a ->> 'organization', a #>> '{wrote,subject}', a ->> 'answer') from app.outreach_answer('writer@epsilonnews.test', 'another subject') a), 'growth|Epsilon News|Tents for Epsilon News|true');
select test.o_go('2031-07-15 15:20+00'), test.o_sent('2031-07-15 15:30+00'), test.o_go('2031-07-16 15:20+00'), test.o_go('2031-07-28 15:20+00');
select test.eq('one follow-up to the one who did not answer, then nothing more', (select string_agg(c.organization || m.step, ',' order by m.created_at) from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id), 'Alpha News1,Epsilon News1,Alpha News2');
select test.eq('Growth is asked for more, one wait a day, and other roles are not', (select string_agg(ref, ',') from app.outreach_work('growth', '2031-07-28 15:40+00')) || '|' || (select count(*) from app.outreach_work('sales', '2031-07-28 15:40+00')) || (select count(*) from app.outreach_work('growth', '2031-07-27 15:40+00')), 'outreach:2031-07-28|00');
select test.ok('the agent''s view holds no addresses and no letters', (select t ? 'contacts' and t::text !~ '@' and not t::text ~ 'lend tents' from app.outreach_tool(test.id('staff:o_agent')) t));
insert into app.inbound_mail (message_id, from_address, to_address, subject, body, received_at, status) values ('o-alpha', 'news@alphanews.test', 'hi@tents.test', 'Re: Following up', 'Please remove us from your list.', now(), 'waiting');
select test.eq('asked to stop: on the stop list, closed, and no answer goes out', test.o_state('Alpha News') || '|' || app._outreach_stopped('news@alphanews.test') || '|' || (app.outreach_answer('news@alphanews.test', 'x') ->> 'answer'), 'declined|Asked us to stop, or said no|unsubscribe|false');

-- a complaint stops the kind, and what waits is taken back
select test.o_seen(test.o_add('press', x || ' News', 'news@' || lower(x) || 'news.test', 'https://' || lower(x) || 'news.test')) from unnest(array['Zeta', 'Eta']) x;
update app.outreach_contact set proof_at = '2031-07-29 16:00+00' where status = 'ready';
update app.outreach_kind set daily_max = 5 where kind = 'press';
select test.o_go('2031-07-30 14:30+00');
select test.o_set('{"kind": "press", "enabled": false}');
select test.eq('switched off: the waiting letter is taken back and its business can be written to later', test.o_box() || '|' || (select count(*) from app.outreach_contact where status = 'ready' and kind = 'press'), '0/3|2');
select test.o_set('{"kind": "press", "enabled": true}');
update app.outreach_kind set enabled_at = '2031-07-08 14:00+00' where kind = 'press';
update app.outreach_message set pulled_at = '2031-07-30 14:31+00' where state = 'pulled';
select test.eq('switched on again: it goes', test.o_go('2031-07-30 17:00+00') || '|' || test.o_box(), '1|1/3');
-- the sender already had one that we took back
update app.notification_outbox set status = 'sent', sent_at = '2031-07-30 17:01+00' where template = 'outreach_letter' and status = 'queued';
select m.id as late, m.contact_id as latec from app.outreach_message m where m.state = 'queued' \gset
update app.outreach_contact set status = 'closed' where kind = 'press' and status = 'ready';
update app.outreach_message set state = 'pulled', pulled_at = '2031-07-30 17:01+00' where id = :'late';
update app.outreach_contact set status = 'ready' where id = :'latec';
select test.o_go('2031-07-30 19:30+00') as again \gset
select test.eq('a letter taken back too late counts as sent: nobody gets it twice', :'again' || '|' || (select m.state || '|' || c.status from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where m.id = :'late'), '0|sent|sent');
select test.o_seen(test.o_add('press', x || ' News', 'news@' || lower(x) || 'news.test', 'https://' || lower(x) || 'news.test')) from unnest(array['Theta', 'Iota']) x;
update app.outreach_contact set proof_at = '2031-07-30 16:00+00' where status = 'ready';
select test.o_go('2031-07-31 14:30+00');
insert into app.email_suppression (address, reason) values ('news@epsilonnews.test', 'complaint');
select test.o_go('2031-07-31 15:20+00');
select test.eq('one complaint: the kind is off, nothing waits, its businesses can be written to later and an Admin is told once',
  (select format('%s|%s|%s|%s', k.enabled, test.o_box(), (select count(*) from app.outreach_contact where status = 'ready' and kind = 'press'), (select count(*) from app.todo where source = 'outreach_stopped:press' and done_at is null)) from app.outreach_kind k where kind = 'press'), 'f|0/4|2|1');

-- the last look before a letter leaves. Fri Aug 8 2031
select test.o_read('partner'), test.o_read('shop');
select test.throws('all kinds together: 20 a day at most', $$select test.o_set('{"kind": "partner", "enabled": true, "daily_max": 12}'), test.o_set('{"kind": "shop", "enabled": true, "daily_max": 9}')$$, '%at most 20 letters a day%');
select test.o_set('{"kind": "partner", "enabled": true, "daily_max": 2}');
update app.outreach_kind set enabled_at = '2031-08-01 14:00+00' where kind = 'partner';
update app.outreach_contact set status = 'closed' where status in ('ready', 'sent');
select test.o_seen(test.o_add('partner', x || ' Tents', 'info@' || lower(x) || 'tents.test', 'https://' || lower(x) || 'tents.test')) from unnest(array['Uno', 'Dos', 'Tres', 'Quatro']) x;
update app.outreach_contact set proof_at = '2031-08-07 16:00+00', created_at = '2031-08-07 16:00+00' where status = 'ready';
select test.eq('two that day, as the number says', test.o_go('2031-08-08 15:00+00') + test.o_go('2031-08-08 15:05+00') + test.o_go('2031-08-08 15:10+00'), 2);
select app.outreach_run('2031-08-09 15:00+00');
select test.eq('a letter that still waits does not leave on Saturday', test.o_box(), '0/4');
select test.eq('on Monday they go, two at most', test.o_go('2031-08-11 14:30+00') + test.o_go('2031-08-11 14:31+00') + test.o_go('2031-08-11 14:32+00'), 2);
insert into test.o_known select null, null, app.outreach_name(c.organization), 'Already a lead' from app.outreach_contact c join app.outreach_message m on m.contact_id = c.id where m.state = 'queued' order by m.created_at limit 1;
select app.outreach_run('2031-08-11 14:40+00');
select test.ok('one who became a lead while the letter waited is not written to', (select count(*) = 1 from app.outreach_contact where kind = 'partner' and status = 'held' and reason = 'Already a lead') and (select count(*) = 0 from app.outreach_message m join app.outreach_contact c on c.id = m.contact_id where c.reason = 'Already a lead' and m.state <> 'pulled'));
update app.notification_outbox set status = 'failed', last_error = 'refused' where template = 'outreach_letter' and status = 'queued';
select app.outreach_run('2031-08-11 21:30+00');
select test.ok('a letter that could not be sent is not shown as sent', exists (select 1 from app.outreach_contact where reason = 'The letter was not sent: refused' and status = 'held'));
-- three in a hundred returned, at least two
update app.outreach_contact set status = 'sent' where organization in ('Uno Tents', 'Dos Tents');
insert into app.outreach_message (contact_id, step, subject, body, state, sent_at, created_at) select id, 1, 's', 'b', 'sent', '2031-08-11 15:00+00', '2031-08-11 15:00+00' from app.outreach_contact where organization in ('Uno Tents', 'Dos Tents') on conflict (contact_id, step) do update set state = 'sent', mail_id = null;
select app.email_suppress('info@unotents.test', 'bounce'), app.email_suppress('info@dostents.test', 'bounce');
select app.outreach_run('2031-08-11 21:40+00');
select test.ok('too many returned letters stop the kind', (select not enabled and stopped_reason like '2 of % came back' from app.outreach_kind where kind = 'partner') and test.o_state('Uno Tents') = 'bounced|The email came back');

-- other words
select test.o_read('shop'), test.o_set('{"kind": "shop", "enabled": true, "daily_max": 1}');
select test.o_set(jsonb_build_object('kind', 'shop', 'letter', test.o_words(false) || ' Write to us.'));
select test.eq('other words switch a kind off until the new sample was read', (select enabled || '|' || (seen_at is null) from app.outreach_kind where kind = 'shop'), 'false|true');
update app.outreach_story set good_until = current_date - 1;
select test.throws('a story whose sources are due is not offered', $$select test.o_add('press', 'Kappa News', 'news@kappanews.test', 'https://kappanews.test', '{"story": "tents"}')$$, '%choose one of the stories%');
select test.eq('recording that it was published keeps the address of the article', (app.outreach_save(test.id('staff:o_agent'), jsonb_build_object('id', :'eps', 'outcome', 'published', 'published_url', 'https://epsilonnews.test/tents')) ->> 'ok') || '|' || test.o_state('Epsilon News'), 'true|published|Asked us to stop');
select test.throws('the Sales agent records nothing of a kind that is not its own', format($$select app.outreach_save(test.id('staff:o_sagent'), '{"id": "%s", "outcome": "note", "note": "x"}')$$, :'eps'), '%Not yours%');
select app.outreach_forget('news@epsilonnews.test') as gone \gset
select test.eq('a person asks to be deleted: what we kept goes', :'gone' || '|' || (select count(*) from app.outreach_message where contact_id = :'eps'), '1|0');

-- nobody from outside
select test.eq('no browser role may call or read any of it', (select count(*) from pg_proc p cross join unnest(array['anon', 'authenticated']) r where p.pronamespace = 'app'::regnamespace and p.proname like any (array['outreach\_%', '\_outreach\_%', 'review\_asks%', '\_review\_%']) and has_function_privilege(r, p.oid, 'execute'))
  + (select count(*) from pg_class c cross join unnest(array['anon', 'authenticated']) r where c.relnamespace = 'app'::regnamespace and (c.relname like 'outreach\_%' or c.relname like 'review\_ask%') and c.relkind = 'r' and (has_table_privilege(r, c.oid, 'select') or not c.relrowsecurity)), 0::bigint);
select test.eq('every definer function has a fixed search path', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname like any (array['outreach\_%', '\_outreach\_%', 'review\_asks%', '\_review\_%']) and p.prosecdef and p.proconfig is null and p.proname not in ('_outreach_brand', '_outreach_known', '_outreach_known_name', '_outreach_elsewhere')), 0::bigint);

-- ================================================================ the words of each business pass the same rules
delete from app.outreach_message; delete from app.outreach_contact; delete from app.outreach_kind; delete from app.outreach_story;
\ir ../../outreach/seeds/ajar.sql
create table test.o_seed as select 'ajar' b, k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/boook.sql
insert into test.o_seed select 'boook', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/cleanguys.sql
insert into test.o_seed select 'cleanguys', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/zillions.sql
insert into test.o_seed select 'zillions', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/adrunners.sql
insert into test.o_seed select 'adrunners', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/buyback.sql
insert into test.o_seed select 'buyback', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/tokenrocket.sql
insert into test.o_seed select 'tokenrocket', k.* from app.outreach_kind k; delete from app.outreach_kind where true;
\ir ../../outreach/seeds/piggybank.sql
insert into test.o_seed select 'piggybank', k.* from app.outreach_kind k;
select test.eq('each business has its first letters, all off', (select count(distinct b) || '|' || count(*) filter (where enabled) || '|' || min(n) from (select *, count(*) over (partition by b) n from test.o_seed) x), '8|0|2');
select test.ok('a standalone business names no other company', not exists (select 1 from test.o_seed where b = 'piggybank' and to_jsonb(o_seed) - 'b' <> '{}' and concat_ws(' ', letter, follow_up, who, reply_steps) ~* 'almash|ajar|boook|zillions|cleanguys|adrunners|buyback|tokenrocket'));
select test.ok('the letters name nobody at the company', not exists (select 1 from test.o_seed where concat_ws(' ', letter, follow_up) ~* '\m(founder|owner of (the )?company|my name)\M'));
delete from app.outreach_kind where true; delete from app.outreach_story where true;
