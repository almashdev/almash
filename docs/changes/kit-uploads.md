# Kit: many photos at once, sent in the background (REQ-112)

Owner, Dec 25: every place that takes photos takes many at once from the camera roll, and the person carries on while they send.

- `uploads`: one queue per site. A file waits on the device, goes out three at a time and survives a page change, a reload, a
  closed tab and a lost connection. The save of a form waits until every photo has arrived. `MultiPhoto` picks, `UploadTray`
  shows what is going out. A refused file stays with its reason, Retry and Remove.
- `native-app/uploads` and `upload-parts`: the same in the phone apps. Files are copied into the app and handed to the phone's own
  background transfer. Needs `expo-image-picker` and `expo-file-system`, so a new app build where they are missing.
- `uploads/server` and `sql/uploads.sql.tmpl`: one key per file. A file sent twice is stored once and gets the first answer.
  New table `app.upload_receipt` (row security on, the server only, kept 14 days).
- The queue belongs to one signed-in person: signing out wipes it, and someone else on the same device sees and sends nothing.
  An identity document is kept in memory only (`keep: false`). Nothing older than a week is kept.

Each brand switches its places in its own release: `packages/kit/src/uploads/README.md`.
