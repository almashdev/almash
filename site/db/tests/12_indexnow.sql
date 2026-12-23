-- IndexNow (migration 0027, REQ-109): a page is announced once, and again only when it changed.
select test.suite('12 indexnow');
select '[{"path":"/","lastmod":null},{"path":"/notes/a","lastmod":"2026-12-01T00:00:00Z"}]'::jsonb as pages \gset
select test.ok('the site has a public key of its own', app.indexnow_key() ~ '^[0-9a-f]{64}$');
select test.eq('new pages are due', app.indexnow_due(:'pages'), array['/', '/notes/a']);
select app.indexnow_sent(:'pages', array['/', '/notes/a']);
select test.eq('an announced page is not sent again', app.indexnow_due(:'pages'), '{}'::text[]);
select test.eq('a changed page is', app.indexnow_due('[{"path":"/","lastmod":null},{"path":"/notes/a","lastmod":"2026-12-05T00:00:00Z"}]'), array['/notes/a']);
