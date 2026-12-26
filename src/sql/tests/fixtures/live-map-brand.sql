-- What a brand writes for the Live map: its leads and orders as pins (here leads, from the kit's own app.lead).
create function app.live_map_pins(p_from timestamptz) returns table (id text, kind text, at timestamptz, level text, visitor text, title text, href text, source text, lat double precision, lng double precision, city text, region text, country text)
language sql stable security definer set search_path = app, pg_temp as $$
  select l.id::text, 'lead', l.created_at, 'hot', l.visitor, 'A question', '/staff/leads/' || l.id, null, null::double precision, null::double precision, null, null, null from app.lead l where l.created_at >= p_from $$;
