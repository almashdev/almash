# Site containers get 1.5 GB of memory (REQ-116)

- boook.ca answered in up to 26 seconds on Dec 24: 22 requests a second for one page family, the web container at 485 of its 512 MB and failing its health check, and 57 GB of the server free.
- Every site's web container may now use 1.5 GB (Node heap 1152 MB). The hub keeps 512 MB. The setting reaches a site at its next deploy.
- The job `app-stats` also says how many visitors made the requests and what share the busiest made. No address is printed.
