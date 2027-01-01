# Kit 0.109.4: a dark product stands out on a dark widget (REQ-120)

**Fault.** A cut-out picture of a black hoodie was almost lost on the dark widget card.

**Now** (`native-app/rn/glance/home-ios.tsx`, `home-android.tsx`): on a dark card a picture stands on a light plate. A photo that fills its frame covers the plate, so nothing changes there. A tinted or clear Home Screen has no plate. Test: `src/glance/layouts.test.ts`.

A brand only takes the tag. The change reaches a phone with the next app build.
