# Kit 0.124.0: repairs come back by themselves, failures of a day, a plan ends with its month (REQ-158)

`sql/heal-back-on.sql.tmpl`, one migration for each business that has `self-heal` and To dos:

1. **A repair comes back.** A repair that failed four times in a row switches itself off. It stayed off for good and its To do waited for an Admin. It now comes back after seven days and the To do closes. One more failure switches it off again. What an Admin switched off stays off. Switching it on by hand closes the To do too.
2. **Failures of 24 hours.** `app.heal_tick_run.fails_24h` was cleared only when a job had not run for a day, so a job of every minute kept every failure it ever had. They are now counted by the hour in `app.heal_tick_fail`.
3. **A plan ends with its month.** "Approve the social plan for December" closes when December is over.
4. **A later build settles an older one.** After a return to the previous build a To do asks a person to look at the new build. It closes when a later build has run for a day.

A business's steps: `pg_temp.patch_fn` (`sql/patch-fn.sql.tmpl`) first, then the file as it is (PiggyBank writes its own schema). It has no placeholder. Its tests: `sql/tests/66_heal_back_on.sql`. A business whose tests pin what the server role may call adds `heal_tidy`, `heal_tick_count` and `heal_on_again`.

Agent instructions: none
Guide: none, no screen changes
What's new: none here, each business writes its own line
Deck: none, shared code
