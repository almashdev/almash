# Kit 0.121.23: 1,250 typed by hand is 1,250 (REQ-120)

- Fault in 0.121.21, found by PiggyBank before any app was built with it: a typed comma turned into a point at once, so "1,250" typed key by key became 1.25. It hit every keyboard that has both keys (iPad, many Android phones, a desk keyboard).
- Now the field shows the keys as they were pressed and the page gets the number: "1,250" is 1250, "12,50" is 12.50, "0,005" is 0.005. `pointTyped` is gone.
- An app with its own `Field` (AdRunners, Boook): spread `{...useAmount(p)}` from `@almash/kit/native-app/ui` after the props.
- `amountText` on the server reads three digits after a comma as thousands, except after a leading zero; it also reads "1.250,50" and "1,2345". Before, "0,005" became 5.
- Do not build an app with 0.121.21 or 0.121.22.
