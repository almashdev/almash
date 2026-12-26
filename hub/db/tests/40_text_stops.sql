-- 40: the numbers on STOP go to every business on the shared line (0042, REQ-132).
select test.suite('40 text stops');
select test.mk_business('stopa'); select test.mk_business('stopb');
update hub.setting set value = value || '["stopb"]' where key = 'comms.off_line';
create function pg_temp.due(p_after interval default '0') returns boolean language sql as $$ select app.text_stops_due(now() + p_after) -> 'businesses' ? 'stopa' $$;
create function pg_temp.done(p_error text default null, p_after interval default '0') returns void language sql as $$ select app.text_stops_done('stopa', app.text_stops_due() ->> 'hash', p_error, now() + p_after) $$;
insert into hub.phone_thread (e164, line_id, marketing_opt_out_at) select x.n, (select id from hub.comms_line limit 1), x.at from (values ('+15550100181', now()), ('+15550100182', null)) x(n, at);

select test.eq('only the number on STOP is in the list', (app.text_stops_due() -> 'numbers' ? '+15550100181')::text || (app.text_stops_due() -> 'numbers' ? '+15550100182'), 'truefalse');
select test.ok('a business that is not on the line never gets it', not app.text_stops_due() -> 'businesses' ? 'stopb');
select test.eq('a business that never had it is due', pg_temp.due(), true);
select pg_temp.done();
select test.eq('taken: not again', pg_temp.due(), false);
select test.eq('but every hour', pg_temp.due('61 minutes'), true);
update hub.phone_thread set marketing_opt_out_at = now() where e164 = '+15550100182';
select test.eq('a new STOP goes at once', pg_temp.due(), true);
select pg_temp.done('The business could not be reached.');
select test.eq('refused: tried again after ten minutes, not before', pg_temp.due('9 minutes')::text || pg_temp.due('10 minutes'), 'falsetrue');
select pg_temp.done();
update hub.phone_thread set marketing_opt_out_at = null where e164 = '+15550100181';
select test.eq('and so does a START', pg_temp.due()::text || (app.text_stops_due() -> 'numbers' ? '+15550100181'), 'truefalse');

create function pg_temp.alert() returns boolean language sql as $$ select exists (select 1 from hub.alert where business = 'stopa' and ext_id = 'hub:text-stops' and cleared_at is null) $$;
select pg_temp.done('http_503', '5 hours');
select test.eq('five hours without it: no alert yet', pg_temp.alert(), false);
select pg_temp.done('http_503', '6 hours');
select test.eq('six hours: an alert', pg_temp.alert(), true);
select pg_temp.done(null, '7 hours');
select test.eq('taken again: it closes', pg_temp.alert(), false);
select pg_temp.done();
