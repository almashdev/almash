# Kit 0.91.1: the keyboard on an iPhone (REQ-120)

From what the Simulator showed in the CarmaCars app on Dec 25 and 26: a page there made no room for the keyboard. The kit's own
`Screen` and `PullActionsList` (so `ViewScreen` too) had the same gap.

- `Screen` and `PullActionsList` set `automaticallyAdjustKeyboardInsets`: the field somebody types in moves above the keyboard, and the
  last line scrolls clear of it. Nothing changes on Android.
- `native-app/bar-plugin`: React Native takes 0 for a list's top, but under the system's bar the top is above 0. Any keyboard, and the one
  an iPhone Duo speaks of as it opens, moved a page at its top up under its bar. The plugin corrects that when the app is built.

A brand:

1. Takes out its own `KeyboardAvoidingView` round a kit page or list on an iPhone, or the room is made twice. Ajar has one in
   `src/ViewScreen.tsx`. Keep it on Android.
2. Sets `automaticallyAdjustKeyboardInsets` on each up and down `ScrollView` or `FlatList` of its own that has a field.
3. Types in the lowest field of a form, and in a chat, on the next Simulator run (iPhone and an opened Duo) and looks at the picture.

Not seen on a Simulator with this version yet: it needs a new app build.
