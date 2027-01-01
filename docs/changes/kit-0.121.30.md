# Kit 0.121.30: a right second press is never lost (REQ-149)

- `ui/one-press.ts`: 0.121.29 dropped every second press of the same button within 800 ms, also a right one: the form said "Tick the box", the box was ticked, and Send did nothing and said nothing. The same for one button that serves Next and then Send. CleanGuys' browser tests found it.
- Now a second press counts as soon as anything was typed, ticked or pressed elsewhere in between, or the form shows other boxes (its next step). Only a true double press, within half a second and with nothing changed, is still sent once.
- No brand should take 0.121.29. A brand's steps: take this tag. No migration. No `data-again` is needed on a Next button.
