-- seo-earned.sql.tmpl: a page with a click, or 5 showings at place 20 or better, is kept for good.
select test.suite('kit pages people found');
delete from app.gsc_page_totals; delete from app.seo_earned;
insert into app.gsc_page_totals (path, clicks, impressions, position, window_start, window_end) values
  ('/clicked', 1, 1, 70, '2026-12-01', '2026-12-20'), ('/seen', 0, 5, 20, '2026-12-01', '2026-12-20'),
  ('/too-few', 0, 4, 3, '2026-12-01', '2026-12-20'), ('/too-low', 0, 900, 21, '2026-12-01', '2026-12-20'),
  ('/clicked?sort=price', 4, 9, 2, '2026-12-01', '2026-12-20');
select test.eq('only pages people found are kept, never an address with a parameter', app.seo_earned_paths(), array['/clicked', '/seen']);
delete from app.gsc_page_totals;
insert into app.gsc_page_totals (path, clicks, impressions, position, window_start, window_end) values ('/seen', 0, 1, 60, '2026-12-02', '2026-12-21');
select test.eq('a page stays when it is no longer found', app.seo_earned_paths(), array['/clicked', '/seen']);
select test.eq('its best numbers stay', (select (impressions, position)::text from app.seo_earned where path = '/seen'), '(5,20)');
select test.ok('browsers cannot read the list', not (has_function_privilege('anon', 'app.seo_earned_paths()', 'execute') or has_table_privilege('authenticated', 'app.seo_earned', 'select')));
