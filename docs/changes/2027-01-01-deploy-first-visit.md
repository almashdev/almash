# A release is not taken back because its first page is slow (REQ-112)

- What happened: on Jan 1 at 18:57Z Ajar's release of 49dbcf8e was healthy, but the front page took more than ten seconds on the first visit to the fresh container. The check after the deploy asked once, said "not 200", and put the older build back. The change itself was a text file and an alert.
- New: the deploy makes the first visit itself, while the old container still serves, so no person meets that slow page. The check then asks a page up to three times before it counts as broken. A page that fails all three still puts the older build back.
- Every business on the server gets it with the next server tooling deploy.
