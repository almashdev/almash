-- 0040_hub_reads: the hub reads the search figures, and the site shows the shared phone line (REQ-038). See docs/changes/site-0040.md.
-- the read still runs through the door as the person who asks: their role decides, as on the page itself
insert into app.hub_door_allow (call, name, area, label, path) values
  ('staff_read', 'seo', 'content', 'SEO', '/staff/seo')
on conflict do nothing;

-- only where nobody typed a number yet
update app.setting set value = '"+1 647-575-3377"' where key = 'contact_phone' and coalesce(value #>> '{}', '') = '';

update app.schema_marker set version = 40, applied_at = now();
