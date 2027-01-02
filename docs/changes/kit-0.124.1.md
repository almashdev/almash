# Kit 0.124.1: phone and email keys in every staff form (REQ-120)

- Fault seen on BuyBack's iPhone: the walk-in sale asks for a mobile number and the letter keyboard opened. The form passes `keyboardType="default"` for every plain field, and that beat the label.
- "default" and an empty keyboard now count as not chosen: a field whose label asks for a phone number or an email address gets its keys. A keyboard the field names, a long box and a password keep theirs.
- Nothing to change in an app that uses the kit's `Field`. An app with its own `Field` whose forms pass "default" (PiggyBank) spreads `{...labelKeys(p)}` from `@almash/kit/native-app/typing` after the props.
