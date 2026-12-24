# Phone app style findings, Dec 24 (REQ-117)

`node packages/kit/bin/native-style-check.mjs --report --list`, run in each brand's checkout (read only). No baseline: these are all current findings. Nothing in the brand repos changed.

| Brand | colour | token | type | touch | button | truncate | width | dash | label | brand | motion | total |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| ajar | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |
| zillions | 21 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 24 |
| cleanguys | 10 | 2 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 15 |
| boook.ca | 37 | 1 | 47 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 2 | 89 |
| adrunners | 20 | 0 | 9 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 30 |
| buybackprogram.ca | 32 | 0 | 12 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 45 |
| tokenrocket.ca | 38 | 4 | 6 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 48 |
| all | 159 | 7 | 80 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 4 | 252 |

No findings for truncate, width, dash, label or brand. That means this check found none, not that a person has looked at every screen.

## Top real problems per brand

Paths are in the brand repo, under `apps/<brand>-native/`.

**ajar**
- `App.tsx:36` picks dark mode by comparing the background with a literal `#0F1A17`. A theme change breaks it: use the theme's `dark` flag.

**zillions**
- `src/screens/Catalog.tsx:26`, `:31`, `src/screens/OrderByLink.tsx:88`: 11 pt text.
- `src/screens/ShopStore.tsx:22`, `:27`: brand red and black typed again instead of read from the theme.
- `src/screens/Product.tsx:17` (14 of the 21 colour findings are in this file): the product colour picker's swatches. This is data, not style: mark it `style-allow`.

**cleanguys**
- `src/brand.ts:5`: the app's background `#F7FAFA` and text `#10211F` differ from the site's `#FFFFFF` and `#000000`.
- `src/api/crew.ts:119`, `src/screens/crew/CrewSite.tsx:34`: status colours outside the theme, with no dark mode value.

**boook.ca**
- `src/theme.ts:8`: the app's background is warm paper `#F5F3F0`; the site's page is `#FFFFFF`.
- `src/screens/Flows/parts.tsx:102`, `:129`: sheets slide with Reduce Motion on. `:126`: a button drawn by hand.
- `src/screens/Content/PageBlocks.tsx:236`: a 40 pt target.
- 47 type findings: sizes from 10 to 56 across `src/screens/Flows`, `Content` and `Staff`. The app has no one type scale.

**adrunners**
- `src/screens/TermsGate.tsx:15`: the terms sheet slides with Reduce Motion on.
- `src/blocks/Home.tsx` (all 20 colour findings): the home screen carries its own palette.

**buybackprogram.ca**
- `src/screens/seller/Capture.tsx:50`: slides with Reduce Motion on.
- `src/screens/seller/SaleParts.tsx:20`, `:57`: 11 and 12 pt text.
- `src/screens/public/Estimator.tsx:66`, `Blocks.tsx:35`: navy and white typed again, so dark mode cannot change them.

**tokenrocket.ca**
- `src/theme.ts:6`: the dark theme differs from the site in red (`#EF4444` against `#DC2626`), background (`#0A0A0A` against `#020408`), text and accent (a 16% tint against solid red).
- The site is dark only (`src/app/layout.tsx:26`). The app also has a light theme that the site never shows: the owner decides whether the app follows the phone.
- `src/screens/SiteRocket.tsx`, `SiteHome.tsx` (36 of the 38 colour findings): landing art with its own colours.

## The kit's own shared phone components

The same rules on `packages/kit/src/native-app/rn`: `ui.tsx` slid its Sheet with Reduce Motion on (fixed in 0.50.0). Still open: colour literals in `Blocks.tsx`, `Marketing.tsx` and `VisitorMap.tsx` (dark hero and map art), and weight 800 in `Marketing.tsx`.

## One decision for the owner

Weight 800 is outside the kit scale but used for headlines in boook.ca, adrunners, cleanguys, tokenrocket.ca and the kit's own marketing blocks. Keep it a finding, or add 800 to the scale.
