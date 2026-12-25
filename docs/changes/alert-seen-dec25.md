# Unread numbers go away once the thing is opened (REQ-112; reference platform REQ-1372)

Before: one person opened a customer's chat and everybody else's "a chat waits" alert kept counting; an alert kept counting until somebody pressed Mark read, also when its page had been opened.

Kit (needs a new kit version; no version is set here):
- `sql/alert-seen.sql.tmpl`, after `alerts`, `chat` and `chat-waiting`: `app.alert_seen(staff, ids, path)` for one person's own alerts, `app.alert_seen_all(conversation id)` for everybody's alerts of a conversation, `app.chat_unread()` for the number in a menu or app, and `unread` in `app.chat_counts`. Opening a chat reads it and its alerts for all staff until the customer writes again. It still waits until somebody replies. A role agent opens nothing.
- `alerts/Seen`: `PageSeen` for the portal's frame and `OpenedSeen` around the alert list.
- Live chat inbox: an opened chat that nobody answered says "Needs a reply".

Hub (no migration): opening an alert from Alerts, Inbox or Today marks it seen for that person, and the menu, the tiles and the app icon drop at once. Phone calls and texts were already shared: they wait until somebody handles them.

Tests: `packages/kit/src/sql/tests/39_alert_seen.sql`, `hub/db/tests/05_portal.sql`.
