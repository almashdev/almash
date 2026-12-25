# Kit 0.70.3: self-healing clears old limits again (REQ-116)

`app.heal_run_action`, action `purge_expired`, named a column that `app.rate_limit_hits` does not have, so it failed each time it ran. No page showed it. It now removes a count when its own window is over, so a limit that still counts is never lifted.

The package installs no SQL by itself. Every brand with the self-heal tables needs one migration of its own, in its next release:

```sql
-- the pg_temp.patch_fn block of the kit's patch-fn.sql.tmpl goes first
select pg_temp.patch_fn('app.heal_run_action(text, jsonb, app.heal_incident, timestamptz)'::regprocedure,
  $o$where at < p_now - interval '1 day'$o$, $n$where window_start + window_length < p_now$n$);
```

Then the brand's usual schema marker line. The template and its database test are fixed in the kit.
