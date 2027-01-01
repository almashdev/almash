# bug-report

The Report a bug button in every staff portal's frame (`BugReportButton`), the form in the phone app
(`native-app/BugReport`) and the route behind both. Table and rules: `sql/bug-report.sql.tmpl`.

## The route

```ts
// src/app/api/bug-report/route.ts
export const POST = createBugReportRoute({ staff, origin, portals: ['staff', 'admin'], schema: SCHEMA_MARKER,   // '@almash/kit/bug-report/route'
  put: (path, bytes, mime) => files().put(path, bytes, mime),
  create: async (who, report) => (await doorAction('staff_do', 'bug_report', report)),   // { ok: true, number } or { ok: false, message }
  drop: (path) => files().remove(path),                                                                         // optional, see below
  rpc });
```
A report the database refuses (SQLSTATE 54000, more than 20 a day; 22023, a field that is not right) is answered 422 with its words,
whether `create` throws it with its `code` or returns `{ ok: false, message }`. The queue tells the person and stops. A `create` that
turns the error into one without a `code` returns `{ ok: false, message }` itself, or a waiting report is sent again and again. `drop`
takes the pictures of a refused form out of the storage.

A brand that keeps a route of its own (`readBugReport`, `bugShotKey`) and gives the button no `uploads` works as before.

## Pictures in the background

The person picks many at once; each goes out while they write, and Send is done at once: the report follows by itself when the last
picture is there, also after the page was closed. The brand needs the upload queue (`uploads/README.md`, with
`sql/uploads.sql.tmpl` in its database) and the route above with `rpc`. In its queue module:

```ts
import { bugShotSender, bugReportFinisher } from '@almash/kit/bug-report/queue';   // bugGroup too, for an app with a form of its own
export const uploads = createUploads({ name: 'brand-staff', senders: { 'bug-shot': bugShotSender() }, finishers: { 'bug-report': bugReportFinisher() } });
```
then `<BugReportButton uploads={uploads} ... />` in the same layout as `<UploadTray box={uploads} user={staffId} />`. Without `uploads`, without these two names, or
where nobody is signed in to the queue, the pictures go with the report in one form. The words of a report that waits stay on the device
until it is sent, at most a week, and go when the person signs out.

A picture's place in the storage is made from the person and the report, so nobody can put one in another person's report. A
picture of a report that was never sent stays in `bug-reports/` until the brand's own clean-up.

## The app

```ts
const API = `${SITE}/api/m/v1/bug-report`, sendBug = sendBugForm(API, getToken);          // '@almash/kit/native-app/BugReport'
export const uploads = createAppUploads({ senders: { 'bug-shot': appSender({ url: API, getToken, field: 'shot' }) }, finishers: { 'bug-report': bugReportFinisher(sendBug) } });
<BugReport portal="staff" page={path} send={sendBug} uploads={uploads} context={{ app: version, os }} onMine={() => go('/staff/bug-reports')} mineHref="/staff/bug-reports" />
```
`/api/m/v1/bug-report` is the same `createBugReportRoute` with `staff` read from the app's bearer token.
