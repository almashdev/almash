# The repair program no longer makes a website stand still (REQ-049, REQ-112)

- What happened: on Jan 1 at 19:17Z ajar.rent answered nothing for about three minutes. No release was going on. The heal agent restarts a website when a crawler met three unanswered pages in ten minutes. It did so by stopping the running website, although it answered again by then. The fresh container reported "starting" for its first minute, which counted as a fault of its own and asked for the next restart.
- New: a website that still answers is replaced without a gap. The same version starts beside the old container and takes over when it is ready, after our own first visit. Only a website that answers nothing is stopped and started.
- "Starting" is no longer a fault. A container that stays ill becomes "unhealthy" within a minute, and that still is.
- Nothing is restarted while a release is going on.
- The job `errors-check` lists what the repair program did on the server in the last three days, with the times.
- Test: `infra/tests/heal-restart.test.sh`. Every business on the server gets it with the server tooling.
- Guide: none, no step changed.
