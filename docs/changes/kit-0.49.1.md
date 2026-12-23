# Kit 0.49.1: what a person copies never goes in the pill (REQ-095)

- A confirmation with a link, a code, a key or a long unbroken string stays on the page (`src/ui/fits-pill.ts`). The pill leaves after four seconds and cannot be selected, so a calendar link shown once was lost.
- `SaidOnce` tells Next about the cleaned address, so a second save that returns to the same page says so again.
- Shared links show their picture: the share image is a PNG again. The kit's own import of `next/og` never resolved in the built server, so every brand but AdRunners answered with an SVG that chat apps and social networks do not show. The route now passes `ImageResponse`.
- The share image can draw the brand's own logo (`ogHandler({ logo })`), and `almash-component-rules` fails when the site builder's starter icon is still the tab, phone or share icon (REQ-090): Boook, AdRunners and TokenRocket still had it on iPhones.

Test: src/lint/component-rules.test.ts, src/seo/seo.test.ts, src/ui/fits-pill.test.ts
