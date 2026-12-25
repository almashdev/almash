# @almash/kit/uploads

Many photos at once, sent behind the person. The save waits for its photos; the person does not. One queue for the website and the app.

## Once per brand

1. Server: copy `sql/uploads.sql.tmpl` into the next migration (after platform) and pin `app.upload_claim`, `upload_done` and `upload_release` in the security test.
2. Website, `src/features/uploads/queue.ts`, one module that starts with `'use client'`:

```ts
export const uploads = createUploads({ name: 'brand-account',        // one queue per sign-in: staff and customers apart
  senders: { photo: formSender('/api/checkin-photo') },
  finishers: { checkin: async (args, photos, { key }) => { const r = await saveCheckin({ ...args, photos, key }); if (!r.ok) throw new Refused(r.message); } },
  words: { choose: 'Add photos' } });
```
3. In the layout that stays while the person moves about: `<UploadTray box={uploads} user={accountId} onSaved={() => router.refresh()} link={(href, text, c) => <Link href={href} className={c}>{text}</Link>} />` and import `@almash/kit/uploads/uploads.css`. `user` is the account's id, never an email; `null` when the session ended; leave it out where the page does not know. A public form uses `guestKey('brand')` in an effect.
4. Every Sign out button: `await uploads.signOut()` first. Another person signing in clears the first person's files too.

## One place on the website

- Replace the file input with `<MultiPhoto box={uploads} group={`checkin:${id}`} sender="photo" args={{ checkin: id }} label="Photos of the room" max={40} maxMb={25} already={photos.length} />`. Ids only in `group` and `args`.
- A Save button: `if (uploads.unsent(group)) uploads.finishWhenSent({ group, kind: 'checkin', args, label: 'Check-in 1042', href })`, then go on. All there already: save with `uploads.results(group)` and `uploads.clear(group)`.
- No Save button, the route stores the photo for good: add `alone`.
- The Report a bug button takes the same queue: `bug-report/README.md`.
- Identity documents: `keep={false} max={1}`. Memory only; the page warns before it closes, and a save that lost its file says so. Artwork: `shrink={false}`. A PDF: `accept="image/*,application/pdf"`.
- A route that takes the bare bytes: `formSender((a) => `/api/upload?kind=checkin&visit=${a.visit}`, { raw: true })`. A sender may be any function (a server action, a storage link).
- A sender's refusal is `throw new Refused('Plain words.')`; any other error is tried again by itself.

## The route

```ts
const owner = session.accountId, key = uploadKey(req.headers);
const r = await storeOnce(rpc, { owner, place: 'checkin-photo', key }, async () => {
  const path = uploadObjectKey(`checkins/${id}`, owner, key, 'jpg');   // the same key, the same place
  await putChecked(...); return { path, id: await addPhotoRow(...) };
});
return r.ok ? Response.json({ ok: true, ...r.answer }) : Response.json({ ok: false }, { status: 503 });
```
Check permission, size and the bytes before `storeOnce`, as today. A refusal is `{ ok: false, message }` with a 4xx. Wrap the save in `storeOnce` too, with the finisher's `key`. A route that takes several files now gets one per request; its row must be added, not replaced.

## The app

- `src/uploads.ts`, outside every component: `export const uploads = createAppUploads({ senders: { photo: appSender({ url: `${API}/checkin-photo`, getToken }) }, finishers })` from `@almash/kit/native-app/uploads`.
- `<UploadTray box={uploads} user={accountId} open={go} bottom={tabBarHeight} />` once beside the navigator and `<MultiPhoto box={uploads} group sender args label />` on the screen, both from `@almash/kit/native-app/upload-parts` (inside a view document: a `custom` block that draws `MultiPhoto`). Sign out as on the website.
- Needs `expo-image-picker` and `expo-file-system`. Photos wait in the app's own folder. iPhone: transfers go on with the app in the background, the waiting save runs when it is opened again. Android: while the system keeps the app alive, then at the next open.

A removed photo that had arrived stays in the brand's storage until its own clean-up. Files leave the device after a week, keys leave the server after two.
