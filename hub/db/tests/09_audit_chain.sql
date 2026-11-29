-- 09 (last: it breaks the chain on purpose): the hash chain of the audit log (6.6 Done when, 10.7).
select test.suite('09 audit chain');

select test.ok('the log has rows from the earlier suites', (select count(*) from hub.audit_log) > 50);
select test.eq('select app.audit_chain_ok() is true', app.audit_chain_ok(), true);
select test.eq('rows link: each prev_hash is the hash before it',
  (select count(*) from (select prev_hash, lag(hash) over (order by id) as before, id from hub.audit_log) x where x.before is not null and x.prev_hash <> x.before), 0::bigint);

-- changing one old row by hand as postgres (bypassing the append-only trigger) makes it false
set session_replication_role = replica;
update hub.audit_log set detail = detail || '{"tampered": true}' where id = (select min(id) + 5 from hub.audit_log);
set session_replication_role = origin;
select test.eq('after a hand edit of an old row the chain check is false', app.audit_chain_ok(), false);
