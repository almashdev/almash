-- kit supplier-quotes: who sees it, the best price of each kind, what is confirmed, what is missing, and the business's own suppliers.
select test.suite('kit supplier-quotes');
create function pg_temp.refused(p_sql text) returns text language plpgsql as $$ begin execute p_sql; return 'it worked'; exception when others then return sqlerrm; end $$;
insert into app.staff (id, name, email, role) values ('00000000-0000-4000-8000-000000570001', 'Olly Ops', 'olly-sq@example.test', 'ops');
insert into app.fx_printer (id, name, email) values ('00000000-0000-4000-8000-000000570011', 'Birch Press', 'birch@example.test'), ('00000000-0000-4000-8000-000000570012', 'Cedar Press', 'cedar@example.test');
create function pg_temp.d(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.sourcing_door(p_name, p, '00000000-0000-4000-8000-000000570001', 'ops') $$;
create function pg_temp.item(p_title text) returns jsonb language sql as $$ select x from jsonb_array_elements(pg_temp.d('sourcing') -> 'items') x where x ->> 'title' = p_title $$;
create function pg_temp.q(p_item text, p_supplier text, p jsonb) returns text language sql as $$ select pg_temp.d('sourcing_quote_save', jsonb_build_object('item_id', pg_temp.item(p_item) ->> 'id', 'supplier', p_supplier) || p) ->> 'id' $$;
create function pg_temp.ok(p_id text) returns void language sql as $$ select pg_temp.d('sourcing_quote_confirm', (select jsonb_build_object('id', id, 'unit_price', unit_price, 'currency', currency, 'price_terms', price_terms, 'moq', moq) from app.sourcing_quote where id = p_id::uuid)) $$;
create function pg_temp.best(p_item text) returns text language sql as $$ select coalesce(string_agg(q ->> 'supplier', ',' order by q ->> 'supplier'), '') from jsonb_array_elements(pg_temp.item(p_item) -> 'quotes') q where (q ->> 'best')::boolean $$;

set role service_role;
select test.ok('a role without access gets nothing', pg_temp.refused($q$ select app.sourcing_door('sourcing', '{}', null, 'sales') $q$) like 'You do not have access%');
select test.ok('no role gets nothing', pg_temp.refused($q$ select app.sourcing_door('sourcing', '{}', null, null) $q$) like 'You do not have access%');
reset role;
select test.ok('a browser role cannot call it', not has_function_privilege('anon', 'app.sourcing_door(text, jsonb, uuid, text)', 'execute') and not has_table_privilege('authenticated', 'app.sourcing_quote', 'select'));

select test.eq('the business''s own suppliers are in the list', (select string_agg(x ->> 'name', ',') from jsonb_array_elements(pg_temp.d('sourcing') -> 'suppliers') x), 'Birch Press,Cedar Press');
select pg_temp.d('sourcing_item_save', '{"title":"Blank hoodies","quantity":"200"}');
select test.ok('what we want needs a price first', (pg_temp.item('Blank hoodies') ->> 'needs_quote')::boolean);
select test.ok('the same open one is refused', pg_temp.refused($q$ select pg_temp.d('sourcing_item_save', '{"title":"blank hoodies "}') $q$) like 'There is an open one%');
create temp table s (k text primary key, v text);
insert into s values ('a', pg_temp.q('Blank hoodies', 'Alpha Supply', '{"unit_price":"9.5","currency":"cad","price_terms":"exw","moq":"100"}')), ('b', pg_temp.q('Blank hoodies', 'Beta Supply', '{"unit_price":"8.25","currency":"CAD","price_terms":"exw","moq":"500"}')),
  ('c', pg_temp.q('Blank hoodies', 'Gamma Supply', '{"unit_price":"10","currency":"CAD","price_terms":"ddp"}')), ('d', pg_temp.q('Blank hoodies', 'Delta Supply', '{"unit_price":"7","currency":"USD","price_terms":"exw"}'));
select test.eq('nothing is best before a person confirms', pg_temp.best('Blank hoodies'), '');
select pg_temp.ok(v) from s;
select test.eq('best: per currency and terms, and never one whose smallest order is above what we want', pg_temp.best('Blank hoodies'), 'Alpha Supply,Delta Supply,Gamma Supply');
select pg_temp.d('sourcing_item_save', jsonb_build_object('id', pg_temp.item('Blank hoodies') ->> 'id', 'quantity', 600));
select test.eq('we want more: the lower price counts', pg_temp.best('Blank hoodies'), 'Beta Supply,Delta Supply,Gamma Supply');
select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'b'), 'valid_until', current_date - 2));
select test.eq('a price that ended is not best', pg_temp.best('Blank hoodies'), 'Alpha Supply,Delta Supply,Gamma Supply');
select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'a'), 'notes', 'Ships from Montreal'));
select test.ok('a note keeps the confirmation', (select verified_at is not null from app.sourcing_quote where id = (select v::uuid from s where k = 'a')));
select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'a'), 'unit_price', '9.75'));
select test.ok('a new price takes it away', (select verified_at is null and verified_by is null from app.sourcing_quote where id = (select v::uuid from s where k = 'a')));
select test.eq('a price changed meanwhile is not confirmed', pg_temp.refused($q$ select pg_temp.d('sourcing_quote_confirm', jsonb_build_object('id', (select v from s where k = 'a'), 'unit_price', 9.5, 'currency', 'CAD', 'price_terms', 'exw', 'moq', 100)) $q$), 'The quote changed. Look at it again.');
select test.eq('the same quote twice is refused', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'Delta Supply', '{"unit_price":"7.00","currency":"USD","price_terms":"exw"}') $q$), 'That quote is already in the list.');

-- the business's own supplier: a row with the first quote, once
insert into s values ('e', pg_temp.q('Blank hoodies', '', '{"ref":"00000000-0000-4000-8000-000000570011","kind":"printer","asked":["unit_price"]}'));
select test.eq('waiting for a price is a row of its own', (select unit_price is null and asked = '{unit_price}' from app.sourcing_quote where id = (select v::uuid from s where k = 'e')), true);
select test.eq('the price fills the row that waits', pg_temp.q('Blank hoodies', '', '{"ref":"00000000-0000-4000-8000-000000570011","kind":"printer","unit_price":"11","currency":"CAD","card":"yes"}'), (select v from s where k = 'e'));
select test.eq('one row for our own supplier', (select count(*) from app.sourcing_supplier where ref = '00000000-0000-4000-8000-000000570011' and card = 'yes'), 1::bigint);
select pg_temp.q('Blank hoodies', '', '{"ref":"00000000-0000-4000-8000-000000570011","kind":"printer","unit_price":"12","currency":"CAD","card":"not_asked"}');
select test.eq('not asked never wipes an answer', (select card from app.sourcing_supplier where ref = '00000000-0000-4000-8000-000000570011'), 'yes');
select pg_temp.d('sourcing_supplier_save', '{"name":"cedar press","kind":"printer"}'); select pg_temp.d('sourcing_supplier_save', '{"ref":"00000000-0000-4000-8000-000000570012","kind":"printer"}');
select test.eq('one typed by hand becomes the one on file', (select count(*) from app.sourcing_supplier where kind = 'printer' and lower(name) = 'cedar press' and ref is not null), 1::bigint);
select test.ok('a supplier that is not ours is refused', pg_temp.refused($q$ select pg_temp.d('sourcing_supplier_save', '{"ref":"00000000-0000-4000-8000-000000579999","kind":"printer"}') $q$) = 'That supplier was not found.');

-- a piece of work for something of ours
select pg_temp.d('sourcing_item_save', '{"title":"Paint the shop","work":true,"about_kind":"shop","about_ref":"00000000-0000-4000-8000-000000570011"}');
select test.eq('it says what it is for', pg_temp.item('Paint the shop') #>> '{about,label}', 'Shop Birch Press');
select test.ok('for something that is not there it is refused', pg_temp.refused($q$ select pg_temp.d('sourcing_item_save', '{"title":"X y","about_kind":"shop","about_ref":"00000000-0000-4000-8000-000000579999"}') $q$) like 'What this is for%');
select pg_temp.ok(pg_temp.q('Paint the shop', 'Alpha Supply', '{"unit_price":"900","currency":"CAD","price_terms":"exw","moq":"4"}'));
select test.eq('work has one price, everything in it', (select q ->> 'price_terms' || coalesce(q ->> 'moq', '') from jsonb_array_elements(pg_temp.item('Paint the shop') -> 'quotes') q), 'all_in');
select test.eq('and is best', pg_temp.best('Paint the shop'), 'Alpha Supply');

-- what was confirmed, what was there, and who changed it meanwhile
select test.ok('a product with quotes does not become work', pg_temp.refused($q$ select pg_temp.d('sourcing_item_save', jsonb_build_object('id', pg_temp.item('Blank hoodies') ->> 'id', 'work', true)) $q$) like 'It has quotes%');
insert into s values ('f', pg_temp.q('Blank hoodies', 'Echo Supply', '{"asked":["unit_price"],"notes":"Ask Pat","lead_time":"5 days","source_text":"We answer Monday"}'));
select pg_temp.q('Blank hoodies', 'Echo Supply', '{"unit_price":"13","currency":"CAD","notes":"","lead_time":"","source_text":"CAD 13 each"}');
select test.eq('a price that arrives keeps what the waiting row said, and its first message', (select notes || lead_time || (earlier #>> '{0,source_text}') || source_text from app.sourcing_quote where id = (select v::uuid from s where k = 'f')), 'Ask Pat5 daysWe answer MondayCAD 13 each');
select pg_temp.ok((select v from s where k = 'f')); select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'f'), 'source_text', 'Another message'));
select test.ok('another message takes the confirmation away', (select verified_at is null and jsonb_array_length(earlier) = 2 from app.sourcing_quote where id = (select v::uuid from s where k = 'f')));
select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'f'), 'valid_until', current_date + 5)); select pg_temp.ok((select v from s where k = 'f'));
select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'f'), 'valid_until', current_date + 50));
select test.ok('so does a later last day', (select verified_at is null from app.sourcing_quote where id = (select v::uuid from s where k = 'f')));
select test.ok('a form opened before a change is refused', pg_temp.refused($q$ select pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'f'), 'rev', '1', 'notes', 'x')) $q$) like 'Somebody changed it%');
select test.ok('the version on the page is accepted', (pg_temp.d('sourcing_quote_save', jsonb_build_object('id', (select v from s where k = 'f'), 'rev', (select q ->> 'rev' from jsonb_array_elements(pg_temp.item('Blank hoodies') -> 'quotes') q where q ->> 'id' = (select v from s where k = 'f')), 'notes', 'x')) ->> 'ok')::boolean);
insert into app.fx_printer (id, name) values ('00000000-0000-4000-8000-000000570013', 'Dogwood Press'); select pg_temp.q('Blank hoodies', 'dogwood press', '{"kind":"printer","unit_price":"14","currency":"CAD"}');
select test.eq('our own supplier typed by hand is ours, once', (select count(*) from jsonb_array_elements(pg_temp.d('sourcing') -> 'suppliers') x where x ->> 'name' ilike 'dogwood press' and x ->> 'ref' is not null), 1::bigint);

-- wrong input, in plain words
select test.ok('no price and not asked', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'New One', '{}') $q$) like 'Give the price%');
select test.eq('a refused quote leaves no supplier behind', (select count(*) from app.sourcing_supplier where name = 'New One'), 0::bigint);
select test.eq('a price of zero', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'New One', '{"unit_price":"0","currency":"CAD"}') $q$), 'The price is above zero.');
select test.eq('a price that is not a number', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'New One', '{"unit_price":"nine","currency":"CAD"}') $q$), 'The price is a number.');
select test.eq('no currency', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'New One', '{"unit_price":"9"}') $q$), 'Choose the currency the supplier quoted in.');
select test.eq('a link that runs code', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'New One', '{"unit_price":"9","currency":"CAD","link":"javascript:alert(1)"}') $q$), 'The link starts with https://');
select test.eq('a day in the future', pg_temp.refused(format($q$ select pg_temp.q('Blank hoodies', 'New One', '{"unit_price":"9","currency":"CAD","quoted_on":"%s"}') $q$, current_date + 3)), 'The day of the quote is in the future.');
select test.eq('setting aside says why', pg_temp.refused($q$ select pg_temp.d('sourcing_quote_aside', jsonb_build_object('id', (select v from s where k = 'c'))) $q$), 'Say why it is set aside.');
select pg_temp.d('sourcing_quote_aside', jsonb_build_object('id', (select v from s where k = 'c'), 'why', 'Out of business'));
select test.eq('it leaves the list and stays on file', (select count(*) from app.sourcing_quote where id = (select v::uuid from s where k = 'c') and set_aside_why = 'Out of business'), 1::bigint);
select pg_temp.d('sourcing_item_save', jsonb_build_object('id', pg_temp.item('Blank hoodies') ->> 'id', 'closed', true));
select test.ok('a closed one takes no quote', pg_temp.refused($q$ select pg_temp.q('Blank hoodies', 'Alpha Supply', '{"unit_price":"1","currency":"CAD"}') $q$) like '%is closed%');
select test.ok('its name is free again', (pg_temp.d('sourcing_item_save', '{"title":"Blank hoodies"}') ->> 'ok')::boolean);
select test.ok('row level security on every table', (select bool_and(relrowsecurity) from pg_class where relname in ('sourcing_item', 'sourcing_supplier', 'sourcing_quote')));
