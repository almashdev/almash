# Kit 0.99.7: the map and the trial balance say what they show (REQ-120)

Seen in the Simulator pictures of Ajar.

- `native-app/rn/LiveMap.tsx`: the app's map drew a group of 16 pins while the page said 0 visitors. The pins were orders and leads. A line under the map now says so: "On the map: 2 leads, 14 orders" (`onMap` in `live-map/model.ts`). The website has the same counts on its buttons.
- `ledger`: an account at zero had no figure in the trial balance, which reads as a fault. It now shows $0.00 (website, app, CSV and PDF).

**A brand:** nothing but the bump. Rollback: the previous version.
