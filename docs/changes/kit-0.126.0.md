# Kit 0.126.0: an alert about one row opens that row (REQ-156)

`/staff/approvals?on=<id>`: the row whose React key (or `data-row`) is that id comes first, outlined and in view, past any kept filter; a row inside a folded part opens it. `RowAsked` (`list/tools`) does the same in a layout without `SortPrefs`. In the apps the row comes first too: `native-app/row-first` (`withRowFirst` around the one API route works in every app already on a phone; `askRow` where the app opens a page needs the next app build).

`almash-alert-links` refuses an alert, To do or notice that opens a list, once `docs/notifications/links.json` has `"pages"` (the plain pages that are right, each with its reason).

Migration: none (each business has its own, NNNN_alert_rows)
Agent instructions: none
Guide: none, a tap opens the same page with its row marked
What's new: each business writes its own line
Deck: none
