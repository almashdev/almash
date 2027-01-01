# Kit 0.121.2: the finger finds a field far down a page, and a photo that is drawn anew (REQ-120)

- Found by Ajar's run on the iPhone Duo (Jan 1): a field low on a long page was "not on the page", because the app draws that part only when a finger comes near it. The finger now goes down the page before it gives up.
- The phone's photo picker draws its photos twice; the finger asked for one that was already gone and stopped, so no upload was proven on an open Duo. It now waits until their number stands still and passes over one that went away.
- Only the test tool changes (`bin/sim-hand.mjs`, `assets/sim-hand/Hand.swift`). A brand's steps: take the tag before its next Simulator run.
