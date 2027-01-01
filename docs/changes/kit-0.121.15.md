# Kit 0.121.15: the test finger works on the page itself on an opened iPhone Duo (REQ-120)

Released in 0.121.16, together with the iPhone Duo fix.

- Old: the finger touched places on the screen. On an opened Duo those places are not where the page is: 60 strokes did not move Ajar's listing form, and no photo of the phone's picker was chosen (Ajar run 53164031121, Jan 1).
- New: when a stroke along the side moves nothing, the finger swipes on the page itself. It taps the photo, not the place where the photo stands, and never presses the picker's own tabs in place of its tick.
- Only the test tool changed. Nothing in any app is different. Proof on the Simulator comes with Ajar's next Duo run.
