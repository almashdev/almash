-- kit: the one order of a feed (REQ-129). Ajar and Boook both call these two functions.
select test.suite('kit feed order');
create temp table fo (id text, kind text, seller text, km float8, priced boolean, photo boolean);
insert into fo values ('near', 'boat', 'a', 5, true, true), ('near-2', 'boat', 'a', 5, true, true), ('other', 'boat', 'b', 7, true, true), ('no-price', 'boat', 'c', 5, false, true), ('no-photo', 'boat', 'd', 6, true, false),
  ('stay', 'stay', 'e', 14, true, true), ('far', 'stay', 'f', 80, true, true);
create function pg_temp.fo() returns text language sql as $$
  with t as (select *, row_number() over (partition by seller order by id) as turn from fo), s as (select *, app.feed_score(km, turn, priced, photo) as score from t),
    n as (select *, app.feed_step(score, row_number() over (partition by kind order by score, id)) as step from s), k as (select *, row_number() over (partition by step, kind order by score, id) as nth from n)
  select string_agg(id, ' > ' order by step, nth, score, id) from k $$;
select test.eq('nearest first, sellers and kinds in turn, no price and no photo later, far last', pg_temp.fo(), 'near > stay > other > near-2 > no-price > no-photo > far');
insert into fo select 'car-' || lpad(g::text, 2, '0'), 'car', 'fleet-' || g, 1, true, true from generate_series(1, 30) g;
select test.ok('thirty cars in one town leave room: a stay 80 km away is not behind them all', strpos(pg_temp.fo(), 'far') < strpos(pg_temp.fo(), 'car-25'));
select test.eq('an unknown distance counts as 60 km', app.feed_score(null, 1, true, true), 50::float8);
