# A rule per surface (REQ-117)

Each brand's colours, type and voice apply on five surfaces. State on Dec 24, from the brand repos' `package.json`, workflows and tests.

| Surface | Rule | Check that enforces it | Gap |
|---|---|---|---|
| Web (public site) | design-rules-reels.md; the brand's tokens file | `almash-component-rules` (owners, 320 px widths, builder icons) in all 7; `almash-seo-overflow` (zillions, cleanguys, buybackprogram.ca); `tests/lint/design-rules.test.mjs` (ajar, boook.ca) | **No motion, colour or input-size check in zillions, cleanguys, adrunners, buybackprogram.ca, tokenrocket.ca. No check of web colours against a brand sheet anywhere: the web tokens are the source.** |
| Email | The business's own name, colours, sender and footer (CLAUDE.md, Email branding) | `themeProblems(html, theme)` from `@almash/kit/email` (kit 0.52.0) | **No brand calls it yet.** Brands have email tests; this work did not verify that they check colours. |
| Phone app | design-rules-reels.md; the same tokens as the site; kit `native-app` components | `almash-native-style` (kit 0.52.0), plus `almash-native-app-check` and `almash-native-parity` | **Not in any brand's CI yet.** It reads the brand's `apps/`, not the kit's own components in `node_modules`. |
| Portal (staff, customer, Admin) | The web rule; daily tables get no entrance motion | Same checks as Web (same source tree) | **No check is specific to portals.** The kit has `almash-portal-widgets-width`; none of the 7 brands' CI names it. |
| Share image (`/og`) | Brand name, logo and colours (`@almash/kit/seo` `ogSvg`) | None for brand. `almash-seo-audit` runs in ajar and buybackprogram.ca; zillions `white-label.test.ts` covers its own | **No kit check that a share image carries the brand's colour and logo.** |

## Adopt the phone app check (per brand, after the kit tag)

1. Bump `@almash/kit` to `kit-v0.52.0`, then once: `npx almash-native-style --update --init` and commit `scripts/native-style.baseline.json`.
2. Add one line to CI: `npx almash-native-style`. The baseline holds today's findings, so only new ones fail. Fix them and run `--update` to shrink it.

A brand whose tokens file or names differ adds `apps/<brand>-native/native-style.json` (`css`, `theme`, `light`, `dark`: theme name to web custom property). `// style-allow: reason` lets one line through.

## Phone app rules

`colour` (literals only in src/theme.ts, tokens.ts or brand.ts; black shadows and scrims pass), `token` (theme equals web), `type` (sizes 13, 16, 17, 20, 26, 34 plus the theme's own; weights 400 to 700), `touch` (44), `button` (shared Button), `truncate` (one-line Text in a row can shrink), `width` (no fixed 320 or more without maxWidth), `dash`, `label` (icon-only pressables), `brand` (no other business), `motion` (Reduce Motion).

It reads source text, so it misses sizes built from variables, a Reduce Motion check that does not use the value, and words drawn by custom components.
