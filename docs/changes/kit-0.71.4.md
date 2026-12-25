# Kit 0.71.4: what CleanGuys' and AdRunners' pictures showed (REQ-120)

The widget (CleanGuys run 51760942518):

- The medium size cut its second line ("Mon, Dec 28 · Gutter Clea..."). It shrinks a little now, and past 30 letters the time stands alone.
- The large size was bare on an empty day. The brand's mark stands there now.

The app (AdRunners, iPhone Duo):

- A `Switch` in a row stood about 11 points above its label: React Native gives it `alignSelf: 'flex-start'` of its own. The kit's switches now have `alignSelf: 'center'`. A brand does the same with each `Switch` it draws itself.
- On React Native 0.88 a view keeps the first `flexBasis` it was given. A value that changes while the view is on screen (the Duo opens, a panel appears) is not used. A brand uses `width` with `flexGrow: 0` and `flexShrink: 0`, or gives the view another `key` when the size class changes. A `flexBasis` that never changes for one view is fine.

A brand takes the version and makes a new app build. Nothing changes on the server.
