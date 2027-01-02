# Kit 0.121.36: the test finger is sure of its touch (REQ-120)

- Zillions' films (Jan 2) stopped on a busy Mac: a touch on a visible button was refused as "not hittable", and one on a choice was lost, so every later film missed its order.
- `assets/sim-hand/Hand.swift`: a button that Apple's tool refuses while it stands on the screen is touched in its middle, as a photo already is. `tap` and `press` take the words the page says afterwards, and touch again when they do not come (three times at most). Give no words to a button that sends something.
- No app needs the tag. A brand that films or walks its app with the finger takes it.
