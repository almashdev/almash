# Kit 0.129.0: a page that a browser extension changed is no crash of ours (REQ-154)

React error 418 says that the page differs from what the server sent. It names no part of the page, and React then draws the page again, so the cause is gone. Many of these come from a browser extension or an app's own browser that puts something in the page before it wakes up. Until now each one was filed as our crash, with a To do.

- **`DOM_GUARD_SCRIPT`** (`client-error/dom-guard.ts`) now also watches the page before React runs. When error 418, 423 or 425 comes, it compares what React took out with what it put in, and writes the answer in the error's own message before any other listener reads it:
  - only another script's elements differ: "Another script changed the page before it woke: Minified React error #418 at main[shell]: server div, browser h1";
  - anything of ours differs: "Minified React error #418 at section[row] > p[due]: server "a 9:99", browser "a 99:99"".
- **`clientErrorKind`** files the first as `foreign` (no crash, no To do) and the second as `crash`. When both differ, it is a crash and ours is the one named.
- **Nothing personal.** An element is its tag and first class, never its id. A text is its shape: each word is "a" or "A", each digit 9.
- **A page translated before it woke stays a crash**: the words themselves differ, so nothing proves that the rest is the same.
- **A div put directly in `<body>`** counts only when a div of ours stands after it. React walks past any other one without an error, so it is not the cause.
- **A script of our own that adds elements before React runs** counts as another script. No brand has one; do not add one.
- **Theirs is a cause and ours differs only in a `<Suspense>`** (the same elements and words): filed as foreign. Nothing in the page shows ours; every visitor without that extension still reports it as a crash.
- **Not seen:** another script's element inside a part we fill with ready HTML (`dangerouslySetInnerHTML`) is no cause either, but is counted as one if that part is drawn again and ours differs only in a way that leaves the same elements and words.
- An error that comes before the brand's own listener is there is not reported, as before.

From CarmaCars REQ-542 and REQ-1302 (`web/src/lib/client-error/noise.ts` and `dom-guard.ts`, migration 8049). Different here: the comparison is in the script itself, so no brand needs a listener of its own or a migration. Two cases CarmaCars reads as a crash are right here: two parts that React draws again in one go (two errors over one set of changes), and a part drawn again inside an element of the page. Left out: its pull to refresh and its list of hints (time zone, attributes, phone links).

Tests: `client-error/dom-guard.test.ts` and `client-error.test.ts`. Also tried with the real React in Chromium: 7 kinds of outside change, each alone and with four kinds of difference of ours, on a page that starts with a header and one that starts with a div.

A brand's steps: take the tag, nothing else. A brand that uses `inbox` and comes from before 0.127.2 needs the steps of that version first: without `can_take` and `can_done` from its database the inbox hides Take it and No answer needed. `DomGuard` already renders `DOM_GUARD_SCRIPT` in `<head>` in every brand. The script adds about 2 KB to a page (gzip).

An open To do about error 418 stays open until the sweep closes it: new reports carry the place, so they have a group of their own.

Agent instructions: none
What's new: none
