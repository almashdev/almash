# Kit 0.74.2: the upload line and the cookie button, refused bug reports (REQ-112)

No database change.

- `uploads/uploads.css`: "Sending 2 files" stood on top of the cookie button, both in the middle at the bottom. It now stands above the cookie button and the cookie bar by itself. A brand's own `--akup-bottom` for a bottom bar still counts, the higher of the two wins. A brand's own `:has(.ckbar)` rule for this may go.
- `bug-report/route`: when `create` throws the database's own refusal with its `code` (54000, more than 20 reports a day; 22023, a field that is not right), the route answers 422 with those words. Before, it answered 503, so a waiting report was sent again and again while the person read that it was on its way.
- `bug-report/route`: `drop` (optional) takes the pictures of a refused form out of the brand's storage.
- `bug-report/queue` also gives `bugGroup`, for an app with a form of its own.

**For a brand on 0.74.0 or later with the bug report queue:** look at `create` in the route. If the brand's own error has lost the database's `code`, return `{ ok: false, message }` for those two codes. Add `drop: (path) => <the brand's storage>.remove(path)`.
