# Kit 0.121.33: a press after a refusal is sent (REQ-149)

- `ui/one-press.ts`: when the form has refused since the first press (a new `role="alert"` inside the form), nothing was sent, so the same button counts again at once. CleanGuys' browser tests found it: a refused "Delete my account", the cause solved, pressed again.
- An answer that says it worked does not open the way: a fast server says "Sent." in the middle of a double press, and the second email would leave after all. A test that presses the same button twice on purpose waits half a second (`DOUBLE_PRESS_MS`).
- A brand's steps: take this tag. No migration.
