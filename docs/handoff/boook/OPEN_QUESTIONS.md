# Boook open questions

Only decisions that block building. Each has a default; work proceeds on the default until the owner answers. Answers go into settings, never into code constants.

| # | Question | Blocks | Default if no answer |
|---|---|---|---|
| 1 | Business model: Boook manages other owners' properties, lists its own, or both? | R1 data model, R4 | Both. Every property has an owner record (Boook itself or a property owner); management fee per property is a setting; the owner portal arrives in R4. |
| 2 | Launch cities and stay types? | R1 SEO pages | Only the cities where the existing repo has properties; short stays and monthly stays both on. City pages appear only where real properties exist. |
| 3 | Taxes per city? | R2 | HST on, plus each launch city's municipal accommodation tax as a per-city setting filled from the city's published rate (source link kept beside it). |
| 4 | Which properties are also on Airbnb or VRBO? | R2 | Assume any may be: two-way iCal sync on for every property with a feed; no channel manager API until R5. |
| 5 | Damage deposit and guest ID rules? | R2, R3 | Refundable card hold per property (setting), placed before check-in, released after the crew's check-out photos are reviewed; guest ID required for every stay before access details are released. |
