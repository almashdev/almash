-- kit list-sorts (list-sorts.sql.tmpl): each person's sort of each list, theirs only
select test.suite('kit list sorts');
set role service_role;
select app.list_sort_save('p1', 'orders', 'oldest');
select app.list_sort_save('p1', 'orders', 'az');
select app.list_sort_save('p2', 'orders', 'newest');
select test.eq('the last choice counts, for that person', app.list_sorts('p1')::text, '{"orders": "az"}');
select test.eq('nobody has nothing', app.list_sorts('p3')::text, '{}');
select test.throws('an unknown sort', $$select app.list_sort_save('p1', 'orders', 'drop')$$, 'check constraint');
select test.throws('a list name with anything else in it', $$select app.list_sort_save('p1', 'Orders;', 'az')$$, 'check constraint');
select test.throws('written only through its function', $$delete from app.list_sort where person = 'p2'$$, 'permission denied');
reset role;
select app.list_sort_save('p4', 'list-' || n, 'az') from generate_series(1, 305) n;
select test.eq('at most 300 a person', (select count(*)::int from app.list_sort where person = 'p4'), 300);
set role authenticated;
select test.throws('not from a browser role', $$select app.list_sorts('p1')$$, 'permission denied');
reset role;
delete from app.list_sort;
