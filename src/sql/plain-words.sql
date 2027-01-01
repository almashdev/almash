-- Every notice, alert, To do and text the database tests made is read for wording no person would write (REQ-156).
-- Run after the last test file, on the same database, with test-helpers.sql loaded: psql -f node_modules/@almash/kit/src/sql/plain-words.sql
-- It fails on "1 days", "stay(s)", "A extra", "$-4.00", "$2000.00", 2027-01-11, two spaces, a space before a comma or a full stop, null and undefined.
select test.suite('plain words');
create or replace function test.odd_words(p text) returns text language sql immutable as $$
  select substring(regexp_replace(p, 'https?://\S+|\S+@\S+|/[a-z0-9/_?=.-]+|^Website crash.*| Reason: .*', 'x', 'gi') from
    '(?:\m1 (?:more |other |new |open )?(?:days|hours|minutes|months|weeks|nights|stays|guests|messages|friends|leads|orders|jobs|photos|people|points|items|tries|answers|requests|quotes|cards|payments|bottles|To dos|visits|bookings|companies|projects|invoices|entries)\M'
    '|\([a-z]{0,3}s\)|\mA (?:extra|added|approved|open|email|old|invoice|order|agent|enquiry)\M(?! ?s)|\$-\d|\$\d{4,}(?:\.\d\d)?\M|\m20\d\d-\d\d-\d\d\M|\S  +\S|\S ,|[a-z] \.(?: |$)|\mAgents needs\M|\mnull\M|\mundefined\M|\mNaN\M)')
$$;
do $$
declare r record; v_bad text; v_n bigint; v_read integer := 0;
begin
  for r in
    select c.oid::regclass as tab, string_agg(format('coalesce(%I::text, '''')', a.attname), ' || '' | '' || ' order by a.attnum) as words
      from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relkind = 'r' and n.nspname not in ('test', 'pg_catalog', 'information_schema', 'auth', 'storage') and c.relname ~ '^(alert|todo|notice|.*_notice|notification)s?$' and a.attname in ('title', 'body', 'detail', 'text')
     group by c.oid order by 1
  loop
    v_read := v_read + 1;
    execute format('select string_agg(distinct left(w, 160), E''\n      '' order by left(w, 160)), count(*) from (select %s as w from %s) x where test.odd_words(w) is not null', r.words, r.tab) into v_bad, v_n;
    perform test.record('every text in ' || r.tab || ' reads as a person would write it', v_n = 0, E'\n      ' || v_bad);
  end loop;
  perform test.record('there are alerts or To dos to read', v_read > 0, null);
end $$;
