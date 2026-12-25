# Kit 0.82.0: alerts that reach a store app, and an alarm when they do not (REQ-120)

- **Signed for real alerts.** Expo's plugins write `aps-environment: development` where nothing stands, and an app from TestFlight or the App Store signed that way gets no alert and no card. The glance plugin now sets `production`; a value the brand sets itself stays. `almash-check-ipa` fails a store build that is not `production`. `enablePushNotifications` was already on.
- **Refused alerts are said.** When Firebase or Apple refuses our keys, each alert was tried again, given up, and nobody knew. `phoneAlertsRefused()` in `@almash/kit/push` answers what is refused and what to do, or null. It is kept until an alert goes through, for a day at most. An outage, a limit or a removed app is not counted.
- **A site that starts again.** One 502 during a release left "could not load" in an app until a person pressed Try again. `createClient` in `native-app/api-core` asks once more after 1.5 seconds for a read that gets 502, 503 or 504 with no answer of ours. A write never repeats.

## Steps for a brand

1. Take the tag in the site and in the app.
2. In the minute job that sends phone alerts, after the results are recorded, and also on a minute with nothing due:

```ts
const why = phoneAlertsRefused();
if (why) throw new Error(why);
```

The failed job reaches self-healing, which alerts each Admin and opens a To do. Both close with the first alert that goes. Check that the job sits in the tick as its own job, so a throw stops nothing else.

Boook reads twice in its own `net.ts` (PR 145) and can remove that copy.

Not proven on a phone: the Almash Apple account does not exist yet.
