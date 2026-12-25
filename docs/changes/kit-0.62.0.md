# Kit 0.62.0: one list with filters (REQ-125)

- `@almash/kit/browse`: the filters of a list in the web address (`readState`, `change`, `toggle`, `inUse`, `pageList`), with a count for each choice and "N have not told us" for a fact nobody gave.
- `@almash/kit/browse/Browse` and `browse.css`: the list page, with categories as chips, filters at the side (a full-screen sheet on a phone), filters in use, order and page links.
- `@almash/kit/native-app/Browse`: the same filters in the app, in a sheet.

First used by Boook (`/book`) and Ajar. A brand that does not use it changes nothing.

Also:
- `@almash/kit/search`: when fewer than three results match every word ("toronto boat"), those that match some of the words follow. Before, such a search found nothing or one town.
- Security headers: `interest-cohort` is gone from Permissions-Policy; browsers no longer know it and wrote a warning on every page.
