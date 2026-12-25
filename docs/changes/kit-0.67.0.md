# Kit 0.67.0: the app on a Simulator, signed in as every role (REQ-120)

- `bin/sim-look.mjs` (first built for CleanGuys): opens the main screens of every role in a brand's real app on the iPhone, iPad or iPhone Duo Simulator, keeps a picture of each and a video per role, and fails when the app stopped or a picture is missing.
- A brand adds: a demo address that answers `/__people` and `/__person?who=<role>` from its own test stack, an app entry for the Simulator build that keeps that sign-in, and a workflow that builds both on a Mac. Ajar's: `apps/ajar-native/scripts/sim/` and `.github/workflows/simulator-look.yml`. No secret and no live site is used.
