# Kit 0.138.0: the "what happens next" card in the phone apps (REQ-159)

A booking or order page in a phone app can now open with one card: the status, the one next step, who it waits on,
one button and a short step track. Each brand keeps its own colours. No server endpoint and no brand change.

- A brand server puts `nextStepCard({ status, step, waitsOn, action, track })` from `native-app/view` at the top of the page.
- The card uses blocks every app already draws, plus one new `track` block.
- Apps already on a phone draw the card and skip the track, which they do not know. The server needs no version check.
- The track shows once a brand app takes the kit tag.
