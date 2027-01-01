# Kit 0.121.17: an amount with cents can be typed on an iPhone (REQ-120)

- Found while checking TokenRocket's amount fields (Jan 1): every number field of a page drawn from the server opened the iPhone's number keys without a point. Staff could not type 12.50, and a coin amount such as 0.05 was not possible at all. Android showed the point.
- Fix in one place: `Form` in `src/native-app/rn/Blocks.tsx` opens the keys with a point for a field of kind `number`. A code (`code`) keeps the plain number keys.
- Who needs it: every brand, with the new tag in the app's folder. A brand that draws its own form (AdRunners, Boook, PiggyBank and Zillions have their own `Field`) checks that its amount fields say `decimal-pad`, not `number-pad`.
