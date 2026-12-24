# Kit glance: widgets, the Dynamic Island card, quick actions and the notification map (REQ-120)

- New module `packages/kit/src/glance`: the board of the widget and the card of the thing in progress, with a check that lets only a brand's own phrases onto a Lock Screen, and `runLive`, which starts, changes and ends the card through Firebase while the app is closed.
- `push/fcm.ts`: `sendLive` beside `send`, and `refresh` (an alert also wakes the app to renew the widget). Alerts are unchanged without it.
- `sql/glance.sql.tmpl` with `sql/tests/38_glance.sql`: the phones, every card a phone was given, the sends.
- `native-app/glance`, `native-app/useGlance`, `native-app/glance-plugin` and the drawings in `native-app/rn/glance`. Only an app that has `expo-widgets` and `@expo/ui` imports the drawings; both are optional.
- `native-app/alert-taps` and `useAlertTaps`: a tap on an alert opens the alert's own page. Until now a brand app only came to the front.
- `almash-notification-map`: every event of the registry has who, channels, phone surfaces and an address the app can open. `--init` writes a first draft.
- First brand: CleanGuys (the only one on Expo 58). Steps for the others: `packages/kit/src/glance/README.md`.
- Not proven here: how it looks on a phone, and a card started by a real push. Both need a Mac or an iPhone.
