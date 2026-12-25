-- brand links (migration 0031): a company page links only to an address that is ours and open.
select test.suite('14 brand links');
select test.eq('the companies that link out, and where', (select jsonb_object_agg(b ->> 'id', b ->> 'url') from jsonb_array_elements(app.brands_public()) b where b ->> 'url' is not null),
  '{"cleanguys": "https://cleanguys.ca", "zillions": "https://zillions.ink", "almash-auto": "https://almashauto.ca", "ajar": "https://ajar.rent"}'::jsonb);
select test.ok('an address that is not ours may not call the relay', not app.relay_origins() ? 'https://adrunners.ca' and app.relay_origins() ? 'https://zillions.ink');
