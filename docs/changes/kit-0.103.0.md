# Kit 0.103.0: another business's photo from our own address (REQ-140)

- New `@almash/kit/supply/photo-cache`. A page that shows a business's photo no longer shows the business's web address.
- Reads only public addresses (guarded reader), at most 4 at a time, 12 MB a file. Keeps the smaller copy on disk, 400 MB at most, the longest unused go first. A failure is not asked again for 10 minutes.
- Wire up: a route that looks the address up in the database, then calls `photoCache`. Pass the site's picture library as `resize`.

0.103.1: a picture is waited for 4 to 8 seconds, and past 60 waiting the answer is no picture.

Rollback: stay on the earlier tag.
