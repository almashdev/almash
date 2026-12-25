# Kit 0.70.2: a page runs under the iPhone's home bar (REQ-120)

TokenRocket's Simulator pictures showed long pages cut in a hard line about 34 points above the bottom of the iPhone: the app padded the whole screen by the bottom safe area. `Screen` and `ViewScreen` now let iOS add that space inside the scrolling page, and only where the home bar covers it. The page runs to the edge and its last line still scrolls clear.

What a brand app does:

- On iOS, stop padding the bottom of a screen that holds a `Screen` or a `ViewScreen`. An app that still pads it looks as before: nothing is padded twice.
- On Android, keep the bottom padding. This setting is for iOS only.
- A screen that does not scroll (`scroll={false}`), or has a fixed bar at its bottom such as a chat, keeps its own bottom padding.
