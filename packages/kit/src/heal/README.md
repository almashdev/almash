# heal: the site fixes its own problems

`sql/self-heal.sql.tmpl` is the engine, `tickWithHeal` the minute tick around it, `heal/ui` the page for Admins.

A scheduled job that failed stays a problem until that job's next good run, also when that is a day or a week away. A failed job that was taken out of the plan is forgotten: the tick sends the names of all its jobs as the first row, `{ plan }`.

## A business that installed it before kit 0.123.0

Until then a failed job left the list after two hours, before it ever ran again. Two steps, in one release.

1. One migration, with `patch-fn.sql.tmpl` in front:

   ```sql
   -- a failed job stays visible until its next good run
   select pg_temp.patch_fn('app.heal_signals(timestamptz)'::regprocedure, $o$where not t.ok and t.at > p_now - interval '2 hours' and t.job <> 'heal'$o$, $n$where not t.ok and t.job <> 'heal'$n$);
   -- and one that is no longer in the plan is forgotten
   select pg_temp.patch_fn('app.heal_tick_report(jsonb,timestamptz)'::regprocedure, $o$    continue when coalesce(r ->> 'name', '')$o$, $n$    if jsonb_typeof(r -> 'plan') = 'array' and r -> 'plan' <> '[]' then delete from app.heal_tick_run t where not t.ok and not (r -> 'plan' ? t.job); end if;
       continue when coalesce(r ->> 'name', '')$n$);
   -- failures from before the longest pace (a week) belong to jobs that are gone: no alarm about them on the first run
   delete from app.heal_tick_run where not ok and at < now() - interval '8 days';
   ```

   Where the tables are in schema `pb` and the signals function is `app._heal_signals`: write `app._heal_signals(timestamptz)` in the first patch, and `pb.heal_tick_run` in the second patch and in the last line. The old texts are the same.

2. The tick gives `tickWithHeal` the full list of jobs as its last argument, and sends the plan first:

   ```ts
   await tickWithHeal(jobs, { report, heal }, now, offset, '<slug>', JOBS);
   // report:
   (r, plan) => rpc<string[]>('heal_tick_report', { p: [{ plan }, ...r.map((x) => ({ name: x.name, ok: x.ok, error: x.error }))] })
   ```

   Always `JOBS`, the whole list, also where the tick route can run only one job (`?job=`): `jobs` is then that one job, and as a plan it would forget the failures of all the others. Without the last argument no plan is sent and nothing is forgotten.

## A daily job that lost its minute (kit 0.139.0)

A job of more than an hour, or with a set time, runs on one minute a day. When that minute falls in a slow tick, the next tick runs it. For a minute that falls inside a release, give the hook `lastTick`, from a small function of the business:

```sql
create function app.heal_last_tick() returns timestamptz language sql stable security definer set search_path = app, pg_temp as $$ select max(at) from app.heal_tick_run $$;
revoke all on function app.heal_last_tick() from public, anon, authenticated; grant execute on function app.heal_last_tick() to service_role;
```

```ts
tickWithHeal(jobs, { report, heal, lastTick: () => rpc<string | null>('heal_last_tick') }, now, offset, '<slug>', JOBS);
```

It is asked once, by the first tick after a start. Nothing older than three hours is caught up.

   A business with its own tick code puts `{ plan: JOBS.map((j) => j.name) }` in front of its rows in the same way. Without this step a job that failed and was then taken out stays on the list.
