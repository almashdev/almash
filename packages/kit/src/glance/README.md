# glance (REQ-120)

What a brand's phone app shows outside the app: the **board** (Home Screen and Lock Screen widget on iPhone, Home Screen widget on Android) and the **card** (one Live Activity: Lock Screen, Dynamic Island) of the thing in progress now. The server words everything, the phone draws it, so the words change with a website release.

A Lock Screen is public. Every text must be one of the brand's own phrases (`Vocab`) with a reference, a count, a time or an item of the brand's own list in it. `safeGlance` takes out the rest: amounts, names, phone numbers, emails and addresses have no way in.

- `model.ts`: `Board`, `Live`, `Vocab`, `sayer`, `safeGlance`, `timeWords`, `lookOf`. No imports: server, app and tests share it.
- `live-push.ts`: `runLive`, one call from the minute tick: starts, changes and ends the card through Firebase while the app is closed. It refuses an app version that cannot draw a card, a message over 4 KB and a clock over 8 hours.
- `../sql/glance.sql.tmpl`: the phones, every card a phone was given (one swiped away never comes back), the sends.
- `../native-app/glance-sync.ts` (`@almash/kit/native-app/glance`): `createGlance`, `quickItems`. `../native-app/rn/glance/`: the drawings and the hooks. `../native-app/glance-plugin/`: the config plugin.
- `bin/notification-map.mjs` (`almash-notification-map`).

## A brand's steps

Needs Expo 58. The packages are pinned because the plugin changes two of them as the native project is made; another version stops the build with a message.

**1. App packages** in `apps/<brand>-native/package.json`: `"expo-widgets": "58.0.33"` (exact), `"@expo/ui": "~58.1.2"`, `"expo-quick-actions": "^6.0.2"`. Raise the app's `version`: cards go only to that version and later (`minApp`).

**2. app.json plugins.** First in the list, and do not list `expo-widgets` itself:

```json
["@almash/kit/native-app/glance-plugin", { "name": "Brand", "description": "Your next job and what needs you today.", "symbol": "house.fill", "brand": "#112233", "back": "#101010" }], "expo-quick-actions"
```

`symbol` is an SF Symbol. The Apple team id comes from `teamId`, `ios.appleTeamId` or `APP_APPLE_TEAM_ID`; with none the project is still made and Xcode fills the group in as it signs. The extension is `<bundle id>.ExpoWidgetsTarget` and needs its own signing profile (automatic signing makes it). No App Group and nothing to register.

**3. Drawings.** Five small files in `src/widgets/`. The path to the kit is relative on purpose: the script that builds the widget's first look reads only files, never packages.

```ts
// look.ts
import { lookOf } from '../../node_modules/@almash/kit/src/glance/model.ts';
import { brand } from '../brand';
export const look = lookOf(brand, 'brandscheme', 'house.fill');
// glance.ios.tsx (glance.android.tsx: HomeAndroid from home-android.tsx)
import { createWidget } from 'expo-widgets';
import { HomeIos } from '../../node_modules/@almash/kit/src/native-app/rn/glance/home-ios.tsx';
import { firstProps } from '../../node_modules/@almash/kit/src/native-app/rn/glance/first.ts';
import { look } from './look';
export default createWidget('Glance', HomeIos, firstProps(look));
// live.ios.tsx
import { createLiveActivity } from 'expo-widgets';
import { LiveIos } from '../../node_modules/@almash/kit/src/native-app/rn/glance/live-ios.tsx';
export default createLiveActivity('Live', LiveIos);
// live.tsx (Android): export default null;
```

**4. The app.** `src/glance.ts` makes one `createGlance({ platform, app, look, home, live, onStartToken: addPushToStartTokenListener, phone, read, card, report })`. `read` posts the phone and answers `{ view, showing, seen }`, `'out'` when nobody is signed in, or `null` when it could not tell (offline, or the keychain is still locked): then nothing changes. Then:
- `useGlance(glance, who, ready)` in the root: `who` is a text that changes when someone signs in or out.
- `glance.run(true)` after a write that starts or ends the thing in progress (clock in, on my way).
- `setBackgroundMessageHandler(getMessaging(), () => glance.run(true))` in `index.ts`, and `refresh: true` in the server's `FcmBrand`, so an alert also renews the widget while the app is closed.
- That alert can start the app behind the Lock Screen: in the root, wait until `AppState` is `active` before asking for Face ID or reading the sign-in, or the app opens locked or stays on its loading screen. Read `AppState.currentState` once more right after adding the listener: the change can fall between the first look and the listener, and the screen then stays blank.
- `useQuickActions(QuickActions, byRole, roles, open, ready)`: up to four pages for the first of the person's roles.
- `useAlertTaps(Notifications, taps, open, ready)`: a tap on an alert opens the page in its `url` (`taps` = `{ initial: () => getInitialNotification(getMessaging()), opened: (l) => onNotificationOpenedApp(getMessaging(), l) }`, declared outside the component). Without it every alert only opens the app.
- A widget, a card and a quick action open `<scheme>://<path>`: every path must be in the app's links.

**Pictures.** `lead.pic` and a row's `pic` are addresses on the brand's own site: the public photo of the item, the place or the product, never a person, a document, a customer's file or a photo of a job. The photo is small already: about 256 px wide and under 30 KB (`/_next/image?url=...&w=256&q=60` is fine when the site's resizer may read it). Pass `pictures: widgetPictures(site)` (`@almash/kit/native-app/glance-pictures`) to `createGlance`; it reads them with no sign-in, so a private file never shows. A missing or large photo leaves the row's icon. The Lock Screen sizes, the card and the Dynamic Island never show a photo.

**Choices.** A view may carry `more`: up to six named boards of the same person (`{ name: 'Waiting jobs', board }`). The person holds the widget, taps Edit Widget and picks one under Show; Automatic is the view's own `board`. Two widgets can show two choices. iPhone only: Android always draws `board`. Only boards the person's role may see go in, and each name is one of the brand's phrases.

**The chip.** `board.chip` (`{ text: '2 late', tone: 'bad' }`) is the one thing that needs somebody, raised in the corner. Leave it out when nothing does. Keep it to 10 letters: beside a photo in the small widget a longer one is left out, and beside a long title the title gives way to the brand's icon.

**A store build** runs `npx almash-check-ipa <file.ipa> <bundle id>` on a Mac before the upload: it fails when the app or the widget is signed without the shared keychain group, or the app without push (`aps-environment` must be `production`; the plugin sets it). Without the group the widget never sees the app's data.

**5. The server.** `sql/glance.sql.tmpl` as the next migration (pin its functions in the security test's list). One function per role that returns a `GlanceView`: the next thing, at most three rows, and what is in progress, most pressing first. Always `safeGlance(view, vocab)` before it leaves the server; log `refused`. Two routes for the signed-in person: the phone (`app.glance_phone_put` with `who` from the session, never from the body, then the view) and the card (`app.glance_card_put`). Sign-out calls `app.glance_phone_drop(who, token)`; when the phone route finds no session (expired or ended), it calls `app.glance_phone_drop(null, token)` before it answers, or the phone keeps getting that person's cards. The view of a person whose access was ended is empty (`board` null, `live` []): the minute tick reads it with no session to stop it. The routes answer that person "sign in again" (the app's `'out'`), not "refused": on a refusal `read` answers `null` and the widget keeps the old jobs. The tick also leaves out a phone whose sign-in has ended by itself: it looks at the session behind each phone before it calls `view` (Boook's `app.glance_look`). In the minute tick: `runLive({ due, view, send: sender.sendLive, done }, { look, minApp })`. Call `app.glance_nudge(who)` from the function or trigger that changes the thing in progress, so the next tick looks at that person's phones at once.

`id` of a card is the thing it is about (the job's id), never the state: a card that was swiped away stays away while its words change.

**6. The map.** `npx almash-notification-map --init` drafts `docs/notifications/map.json`; finish every TODO, then run `npx almash-notification-map` in CI.

## What only a phone or the Simulator can show

Node tests run the drawing code with stand-in view parts: they prove that every size and part draws without an error, with the right words and one address each. How it looks, whether text fits, the tinted Home Screen, StandBy and the real Dynamic Island need the Simulator. A push that starts a card needs a real iPhone with the store or a development build and Firebase's Apple key.
