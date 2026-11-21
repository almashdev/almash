-- 0012: the owner's business cards (the key is sealed and never listed) and staff digest choices.
select test.suite('14 cards and notification choices');
select test.mk_staff('cardowner', true);
select test.mk_staff('cardstaff');
select test.eq('the three brand cards are seeded', (select count(*) from hub.business_card where slug in ('piggybank', 'tokenrocket', 'carmacars')), 3::bigint);
select test.throws('a non-owner cannot list the cards', format($$select app.card_list(%L)$$, test.id('staff:cardstaff')), 'owner');
select test.eq('the owner lists them with no key set', (select count(*) from jsonb_array_elements(app.card_list(test.id('staff:cardowner'))) c where (c ->> 'has_key')::boolean), 0::bigint);
select app.card_save(test.id('staff:cardowner'), 'carmacars', 'CarmaCars', 'bearer', 'https://carmacars.ca/internal/v1/summary', '\x0102030405'::bytea);
select test.ok('after saving, the list says a key is set and never carries it', (select bool_and((c ->> 'has_key')::boolean and not (c ? 'secret_enc')) from jsonb_array_elements(app.card_list(test.id('staff:cardowner'))) c where c ->> 'slug' = 'carmacars'));
select app.card_save(test.id('staff:cardowner'), 'carmacars', 'CarmaCars', 'bearer', 'https://carmacars.ca/internal/v1/summary', null);
select test.ok('saving without a key keeps the key', (select secret_enc is not null from hub.business_card where slug = 'carmacars'));
select test.throws('an address must be https', format($$select app.card_save(%L, 'carmacars', 'CarmaCars', 'bearer', 'http://carmacars.ca/x', null)$$, test.id('staff:cardowner')), 'check');
select test.ok('the key never reaches the audit log', not exists (select 1 from hub.audit_log where target_kind = 'business_card' and detail::text like '%0102030405%' or detail::text like '%AQIDBAU%'));

select test.eq('digests are on by default', app.notify_get(test.id('staff:cardstaff')) ->> 'digest_morning', 'true');
select app.notify_set(test.id('staff:cardstaff'), '{"digest_morning":false,"digest_eod":true}');
select test.eq('a choice is kept', app.notify_get(test.id('staff:cardstaff')) ->> 'digest_morning', 'false');
select test.throws('a stranger cannot save choices', $$select app.notify_set(gen_random_uuid(), '{}')$$, 'access');
