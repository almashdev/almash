# @almash/kit/lint
Copy rules (positive wording, no long dashes), `copylint.mjs` over page text, and `crawl.mjs` for link checks. Wire up: a CI step per ci/ci.yml; the business's own banned phrases go in its config.

`almash-component-rules` (bin/component-rules.mjs, part of a brand's `npm run lint`): one owner per UI component, and no fixed width of 320px or more.
