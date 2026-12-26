# Kit 0.93.3: pages with a list open again under the iPhone's bar (REQ-120)

**Fault.** In a real iPhone build with the bar (`BarProvider`, kit 0.87.0 and later) every opened page with a `PullActionsList`, a kit
`Screen` or a `ViewScreen` said "This page did not open". The web preview does not show it. Tabs without the bar were fine.

**Cause.** The bar tells the system which list to follow with `ScrollViewMarker` of react-native-screens. That library builds the part
into an app only with its switch `RNS_GAMMA_ENABLED`. Without the switch it builds a stand-in that raises an error when it is drawn.

**Fix.**
- `native-app/bar-plugin` puts the switch at the top of the Podfile.
- `rn/system-bar.ios.tsx`: when that part cannot be drawn, the page is drawn once more without it, and the app does not try it again.
  A page never fails because of the bar.

**A brand with the bar:**

1. Takes this version, in the site and in the app, before its next iPhone build.
2. Has `"@almash/kit/native-app/bar-plugin"` in the plugins of app.json.
3. Adds this to the app's package.json, so a store build never takes Expo's ready-made copy of the library, which has neither the
   switch nor the plugin's other changes: `"expo": { "autolinking": { "ios": { "buildFromSource": ["react-native-screens"] } } }`.
4. Opens a staff list page on the iPhone Simulator and looks at the picture. A walk that only asks "was the page shown" passes on the
   error page too: let the walk's test server keep what the app posts to `/api/client-error`, and fail on it (Zillions
   `apps/zillions-native/scripts/preview/server.mjs` and `devices.mjs`).
5. Draws its iPhone Duo clock strip inside each screen, not over the whole app: held wide, the Duo puts the bar's buttons there.

Checked by running the app's real iPhone code with the stand-in in place: the page failed before and opens now. The switch itself is
proven only by a new Simulator build.
