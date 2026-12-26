-- what a brand writes before supplier-leads.sql.tmpl: which item a page shows
create function app.biz_about(p_about text) returns table (business_id uuid, item_id uuid, item text) language sql stable security definer set search_path = app, pg_temp as $$
  select case when p_about = '/item/own' then null else '00000000-0000-4000-8000-0000000000b1'::uuid end, md5(p_about)::uuid, 'Boat at ' || p_about where p_about like '/item/%' $$;
-- the account that runs the fixture business
create function app.biz_own(p_business uuid, p_account uuid) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select p_account = '00000000-0000-4000-8000-000000000540'::uuid $$;
