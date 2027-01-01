# Kit 0.121.9: the finger presses rows, tabs and switches, and a thank-you starts no request (REQ-120, REQ-145)

- `assets/sim-hand/Hand.swift` looked only for buttons. To the iPhone a row that opens a page is a link, a chip or a tab is another kind and a switch is its own, so a film or a test could not follow a person's way through an app. `tap` and `press` now find them all; a button with the same words still comes first.
- Chat: an answer that only held the word "email" ("We email you a proof") counted as a question for the visitor's details. With the details already known, the next "ok thank you" started a request nobody asked for. Only a line that really asks counts now (`chat/rules.ts`).
- Wanted by every brand that tells the chat who the signed-in customer is (Zillions: `fromCustomer` in `src/server/chat.ts`). That brand also deletes the kept chat on sign-out, so the next person on the device does not read it.
- A brand's steps: take the tag. No migration.
