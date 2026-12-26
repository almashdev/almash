# Kit 0.109.2: the small iPhone widget no longer cuts its title beside a chip (REQ-120)

**Fault.** The small widget of a print shop read "Your..." beside the chip "New job". Title and chip together measured just under the limit, so both were drawn and the title was cut.

**Now** (`native-app/rn/glance/home-ios.tsx`): the limit is a little lower, so this pair shows the brand's icon and the whole chip. Test: `src/glance/layouts.test.ts`.

A brand only takes the tag. The change reaches a phone with the next app build.
