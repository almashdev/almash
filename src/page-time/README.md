# page-time: which staff pages open slowly (REQ-150)

`watchPages({ save })` times every page under `/staff` and `/admin` in the server itself. No page changes. It keeps the route's pattern (`/staff/leads/[id]`) and the milliseconds: no person, no record number, no search. The times are written once a minute in one call.

`sql/slow-pages.sql.tmpl` keeps them seven days. Its job looks once at the day before and makes one To do with the three slowest pages. While that To do is open it gets the new words: there is never a second one.

- A page is slow when a quarter of its openings took longer than the limit (4 seconds), with at least 5 openings. One cold start does not count.
- Not counted: pages the browser fetches ahead of a press, forms, files, redirects and refusals. Somebody who left counts once they had waited 4 seconds.
- It is the time of our server until the last part of the page was sent. The way to the phone is not in it.

## A business adds it

1. Migration: `sql/slow-pages.sql.tmpl` with `{{TIMEZONE}}` filled. Two settings, `slow_page_seconds` (4) and `slow_page_openings` (5), on the existing settings screen, and the rule that reads them:

   ```sql
   create or replace function app._slow_pages_rule() returns table (limit_ms integer, openings integer)
   language sql stable set search_path = app, pg_temp as $$ select (app.setting_num('slow_page_seconds', 4) * 1000)::integer, app.setting_num('slow_page_openings', 5)::integer $$;
   ```

2. Same migration: `app._slow_pages_todo(p_title)` again with the business's own To do function, for the role Admin, with the source `slow_pages` and the address of Admin > Self-healing (or Site health).
3. `src/instrumentation.ts`, in `register()`, before any early return that is about the tick:

   ```ts
   if (process.env.NEXT_RUNTIME === 'nodejs') {
     const { watchPages } = await import('@almash/kit/page-time');
     watchPages({ save: async (rows) => (await import('@/lib/db/repo')).rpc('page_time_add', { p: rows }) });
   }
   ```

4. The tick: `{ name: 'slow_pages', every: 60, run: () => rpc('slow_pages_tick') }`.
5. The lists a business pins (functions the server may call, generated types): `page_time_add` and `slow_pages_tick`.
