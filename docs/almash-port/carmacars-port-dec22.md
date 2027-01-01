# CarmaCars to Almash port, Dec 12 to Dec 22 (REQ-112)

Source: CarmaCars release/train4z36 (REQ-1177 onward) plus the coordinator list. The brands were on kit 0.45.1 when this started; the class below is the state on Dec 22 after kit 0.48.0. Class: PORTED, BUILD (kit first, brands configure), BRAND (per-brand wiring only), N/A (car-only or CarmaCars-only), HELD (wait until live and proven on CarmaCars).
"Per brand" means Zillions, Ajar, CleanGuys, Boook, AdRunners, BuyBack, TokenRocket, PiggyBank. PiggyBank and TokenRocket never get Airwallex. AdRunners, BuyBack, TokenRocket and PiggyBank merge but do not go live before the owner domain or server steps.

| CarmaCars REQ | Change | Class | Where / why |
|---|---|---|---|
| 1190 | Speak into long text boxes | PORTED (kit 0.46.0, all 8 brands) | Speak into any long text box: `packages/kit/src/dictation`, mounted once per brand with its own route. |
| 1096 (Dec 22 fix) | Private link keys stay out of page copies, live visitors, chat and error logs | PORTED (kit 0.46.1, all 8 brands) | `storedPath` in packages/kit/src/track/shared.ts; Lens, chat, track, error, form and game routes pass their page through it. Stored private links counted on the four live sites: 0. |
| 1247, 1248 | Alerts grouped by person; hot visitor score, colour, reasons | PORTED (kit 0.47.0, all 8 brands) | `alerts/list` and `sql/hot-reasons` on each staff alerts page. |
| 1249, 1254 | One lead dashboard; game stats by day, 7, 30, 90 days, all time, chart | PORTED (kit 0.47.1, all 8 brands) | `lead-dashboard` on each staff Leads page; each brand names its leads, wins and plays in its own migration. PiggyBank shows it to administrators only, CleanGuys to administrators and Sales. |
| 1250 | Cookie jar game | PORTED | kit 0.45.0 (REQ-111). |
| 1178 | One layer order, draggable call notes | PORTED (hub 0029) | The hub call pop-up and phone sit above the guide card; kit `ui/useLayerDrag.ts`. Brands have no call pop-up. |
| 1233 | Call pop-up: caller name links to profile, booking numbers show, no Edit | PORTED (hub 0029) | hub/src/components/CallPanel.tsx. It never had an Edit button; item numbers were already listed. |
| 1228 | Texts wait for Quo credits, never sent late | PORTED (hub 0029) | Also fixed: the hub refused every automatic text from the brands. |
| 1240, 1187 | One combined menu for staff with two portals | N/A | The hub has one menu built from every business a person works (`hub/src/app/(portal)/layout.tsx`); each brand has one staff portal. |
| 1229, 1217, 1218, 1220 | Role agents answer on text, WhatsApp, Instagram, Messenger; find work themselves | WAITS | agents/ and REQ-099, REQ-102 exist (email and portal). The Almash agents are switched off to save the monthly credit (owner, Dec 22), so more channels wait until they are back on. |
| 1173 | Reply watch | PORTED | REQ-108. |
| 1245, 1246 | Lens works, Open in visitors | PORTED (kit 0.48.0) | Lens is on seven brands; REQ-103 keeps it off PiggyBank. A new watcher always gets a picture, a quick page copy is drawn, a page without clicks says so. |
| 1229 (Google), 1188 | Be the first AI answer after an accident | N/A | Car accident help only. |
| 1229 core update | Page freshness | PORTED | REQ-110. |
| 1201, 1059 | Data checks and zero-errors job | PORTED | Data checks: kit 0.42.0 on all 8. Zero errors: every brand logs page errors and has the heal job; the CarmaCars database API retries do not apply (the brands talk to Postgres directly) and migrations already wait at most 10 s for a lock (infra/pg/create-db.sql.tmpl). |
| 1204, 1226 | Townhall locks | N/A | Brand staff are in the hub and the hub has no townhall or inactivity lock. The kit academy gate (`app.learn_gate`, packages/kit/src/sql/learn.sql.tmpl) counts a passed section forever, so nobody is held for a lesson they passed. |
| 1224 | Field jobs reach a person | N/A | Only CleanGuys has field work, and it already does this: a crew is told when a job is given, moved or taken back (`app.job_schedule`, 0044), and Dispatch gets an urgent alert and a To-do when every offer is declined or closes (`app.job_sub_watch`, 0037). |
| 1239 | Field staff upload receipts | N/A | No field staff expenses in brands. |
| 1251 | App pull to refresh | PORTED | kit native-app pull-actions. |
| 1191 | iPhone top bar, Live Activities, push-to-start | WAITS | The kit pill exists. Live Activities need the Almash Apple account (owner step). |
| 1252, 1253, 1185 | App cutout animation, Admin app redesign, homepage cars | N/A | Car imagery and CarmaCars app screens. |
| 1179, 1180 | Wallet passes | PORTED for stamp card (kit wallet). Booking, incident, owner, commission passes N/A |
| 1182, 1199 | Index on other engines, Google Business Profile | PORTED as REQ-109 matrix | Owner clicks listed there. |
| 1186, 1202, 1203, 1206, 1207, 1235, 1236, 1241, 1243, 1244, 1242, 1189, 1227 | Insurer rentals, offers, car swaps, registration upload, item back check | N/A | Car rental only. Boook and Ajar list CarmaCars cars through the fleet API (REQ-104), they do not run bookings. |
| 1268 | No offer or booking on an item that is still out | PORTED: Ajar 0120, Boook 0094 | A rental past its return day, or a guest still checked in past check-out, keeps the days taken. The other six rent nothing out. |
| 1225, 1258, 1259, 1260, 1261, 1262, 1263 | Payouts, payroll, owner insurance batches | HELD | Port only after live and proven on CarmaCars (coordinator, Dec 22). |
| 1255, 1215 | Partner WhatsApp posts | N/A | Partner cars only. |
| 1264 to 1267 | Contacts and call helper for business accounts | HELD | CarmaCars migrations 7362 to 7365 are not live yet. Then build in the kit (hub contacts). |
| WhatsApp member tags (276, 932) | Staff access tied to WhatsApp tags | N/A | CarmaCars staff only. Almash staff sign in through the hub. |
| System emails handled automatically | Inbox sweep and junk sender filter | HELD | Port the hub mailbox rules once they are live and proven on CarmaCars. |
| 1234 | One owner per UI component, lint rules | PORTED (kit 0.48.0, all 8 brands) | `almash-component-rules` in every brand's `npm run lint`: one owner per component, no fixed width of 320px or more. Three duplicates fixed, no baseline needed. |
| 1195 | Process rules | PORTED | In repo CLAUDE.md working rules. |
| 1210 | New company address | N/A | CarmaCars only. |
| 1237 | Airwallex setup check | N/A for brands without Airwallex | See REQ-088 for the six brands that have it. |
| 1357, 1358 | Missed calls and voicemails answered, a person at once when needed | BUILT (hub 0037) | One place for every brand on the shared line; TokenRocket and PiggyBank have no line. Alerts to staff are on, texts to callers are off until the owner turns them on (Phone, Missed calls). Not ported: booking facts and the assistant's answers (the hub holds no business records), the email instead of a paused text. |

# Dec 24 to Dec 26 (REQ-112, REQ-103, REQ-120)

State on Dec 26, 09:00 UTC. LIVE means the site answers with that migration or later. MERGED means it is on main of a site that has not launched. A number in brackets is the pull request.

| Change | Ajar | Boook | CleanGuys | Zillions | AdRunners | BuyBack | TokenRocket | PiggyBank |
|---|---|---|---|---|---|---|---|---|
| Numbers that clear once seen, card pages that open again | LIVE (142) | LIVE (139, 135) | LIVE (121) | LIVE (147) | MERGED | MERGED (91) | MERGED (108) | MERGED (85) |
| Businesses claim their page (kit `claim`) | LIVE (142) | LIVE (139) | N/A | N/A | N/A | N/A | N/A | N/A |
| Many photos at once, sent in the background | LIVE (147) | LIVE (141) | LIVE (124) | LIVE (152) | MERGED | MERGED (92) | MERGED (110) | MERGED (88) |
| To dos: one for each person, closed by itself | LIVE (149) | LIVE (143) | LIVE (127) | LIVE (155) | MERGED (120) | MERGED (93) | MERGED (111) | MERGED (90) |
| Good to go before a start, exact ID fixes, deposits that wait for a person | LIVE (155) | LIVE (146) | LIVE (129) | LIVE (157, proofs) | MERGED (121) | MERGED (96) | MERGED (112, proposals) | N/A |
| Live map within seconds, website and app | LIVE (159) | LIVE (152) | LIVE (135) | LIVE (156) | MERGED | MERGED (99) | MERGED (117) | MERGED |
| One bar at the top of the app, with the iPhone fix of kit 0.95.1 | in the next app build (170) | in the next app build (162) | in the next app build (142) | in the next app build (171) | in the next app build (133) | in the next app build (107) | in the next app build (123) | in the next app build (102) |
| Up to 6 bug pictures in the background | LIVE (159) | LIVE (152) | LIVE (135) | LIVE (156) | MERGED | MERGED (99) | MERGED (117) | MERGED (95) |
| What the customer owes, a price that can change | LIVE (157) | LIVE (152) | LIVE (133) | LIVE (161) | MERGED (125) | not in this batch | MERGED (116) | N/A |
| Find, filter and sort every staff list, calm pages | LIVE | LIVE | LIVE | LIVE (168) | MERGED (128) | MERGED (102) | open (120) | MERGED (99) |
| Sales follow-up, undo for agents | LIVE | LIVE | LIVE | LIVE | MERGED (129) | MERGED | MERGED | MERGED (100) |
| App pages without a signal, typing by voice | in the next app build | in the next app build | in the next app build | in the next app build | in the next app build | in the next app build | open (118) | in the next app build |
| Documents to sign | LIVE (165) | LIVE (158) | LIVE (141) | LIVE (170) | MERGED (130) | MERGED (103) | open (121) | N/A |
| Supplier quotes side by side | N/A | LIVE | LIVE | LIVE | open (134) | N/A | N/A | N/A |
| Every page offered to search | LIVE (162) | LIVE (153) | LIVE (136) | LIVE (164) | MERGED (127) | MERGED (101) | open (119) | MERGED (97) |

Seen: a Simulator build of Zillions with kit 0.95.1 opened 166 iPhone pages, every staff list among them, with no error (told by the Zillions thread).

Not seen: the signed-in live map and the sending of bug pictures on the live sites (threads cannot sign in), and the bar on a real phone.

Left: TokenRocket 118, 119, 120 and 121 wait only for an iPhone build on a GitHub Mac or for the one before them; AdRunners 134 is in its checks. Holiday greetings (REQ-132) are switched off everywhere; TokenRocket 114 is still open.

# Dec 26, second half (REQ-136, REQ-137, REQ-141)

Every business repeated the investigations that led to the CarmaCars fixes, not only the fixes. The shared list has 42 questions; each business has one list of what was checked, found, fixed and when it was live. State on Dec 26, 19:00 UTC. LIVE, MERGED and the brackets mean the same as above.

| Change | Ajar | Boook | CleanGuys | Zillions | AdRunners | BuyBack | TokenRocket | PiggyBank |
|---|---|---|---|---|---|---|---|---|
| Every long drop-down list can be searched (kit 0.101.0) | LIVE | LIVE | LIVE | LIVE | MERGED | MERGED (111) | MERGED (127) | MERGED (111) |
| A typed price or discount is checked in the database | LIVE | LIVE | LIVE | LIVE | MERGED | not in this batch | MERGED (127) | not in this batch |
| Live chat shows cards; every chat answer arrives; one email leaves once (kit 0.105.0) | LIVE (191) | LIVE | LIVE (158) | LIVE | MERGED (146) | open (112) | LIVE | own chat |
| A burst of broken requests never brings an older build back (kit 0.108.2) | LIVE | LIVE | LIVE | LIVE | open (150) | built, after 113 | MERGED (136) | no such rule |
| A text held back at night is no wrong number | LIVE (196) | LIVE | goes by email | goes by email | goes by email | goes by email; the last case built, after 113 | no texts | no texts |
| A waiting chat's To do holds the person's last words and opens that chat | MERGED (199) | MERGED (186) | MERGED (166) | MERGED (191) | open (150) | built, after 113 | MERGED (140) | no such To do |
| The owner's name is taken out of new pull request descriptions | on | on | on | on | open (150) | on | on | on |

Lessons
- Read the last migration number on main again right before each merge, also when the check is green: seven changes were overtaken today and one number was used twice.
- A script that merges and then deploys stops when the merge is refused.
- "The newest row" in a test is read by an id, a time or the transaction, never by its place in the table (ctid): an automatic vacuum changes that.
- Not done yet: refunds, deposits and payouts by checklist. They wait until the CarmaCars version is live and reviewed; no real money moves.
