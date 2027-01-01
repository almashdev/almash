# Kit 0.121.6: the finger scrolls and picks a photo on an open iPhone Duo (REQ-120)

- Two faults of the test tool, both found in Ajar's run of Jan 1 on the open Duo. The app was right.
- The page that scrolls starts beside the edge of the open screen. The finger went down left of it, so the page did not move and a low field was "not on the page". It now goes down at the side of the page itself.
- The app has pictures of its own called "Photo 1". The finger took one of them for a photo of the phone's picker, tapped while the picker was still loading, and no photo was sent. It now takes only the picker's photos, and only a button that can be pressed.
- Only `assets/sim-hand/Hand.swift` changes. A brand takes the tag before its next run on an open Duo.
