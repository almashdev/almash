# @almash/kit/lint
Copy rules (positive wording, no long dashes), `copylint.mjs` over page text, and `crawl.mjs` for link checks. Wire up: a CI step per ci/ci.yml; the business's own banned phrases go in its config.

`almash-component-rules` (bin/component-rules.mjs, part of a brand's `npm run lint`): one owner per UI component, no fixed width of 320px or more, and no class name that starts with `ad-` (ad blockers hide `.ad-card`, `.ad-head`, `.ad-table` and more; use `adm-`). Ids, test ids and slugs are not looked at. A server file may not import a value (a string, a list, a helper) from a 'use client' file (client-value): components and types are fine.

`almash-density-rules` (bin/density-rules.mjs, part of `npm run lint`): calm portal pages. One short line under a heading, no wall of text, one short sentence for an empty list, at most 4 tiles a row and 8 cards a page. Known breaches sit in `scripts/density-rules.baseline.json`, which only shrinks.
