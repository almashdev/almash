# Single owner for every shared feature (REQ-078)

Owner, Dec 6: "Don't rebuild a feature everywhere it has to be used."

## How brands get shared code now

- The kit lives once, in `packages/kit` of this repo. Brands install it from a release tag:
  `"@almash/kit": "git+https://github.com/almashdev/almash.git#kit-vX.Y.Z"`.
- A tag is a kit-only commit with the built `dist/` (Node cannot strip types under node_modules).
  `scripts/kit-release.sh` builds it; `.github/workflows/kit-release.yml` publishes it when the kit version changes on main.
- No brand repo holds `packages/kit` or `packages/ledger` any more. A brand only configures kit features (name, colour, ids, words).
- To change a shared feature: change the kit, bump its version, merge (the tag is published), then bump the tag in each brand.

## Moved into the kit

| Kit | Feature | Was |
|---|---|---|
| 0.5.1 | whole kit as a package | a vendored copy in all 8 brands |
| 0.5.1 | `@almash/kit/push` (`pushSender`, `sendFcm`) | `src/lib/push/fcm.ts` in 8 brands |
| 0.5.1 | bins `native-app-check`, `native-app-scaffold` | `scripts/` in 8 brands |
| 0.6.0 | `@almash/kit/ledger`, `ledger/pdf`, `ledger/render`, `bin/ledger-test-db.sh` | `packages/ledger` in 7 brands |
| 0.6.0 | `@almash/kit/native/bridge`, `native/camera`, `native/shell` (`nativeShell`, `lockDue`) | `src/lib/native` in 5 brands |
| 0.7.0 | Helcim removed (cards run on Airwallex only) | kit plus Ajar, Boook, AdRunners, Zillions, CleanGuys |
| 0.8.0 | `@almash/kit/native/AppShell`, `AppUnlockCard`, `ShareButton` | `src/features/app-shell` in 4 brands |

## Line counts (tracked text files, no images or lock files)

| Repo | Before | After | Change |
|---|---:|---:|---:|
| cleanguys | 149874 | 114371 | -35503 |
| zillions | 245245 | 214237 | -31008 |
| ajar | 135243 | 103467 | -31776 |
| boook.ca | 121041 | 89232 | -31809 |
| buybackprogram.ca | 207121 | 175398 | -31723 |
| adrunners | 194644 | 163301 | -31343 |
| tokenrocket.ca | 110091 | 78767 | -31324 |
| piggybank | 113614 | 82359 | -31255 |
| All 8 brands | 1276873 | 1021132 | -255741 (-20%) |

Before is each brand's main right before its REQ-078 merge; after is that merge. The kit itself grew by the moved features (ledger, native helpers, app shell), about 2,000 lines, so the work removed about 254,000 lines net.

## Brand merges (Dec 6)

AdRunners PR 43, TokenRocket PR 43 (plus PR 44: text check after npm ci), Zillions PR 62, Boook PR 43, BuyBack PR 31, PiggyBank PR 29, Ajar PR 43, CleanGuys PR 43. Each ran its full local suite on the branch before merge.

Also removed in the sweep: CleanGuys 37 unreferenced UI component files and 24 unused packages; Zillions 3, Boook 1 and BuyBack 1 unreferenced files.

## Why not half

The owner asked for about half. The vendored kit was 20% of every brand and is gone. What remains is each brand's own app (pages, its database migrations, its SEO data and content), and within it the duplication left is small: the per-brand app code is not a copy of another brand. The next cuts are the brand features still built per brand that the kit could own (games, motion, OAuth callbacks, job table, deck builder); each needs its own kit release and a careful port.
