# kit whatsnew

A "What's new" pop-up after a release, once per person, and a link that opens it again. Staff scroll to the end of the notes before they can go on (REQ-127): until then the button is off and Esc and the backdrop do nothing. Notes that fit the screen need no scroll.

1. Keep the notes in the brand (`src/features/whats-new/notes.ts`): `{ release, date, summary, items[] }`, one list per audience (staff, client). Run `checkNotes(notes)` in a unit test.
2. The brand stores who has seen what (a table keyed by person and release) and exposes two calls: read the seen list, mark one seen.
3. In the portal header: `pickRelease(notes, seen)` on the server, then `<WhatsNew {...latest} autoOpen={autoOpen} onSeen={markSeen} />` (a client component; `onSeen` is a server action). `latest` carries the other unseen notes as `older`, so the spread shows them all; `onSeen` runs once per note when the person presses the button. Also pass `onSeenAll={markAllSeen}` (a server action that saves every release name in one write): queued actions are lost when the person opens another page, and the pop-up would return.
4. Import `@almash/kit/whatsnew/whatsnew.css` once.
5. It does not open by itself while something is under way (an offer, a checkout, a signature, a payment, an ID check, a handover, an onboarding): it waits for the next page. `waitOn={['/staff/jobs/']}` adds the business's own.

Imports: `@almash/kit/whatsnew` (notes helpers), `@almash/kit/whatsnew/widget`, `@almash/kit/whatsnew/whatsnew.css`.

## From a kit before 0.60.0

App code needs no change. A person sees, once, every note never marked as seen (the old pop-up marked only the newest).
A browser test that closes the pop-up with Esc or presses the button at once scrolls first:

```ts
await page.getByTestId('whats-new-body').evaluate((e) => e.scrollTo(0, e.scrollHeight));
await page.getByTestId('whats-new-dismiss').click();
```
