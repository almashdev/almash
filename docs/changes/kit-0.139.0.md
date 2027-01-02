# Kit 0.139.0: a daily job that lost its minute still runs that day (REQ-112)

Found on Boook, Jan 2 2027: two daily jobs had last run 34 hours ago. One minute fell just after a release, the other
behind a slow tick. The minute plan keeps no memory, so each waited for the next day, and nothing raised an alert.

- `platform/tick`: `missed` finds the jobs of more than an hour, or with a set time, whose minute passed since the last
  tick. `tickWithHeal` runs them with the next tick, once. Nothing older than three hours.
- `heal`: the hook `lastTick` (see its README) covers a minute that fell inside a release. Without it a brand gets the
  first half with the new version alone.
- Brands: every brand takes it at its next version. Boook is first, with the hook.
