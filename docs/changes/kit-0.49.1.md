# Kit 0.49.1: what a person copies never goes in the pill (REQ-095)

- A confirmation with a link, a code, a key or a long unbroken string stays on the page (`src/ui/fits-pill.ts`). The pill leaves after four seconds and cannot be selected, so a calendar link shown once was lost.
- `SaidOnce` tells Next about the cleaned address, so a second save that returns to the same page says so again.

Test: src/ui/fits-pill.test.ts
