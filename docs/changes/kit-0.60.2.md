# Kit 0.60.2: What's new saves every dismissed note in one call (REQ-127)

- With several unseen notes, one call per note could be lost when the person opened another page at once, and the pop-up returned with the rest. `WhatsNew` now takes `onSeenAll(releases)`: one call with every release name.
No data changed. A brand passes `onSeenAll` when it takes 0.60.2. Without it nothing changes.
