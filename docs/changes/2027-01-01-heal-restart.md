# The repair program no longer makes a website stand still (REQ-049, REQ-112)

- What happened: on Jan 1 at 19:17Z ajar.rent answered nothing for about three minutes. No release was going on. The heal agent restarts a website when a crawler met three unanswered pages in ten minutes. It did so by stopping the running website, although it answered again by then. The fresh container reported "starting" for its first minute, which counted as a fault of its own and asked for the next restart.
- New: a website that still answers is replaced without a gap. The same version starts beside the old container and takes over when it is ready, after our own first visit. Only a website that answers nothing is stopped and started.
- "Starting" is no longer a fault. A container that stays ill becomes "unhealthy" within a minute, and that still is.
- Nothing is restarted while a release is going on.
- The job `errors-check` lists what the repair program did on the server in the last three days, with the times.
- Test: `infra/tests/heal-restart.test.sh`. Every business on the server gets it with the server tooling.
- Guide: none, no step changed.
- Confirmed in the record the same evening: the website was restarted at 19:14:10Z, five minutes before it answered well again. It had been restarted so seven times in three days.
- The same record showed that "End idle database connections" had never worked: its SQL used a psql variable with `-c`, which psql does not fill in. It reads the SQL from stdin now, with a test.
- `errors-check` also lists the minutes in which Google or Bing got no answer or waited five seconds.
- The crawler minutes showed that pages of ajar.rent hung from 19:08Z, before the restart, robots.txt included. So a site's own process stood still. The job `app-stats` now lists the minutes of six hours in which somebody waited five seconds or got no answer, with what was asked then, and how much of the time a container was held back at its processor limit.
- The log of visits holds about an hour, so 19:08Z was gone when it was asked for. `app-stats` says how far the log goes and lists the questions to the database of over a second by the minute, from Postgres' own log, which holds days. Names of questions only.
- The database was calm in those eleven minutes (its longest question took 2.3 seconds), so the website's own process stood still, and the restart wiped what it was doing. Before every restart the server now writes that down in `standstill-<site>.log`: processor time by thread, memory, connections, database sessions, error names and the visits of twelve minutes. `app-stats` prints it. Counts and names of programs only.
