# CarmaCars to Almash port, Dec 12 to Dec 22 (REQ-112)

Source: CarmaCars release/train4z36 (REQ-1177 onward) plus the coordinator list. All 8 brands are on kit 0.45.1. Class: PORTED, BUILD (kit first, brands configure), BRAND (per-brand wiring only), N/A (car-only or CarmaCars-only), HELD (wait until live and proven on CarmaCars).
"Per brand" means Zillions, Ajar, CleanGuys, Boook, AdRunners, BuyBack, TokenRocket, PiggyBank. PiggyBank and TokenRocket never get Airwallex. AdRunners, BuyBack, TokenRocket and PiggyBank merge but do not go live before the owner domain or server steps.

| CarmaCars REQ | Change | Class | Where / why |
|---|---|---|---|
| 1190 | Speak into long text boxes | BUILD, kit 0.46.0 | packages/kit/src/dictation (this PR). Brands then mount VoiceEnhancer and add the route. |
| 1096 (Dec 22 fix) | Private link keys stay out of page copies, live visitors, chat and error logs | BUILD, kit 0.46.1 | `storedPath` in packages/kit/src/track/shared.ts; Lens and chat use it; each brand's own track, error, form and game routes pass their page through it. |
| 1247, 1248 | Alerts grouped by person; hot visitor score, colour, reasons | BUILD, kit 0.47.0 | `alerts/list` and `sql/hot-reasons`; each brand puts it on its staff alerts page. |
| 1249, 1254 | One lead dashboard; game stats by day, 7, 30, 90 days, all time, chart | BUILD, kit 0.47.0 | `lead-dashboard` and `sql/lead-dashboard`; each brand names its leads, wins and plays. |
| 1250 | Cookie jar game | PORTED | kit 0.45.0 (REQ-111). |
| 1178 | One layer order, draggable call notes | PORTED (hub 0029) | The hub call pop-up and phone sit above the guide card; kit `ui/useLayerDrag.ts`. Brands have no call pop-up. |
| 1233 | Call pop-up: caller name links to profile, booking numbers show, no Edit | PORTED (hub 0029) | hub/src/components/CallPanel.tsx. It never had an Edit button; item numbers were already listed. |
| 1228 | Texts wait for Quo credits, never sent late | PORTED (hub 0029) | Also fixed: the hub refused every automatic text from the brands. |
| 1240, 1187 | One combined menu for staff with two portals | N/A | The hub has one menu built from every business a person works (`hub/src/app/(portal)/layout.tsx`); each brand has one staff portal. |
| 1229, 1217, 1218, 1220 | Role agents answer on text, WhatsApp, Instagram, Messenger; find work themselves | BUILD | agents/ and REQ-099, REQ-102 exist (email and portal). Channels beyond email not built; WhatsApp to the owner is N/A until a brand has a WhatsApp group. |
| 1173 | Reply watch | PORTED | REQ-108. |
| 1245, 1246 | Lens works, Open in visitors | PORTED for Boook, CleanGuys, TokenRocket (kit 0.41.1). BRAND for Ajar, Zillions, BuyBack, AdRunners | Needs a cookie notice first. Re-check the 1245 fixes (frame hash, heat map note) against kit lens. |
| 1229 (Google), 1188 | Be the first AI answer after an accident | N/A | Car accident help only. |
| 1229 core update | Page freshness | PORTED | REQ-110. |
| 1201, 1059 | Data checks and zero-errors job | PORTED, data checks kit 0.42.0 on all 8 | Zero-errors job spreading to brands: BRAND, not yet checked per brand. |
| 1204, 1226 | Townhall locks | N/A | Brand staff are in the hub; hub has no townhall lock. Academy hold: check REQ-786 port. |
| 1224 | Field jobs reach a person | N/A | Only CleanGuys has field work; its jobs go through its own routing. Check on CleanGuys. |
| 1239 | Field staff upload receipts | N/A | No field staff expenses in brands. |
| 1251 | App pull to refresh | PORTED | kit native-app pull-actions. |
| 1191 | iPhone top bar, Live Activities, push-to-start | BUILD | kit ui pill exists; native Live Activities not built in brand apps. Needs the Apple account steps. |
| 1252, 1253, 1185 | App cutout animation, Admin app redesign, homepage cars | N/A | Car imagery and CarmaCars app screens. |
| 1179, 1180 | Wallet passes | PORTED for stamp card (kit wallet). Booking, incident, owner, commission passes N/A |
| 1182, 1199 | Index on other engines, Google Business Profile | PORTED as REQ-109 matrix | Owner clicks listed there. |
| 1186, 1202, 1203, 1206, 1207, 1235, 1236, 1241, 1243, 1244, 1242, 1189, 1227 | Insurer rentals, offers, car swaps, registration upload, item back check | N/A | Car rental only. Boook and Ajar list CarmaCars cars through the fleet API (REQ-104), they do not run bookings. |
| 1268 | No offer or booking on an item that is still out | BRAND: Ajar, Boook | A rental past its return day, or a guest still checked in past check-out, frees the days today (`app.units_free`, `app.date_conflicts`). The others rent nothing out. |
| 1225, 1258, 1259, 1260, 1261, 1262, 1263 | Payouts, payroll, owner insurance batches | HELD | Port only after live and proven on CarmaCars (coordinator, Dec 22). |
| 1255, 1215 | Partner WhatsApp posts | N/A | Partner cars only. |
| 1264 to 1267 | Contacts and call helper for business accounts | BUILD | Source is not on train4z36; read it from the owning branch, then build in the kit (hub contacts). |
| WhatsApp member tags (276, 932) | Staff access tied to WhatsApp tags | N/A | CarmaCars staff only. Almash staff sign in through the hub. |
| System emails handled automatically | Inbox sweep and junk sender filter | BUILD | Hub mailbox rules; source not on 4z36. |
| 1234 | One owner per UI component, lint rules | BUILD | Kit lint exists (REQ-078 single owner); add the adaptive layout rules. |
| 1195 | Process rules | PORTED | In repo CLAUDE.md working rules. |
| 1210 | New company address | N/A | CarmaCars only. |
| 1237 | Airwallex setup check | N/A for brands without Airwallex | See REQ-088 for the six brands that have it. |
