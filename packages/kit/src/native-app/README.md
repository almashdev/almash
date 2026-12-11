# native-app (REQ-094)

One native foundation for every brand app. A brand app configures it (theme tokens, API paths, screens) and never copies it.

- `pull-actions.ts`, `api-core.ts`, `parity.ts`: pure TypeScript, tested with `npm test`.
- `rn/theme.tsx`: `ThemeProvider` with the brand's light and dark colours, motion, spacing, type, reduced motion.
- `rn/ui.tsx`: Button, Field, Screen, Card, Row, Badge, Photo, Skeleton, Empty, Sheet, Reveal, Pressy.
- `rn/PullActions.tsx`: `PullActionsList`, a list that refreshes, shows search or opens an action tray on a longer pull.
- `signin.ts`: staff sign-in through the phone browser with PKCE. `marketing.ts`, `rn/Marketing.tsx`: the hero, showcase, marquee, places map, timeline and footer blocks (a live map when the brand app has react-native-maps, else a list).
- `view.ts`, `view-registry.ts`, `rn/Blocks.tsx`, `rn/ViewScreen.tsx`: the view document. The brand server answers GET /api/m/v1/v/<path> with a ViewDoc (blocks, forms, pull actions, live reload) from one registry; the app draws it with `ViewScreen`. This makes every site page and portal screen a native screen without one hand-written screen each.
- Files, maps and hand-offs (kit 0.21): the view document also carries a `file` form field (document picker, sent as multipart), `ActResult.file` (a signed link the app saves and shares), `ActResult.handoff` (a consent screen in the phone's own browser, finished by a universal link), an image `fit`, a `qr` block and a visitor `map` block. `files-logic.ts` and `handoff-logic.ts` are pure and tested. In the app, `createUpload` (`rn/files.ts`) and `createHandoff` (`rn/handoff.ts`) take the brand's API base, token, secure-store key and callback link, and are passed to `ViewScreen` as `upload` and `startHandoff`. `expo-document-picker`, `expo-file-system`, `expo-sharing`, `expo-secure-store` and `react-native-svg` are optional peers: a brand without one still builds, and the matching feature says so in plain words (the map falls back to a list).
- `rn/PortalShell.tsx`: portals (customer, partner, staff roles, Admin) with tabs, switched by the person's roles.
- `bin/native-parity-check.mjs` (`almash-native-parity <brand>`): every site page in `src/app` must map to a native screen in `apps/<brand>-native/parity.json`, or to `none: <reason>`; fails on any WebView shell.

Brand wiring: `import { ThemeProvider } from '@almash/kit/native-app/theme'`, `import { Button } from '@almash/kit/native-app/ui'`. The rn files import react-native and expo-haptics, so only an Expo app imports them.
- Content blocks (kit 0.25): `table`, `bars`, `divider`, `rich` (inline bold and links), `section`, `panel`, `bullets` (bullets or checks), `custom` (a brand part by key: pass `custom={{ calculator: (props, { go, run }) => <Calc .../> }}` to `ViewScreen`; an unknown key says to update the app). Also `eyebrow` on headings, `icon` and `number` on `card`, `unit` on `stats` items.
