# Kit 0.121.34: the test finger picks a photo again (REQ-120)

- PiggyBank's iPhone run (Jan 1) stopped at the phone's own photo picker: Apple's test tool called the first photo "not hittable" although nothing stood over it.
- `assets/sim-hand/Hand.swift` taps the photo's own middle when the tool refuses. It still follows the photo on an opened iPhone Duo.
- No app needs the tag. A workflow that pins the finger takes this commit.
