-- 0031 brand links: almash.ca links only to addresses that are ours and open (REQ-059, REQ-058).
-- Zillions lives on zillions.ink. AdRunners, BuyBack Program and TokenRocket have no address of their own that opens yet: their pages show no
-- outside link, and their old addresses may no longer call the relay (app.relay_origins reads this column). When a brand opens on its own
-- address, a new migration fills its url. Almash Auto is no longer an active business: its page says what it became.
update app.brand set url = 'https://zillions.ink' where id = 'zillions';
update app.brand set url = null where id in ('adrunners', 'buyback', 'tokenrocket');
update app.brand set summary = 'A private Mercedes rental fleet that became CarmaCars.',
  description = 'Almash Auto started in 2022 from a real interest in premium vehicles, with a private Mercedes rental fleet. It grew into a full car rental company with its own brand: Almash Auto is now CarmaCars.'
  where id = 'almash-auto';
update app.schema_marker set version = 31, applied_at = now();
