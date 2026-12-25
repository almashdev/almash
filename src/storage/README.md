# @almash/kit/storage
S3-compatible object storage (R2, B2, S3) signed with SigV4; `putChecked` refuses bytes that are not what the name says; `MemoryStore` for tests; `safeKey` rejects path tricks.
Wire up: `STORAGE_ENDPOINT`, bucket and keys; serve files through the app after a permission check, never as a public bucket.
`signFileUrl` / `checkFileUrl` (links.ts): short HMAC-signed links for the app's own file route (method, key, expiry, download name and upload type are signed). Wire up: `FILE_LINK_SECRET` (32 characters or more), a route that calls `checkFileUrl` before reading the store.
`supabaseStore({ url, serviceKey, bucket })`: the same `Store` on the business's own storage container (`http://<slug>-storage:5000`, `SUPABASE_SERVICE_ROLE_KEY` is already in its env). The private bucket is made on the first write. Check it on the server with the job `storage-check`.
