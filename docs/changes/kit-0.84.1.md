# Kit 0.84.1: the app's Live map starts after its page (REQ-113)

The native street map takes the phone's drawing for a moment when it starts. On a slow device the whole page waited for it: a
picture from a real iPhone build showed the Visitors page with its heading only, still sliding in.

- `native-app/LiveMap`: the map's box is drawn at its full height at once, the map itself is mounted 450 ms later. The count,
  the list and the buttons are there from the start. Nothing moves when the map arrives.

Brands: take the tag, nothing else to change. An app needs its next store or over-the-air update to have it.
