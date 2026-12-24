# @almash/kit/alerts
Alert tiers (urgent, normal, digest), `routeAlert` (urgent always pushes; normal is held in quiet hours or focus), the feed ordering, collapse of repeats, and the owner's to-do ordering.
Wire up: sql/alerts.sql.tmpl, an `alert_rule` row per rule, the staff Alerts page, a push channel (FCM or web push) for `push` routes.
One person, one card: sql/alert-who.sql.tmpl hashes the browser, email and phone behind an alert; add `'who', app.alert_who(url)` to the rows of the brand's alerts read and `AlertList` (`groupPerson`) joins a visit, a chat, a form and a booking of one person. The marks are dropped before anything is rendered: use `AlertList` in a server page only, and send phones the cards of `groupPerson`.
