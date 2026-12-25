# Every site can keep files in its own storage (REQ-078)

- The storage service of every site refused every write ("new row violates row-level security policy"): its tables have row security on and nothing said the site's own server key may use them. Seen live with the job `storage-check` on two sites.
- `almash db storage-rights` adds one rule per table for the server key only. Visitors and signed-in people stay out. Each infra deploy and each site deploy runs it; it is safe to run again.
