# CarmaCars to Almash port matrix (REQ-103, CarmaCars REQ-1177), Dec 18 2026

Source: CarmaCars REQs asked Dec 6 to Dec 14 with status done or in progress (179), from docs/owner/requirements.md on claude/project-thread-ejv8qd. Class: KIT = reusable by two or more brands, build once in @almash/kit; N/A = CarmaCars-only (cars, owners, renters, money rules); BRAND = per brand content. Kit state is a keyword search of packages/kit/src (kit 0.32.1): a hit is a lead, not proof; each KIT row is checked at file level before its build.

| CarmaCars REQ | Title | Class | Kit hits (keyword) |
|---|---|---|---|
| REQ-797 | The portal top bar has few buttons; the rest sit in one menu | KIT | site-menu: site-menu/index.ts, site-menu/SiteMenu.tsx |
| REQ-813 | The bottom buttons stay pinned to the bottom of the screen on a phone | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-789 | Only mandatory tests, and an AI review that fixes reds before a deploy | KIT | ci: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-795 | The guides and the academy match the screens after the combined release (train 3) | KIT | guides: sql/learn.sql.tmpl, sql/tests/07_learn.sql, index.ts |
| REQ-785 | Googlebot never meets a server error | KIT | crawl: sql/crawl-watch.sql.tmpl, sql/tests/20_crawl_watch.sql, sql/gsc.sql.tmpl |
| REQ-786 | Hands-on practice runs per role in the academy, required before the portal opens | KIT | learn: investor/feed.ts, investor/README.md, investor/investor.css |
| REQ-787 | Admin and staff book calls with each other and with owner leads, on the platform | KIT | calls: investor/investor.test.ts, sql/hub-bridge.sql.tmpl, sql/door.sql.tmpl |
| REQ-790 | Single-owner codebase: one owner per concern, remove junk, cut the code | KIT | single-owner: none |
| REQ-791 | Build a feature once and reuse it everywhere | KIT | single-owner: none |
| REQ-794 | Practice runs show both sides (renter and staff), each coverage type and every major action of each role | KIT | learn: investor/feed.ts, investor/README.md, investor/investor.css |
| REQ-802 | Car card buttons must never be blank white pills | KIT | button-motion: ui/button-motion.test.ts, ui/button-motion-math.ts, ui/README.md |
| REQ-793 | All payouts go out through Airwallex: staff, partners and owners, approved at the Sunday Admin call | N/A | |
| REQ-792 | Rebuild the owner pre-authorized bank debit on Airwallex | N/A | |
| REQ-809 | An event page's venue can be corrected in Admin | N/A | |
| REQ-805 | The lead page opens fast (Admin and staff) | KIT | live: investor/feed.ts, investor/investor.test.ts, investor/portal.ts |
| REQ-806 | Admin and staff pages stay fast under many tabs | KIT | live: investor/feed.ts, investor/investor.test.ts, investor/portal.ts |
| REQ-807 | The server's own AI does not burn the CPU on calls that keep timing out | KIT | ai: investor/index.ts, investor/feed.ts, investor/README.md |
| REQ-800 | An Admin can allow two live bookings on the same car at the same time | N/A | |
| REQ-812 | Each Airwallex payment carries the booking's facts for fraud checks and disputes | N/A | |
| REQ-808 | The model's name sits behind the first photo of every car, and an Admin can set the word | N/A | |
| REQ-814 | Automatic codes never become leads | KIT | leads: sql/signals.sql.tmpl, sql/telephony.sql.tmpl, sql/booking.sql.tmpl |
| REQ-815 | SEO pages are organized visual data layouts, not a wall of questions | KIT | seo-viz: place-data/index.ts, place-data/README.md, place-data/types.ts |
| REQ-827 | SEO pages never put text past the side of the screen | KIT | seo-viz: place-data/index.ts, place-data/README.md, place-data/types.ts |
| REQ-824 | A quiet blog on every business except PiggyBank, human in voice, linking the other businesses | KIT | blog: sql/blog.sql.tmpl, blog/index.ts, blog/seed.ts |
| REQ-825 | Rental companies in the US and Canada find CarmaCars and sign up as partners | N/A | |
| REQ-820 | Changing fees or coverage on a booking never makes the price jump | N/A | |
| REQ-821 | No black screen before the homepage logo animation | N/A | |
| REQ-828 | No business has more than 5 billion SEO pages (CarmaCars vehicle pages) | N/A | |
| REQ-816 | Switching protection is one clear step: the options side by side with the price change | N/A | |
| REQ-817 | Admin To do is short: areas, an urgency filter, counts, the rest folded | N/A | |
| REQ-818 | The booking Overview is short: one summary at the top, no repeats, the rest folded | N/A | |
| REQ-819 | Sending back an offer to a request is a short guided flow | N/A | |
| REQ-826 | Menus balanced across CarmaCars and the Almash brands | KIT | site-menu: site-menu/index.ts, site-menu/SiteMenu.tsx |
| REQ-829 | Pages and jobs that fail with "busy" or on a duplicate heal themselves, and the lead page stops filling the pool | KIT | heal: sql/crawl-watch.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-830 | The live chat contact prompt waits, can be dismissed, and is never hidden | KIT | cookie-bar: ui/cookie-bar.test.ts, ui/CookieBar.tsx |
| REQ-845 | Pull down on a list to reveal actions (Dec 7 2026) | KIT | pull-actions: native-app/rn/PullActions.tsx, native-app/pull-actions.test.ts, native-app/README.md |
| REQ-850 | Payment links from the API are the website pay page (Dec 9 2026) | N/A | |
| REQ-846 | Design tips from the UI/UX reel (Dec 10 2026) | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-857 | Trains stop going red for avoidable reasons (Dec 11 2026) | KIT | ci: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-998 | The app looks and works like an app, not the website inside it (Dec 11 2026) | N/A | |
| REQ-1025 | Unpaid statements roll into the next one; insurance is billed from a car's first rental and, if not collected, deducted on the statement (Dec 12 2026) | N/A | |
| REQ-997 | Partners we rent cars from (01 Motors, Sauga City): what we pay is a cost per booking, not a share (Dec 11 2026) | N/A | |
| REQ-989 | Partner portals: invite links, own cars and prices, availability, rules, insurance and agreements (Mahad doc 2 edit 31, Dec 11 2026) | N/A | |
| REQ-981 | The first and last month is charged once per car; then the monthly Insurance Fee (Dec 11 2026) | N/A | |
| REQ-972 | Insurance replacements stay out of owner bookings and need a warning before an owner is told (Mahad doc 2 edits 10 and 23, Dec 11 2026) | N/A | |
| REQ-975 | Insurance replacements: authorized rate vs entered rate, with an authorization history (Mahad doc 2 edit 24, Dec 7 2026) | N/A | |
| REQ-971 | Owner portal Next step card is readable in light and dark mode (Mahad doc 2 edit 11, Dec 11 2026) | N/A | |
| REQ-851 | Grow indexed pages on Google and Brave (Dec 11 2026) | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-858 | Removed pages move to their closest live page (Dec 11 2026) | KIT | removed-pages: seo/README.md, seo/removed-pages.test.ts, seo/removed-pages-next.ts |
| REQ-1120 | Handover photo catch-up built into the site and the app (Dec 12 2026) | N/A | |
| REQ-1103 | Urgent only when a real person is waiting (Dec 12 2026) | KIT | alerts: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1087 | Alerts say one thing once, and name groups, never people (Dec 12 2026) | KIT | alerts: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1079 | The landing pages' snapshot job stops failing (Dec 12 2026) | KIT | platform: investor/feed.ts, investor/README.md, investor/portal.ts |
| REQ-1053 | Staff reads never fail as "busy" because of the Messages list (Dec 12 2026) | KIT | live: investor/feed.ts, investor/investor.test.ts, investor/portal.ts |
| REQ-1147 | An earlier payout brought forward shows as merged into the later payout, never cancelled or paid twice (Dec 13 2026) | N/A | |
| REQ-1136 | An owner's referral share is paid each statement period on collected revenue, not only when the rental ends (Dec 13 2026) | N/A | |
| REQ-1135 | An extension entered as a fee is rental: the owner gets their share (Dec 13 2026) | N/A | |
| REQ-1127 | No manual taps for any owner: statements approve and payouts go out without an Admin click (Dec 13 2026) | N/A | |
| REQ-1061 | Owner statements approve themselves and owner payouts go out automatically once the owner is ready, with a monthly self-check (Dec 12 2026) | N/A | |
| REQ-1060 | Goodwill 20% management fee for Salah and Aditya, and every owner told their statements are updated (Dec 12 2026) | N/A | |
| REQ-1055 | Owner ledger repair from the ground-up rebuild (Dec 12 2026) | N/A | |
| REQ-1054 | Every owner statement carries the unpaid balance and the unpaid insurance by itself, and drafts refresh themselves (Dec 12 2026) | N/A | |
| REQ-1044 | View as buttons are always visible and work (Dec 12 2026) | N/A | |
| REQ-1043 | Back-entries are never stuck: partner car returns, Airwallex payments with no card, void, move a deposit, move a credit, e-Transfer screenshots (Dec 12 2026) | N/A | |
| REQ-1038 | Admin quick switcher into demo portals and the signed-out view (Dec 12 2026) | KIT | demo: sql/demo-data.sql.tmpl, seo/counts.test.ts, native/shell.test.ts |
| REQ-1039 | Every portal looks native, every button works, pull to refresh reveals a red backdrop with a new car each pull (Dec 12 2026) | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-861 | AI spend alert at US$5 a month (Dec 11 2026) | KIT | spend: sql/photo-render.sql.tmpl, sql/tests/19_chat.sql, sql/tests/10_bug_report.sql |
| REQ-862 | Signing and ID checks never wait on the AI (Dec 11 2026) | KIT | ai: investor/index.ts, investor/feed.ts, investor/README.md |
| REQ-976 | Record payments on the fly, split them and match the unmatched (Dec 11 2026) | N/A | |
| REQ-977 | Receipts sorted by category with reimbursements, and the monthly sync reminder (Dec 11 2026) | N/A | |
| REQ-978 | Invoices to anyone, a company claims section and full Airwallex pay links (Dec 11 2026) | N/A | |
| REQ-994 | Switch a regular request or offer into an insurance replacement (Dec 11 2026) | N/A | |
| REQ-1009 | Never email CAA again; record an insurer's payment on an invoice never sent (Dec 11 2026) | N/A | |
| REQ-982 | One Messages inbox that works like iMessage and WhatsApp (Mahad doc 2 edit 30) | KIT | messages: sql/self-heal.sql.tmpl, sql/tests/19_chat.sql, sql/chat.sql.tmpl |
| REQ-983 | Staff group chats and direct chats in the portal (Mahad doc 2 edit 30) | KIT | messages: sql/self-heal.sql.tmpl, sql/tests/19_chat.sql, sql/chat.sql.tmpl |
| REQ-984 | Simpler navigation in every portal (Mahad doc 2 edit 36) | KIT | site-menu: site-menu/index.ts, site-menu/SiteMenu.tsx |
| REQ-995 | The car drive-off always plays before the car page opens | N/A | |
| REQ-1000 | "A request is not a booking" is said once on each screen | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1008 | Staff pay is worked out every month and paid on the 10th | N/A | |
| REQ-1080 | Staff are paid what they are owed now, automatically, with no bank verification (Dec 12 2026) | N/A | |
| REQ-1114 | Staff who left but are still owed money can sign in to My pay only (Dec 12 2026) | N/A | |
| REQ-1130 | No salary without a signed staff agreement and clocked time (Dec 13 2026) | N/A | |
| REQ-1001 | Google spam policy: no list of cities in the footer (Dec 11 2026) | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-1002 | Pull down on web touch lists: action tray and branded car refresh (Dec 11 2026) | KIT | pull-actions: native-app/rn/PullActions.tsx, native-app/pull-actions.test.ts, native-app/README.md |
| REQ-1004 | Google spam update: freeze and judge (Dec 11 2026) | N/A | |
| REQ-1006 | Roast-my-app reel: spacing scale and fewer font sizes (Dec 11 2026) | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1012 | ServiceOntario form pages give the official form, never a data sheet | N/A | |
| REQ-1013 | The offers-expire scheduled job never fails on a missing To do rule | N/A | |
| REQ-1021 | Every past ask is proven live, and stays live | KIT | audit: investor/feed.ts, sql/hub-bridge.sql.tmpl, sql/steps.sql.tmpl |
| REQ-1027 | The Admin connector works a lead (note, status, handled, assign) | N/A | |
| REQ-1017 | Rotate home page cars and lead with edited photos (Dec 12 2026) | N/A | |
| REQ-1014 | A page in the sitemap never answers 410 after a restart | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-1015 | A failing scheduled job makes one To do and one email, not one per run | KIT | platform: investor/feed.ts, investor/README.md, investor/portal.ts |
| REQ-1029 | Photo sorting stops asking the AI again and again (REQ-807) | N/A | |
| REQ-1030 | Debit only where the platform switch allows it (Airwallex) | N/A | |
| REQ-1031 | The app is named just CarmaCars and builds with Apple's newest SDK | N/A | |
| REQ-1032 | The car drive-off moves only the cut-out and takes under a second (Dec 7 2026) | N/A | |
| REQ-1033 | Check-in and check-out suggestions are a plain list (Dec 11 2026) | N/A | |
| REQ-1022 | Clear the open To do pile and stop it coming back | N/A | |
| REQ-1023 | A separate owner invoice for each charge, and one click to combine them into one master invoice | N/A | |
| REQ-1102 | The new-car email goes out only for a ready car: live, terms signed, studio photos made, with its picture | N/A | |
| REQ-1117 | Admin can undo a return recorded by mistake (booking goes back on rent) | N/A | |
| REQ-1073 | Admin pages read as visible to tools and screen readers (reveal animation never sits on the revamp scope) | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1057 | Connector closes every payment back-entry: void website rows with no money, deposits after return or by card, voided intents relinked, dated extensions | N/A | |
| REQ-834 | Zero server errors while a deploy swaps the website build (Dec 12 2026) | KIT | heal: sql/crawl-watch.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1059 | Server errors at zero: no 5xx from deploys, connector floods or locked accounts (Dec 12 2026) | KIT | heal: sql/crawl-watch.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1056 | Owners choose: invoices off the payout, or pay them first and get the full payout | N/A | |
| REQ-1024 | Rideshare documents are staff-made: 2 to 12 hours, staff To do, upload, email when ready | N/A | |
| REQ-1018 | Vendor invoices we paid: auto-sorted to the car and owner, charged to the owner with a markup, never shown to owners (Dec 12 2026) | N/A | |
| REQ-1045 | Indexing plan, the rest: share by family, place rings, links to the best pages first, demand jobs | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-1047 | Licence upload is fast on a phone (Mahad doc 2 edit 3, Dec 12 2026) | N/A | |
| REQ-1048 | A deposit hold covers a rental longer than 7 days (Mahad doc 2 edit 5, Dec 12 2026) | N/A | |
| REQ-1049 | Staff join in-site meetings from their own portal (Mahad doc 2 edit 8, Dec 12 2026) | N/A | |
| REQ-1050 | Edit, Extend and Deposit buttons on the booking, with the effect shown before saving (Mahad doc 2 edit 33, Dec 12 2026) | N/A | |
| REQ-1034 | Fleet tracker shows one view at a time (Dec 12 2026) | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1035 | Declutter every portal page (Dec 12 2026) | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1036 | Never build overly informative pages again (Dec 12 2026) | KIT | lint: investor/feed.ts, ui/CookieBar.tsx, index.ts |
| REQ-1040 | Dispute every parking, toll and traffic ticket before paying it | N/A | |
| REQ-1041 | Every car has its plate on file (Dec 12 2026) | N/A | |
| REQ-1042 | What's new shows every update, and release updates reach the Team WhatsApp group from the server | KIT | whatsnew: investor/ui.tsx, whatsnew/WhatsNew.tsx, whatsnew/whatsnew.css |
| REQ-1065 | Upsell pop-ups while a rental is requested (Dec 12 2026) | KIT | upsell: blog/blog.test.ts |
| REQ-1066 | Book now says the Gold tier comes from completing the profile (Dec 12 2026) | KIT | rewards: none |
| REQ-1068 | A partner's car needs no plate (Dec 12 2026, amends REQ-1041) | N/A | |
| REQ-1070 | The FAQ answers every service, not only rentals (Dec 12 2026) | KIT | chat: sql/tests/19_chat.sql, sql/places.sql.tmpl, sql/chat.sql.tmpl |
| REQ-1077 | Emails, texts and notices match every change (Dec 12 2026) | KIT | email: investor/index.ts, investor/README.md, investor/investor.test.ts |
| REQ-1063 | Unmatched e-Transfers are looked at again after 3 days, matched when sure, and surfaced to the Admins | N/A | |
| REQ-1062 | A text nobody answers becomes a Sales lead | KIT | leads: sql/signals.sql.tmpl, sql/telephony.sql.tmpl, sql/booking.sql.tmpl |
| REQ-1067 | A toll inside a real rental goes to that renter; connector tie_toll | N/A | |
| REQ-1072 | Staff may send our own number and carmacars.ca emails; every other number and email stays blocked | N/A | |
| REQ-1074 | Preview as demo staff accounts are never suspended | KIT | demo: sql/demo-data.sql.tmpl, seo/counts.test.ts, native/shell.test.ts |
| REQ-1078 | Every staff car list and car picker is searchable and filters by owner and partner | N/A | |
| REQ-1069 | Every guide edit reaches production, and CI refuses one that does not | KIT | guides: sql/learn.sql.tmpl, sql/tests/07_learn.sql, index.ts |
| REQ-1095 | Live chat answers the common questions at once, in plain code | KIT | chat: sql/tests/19_chat.sql, sql/places.sql.tmpl, sql/chat.sql.tmpl |
| REQ-1093 | Real "Updated" dates and no exaggerated claims (Google rater guidelines, Dec 10 2026) | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-1086 | The live map shows everyone in a booking, everyone on the website and every active lead | N/A | |
| REQ-1098 | Every car photo and cutout carries its own metadata inside the file | N/A | |
| REQ-1089 | One editor once per page: Winter tire fee showed twice on the booking Money tab | KIT | ui: investor/feed.ts, investor/README.md, investor/investor.test.ts |
| REQ-1096 | Lens: see where visitors click, scroll and get stuck, built on our own site | KIT | lens: blog/lint.ts |
| REQ-1097 | Watch the page a live visitor is on, right now | KIT | lens: blog/lint.ts |
| REQ-1107 | Renters choose credit, debit or e-Transfer at checkout; the debit deposit fee goes on the rental | N/A | |
| REQ-1110 | Signing never waits for the signature check against the ID | N/A | |
| REQ-1111 | e-Transfers match by the sender's name and the amount owed | N/A | |
| REQ-1112 | e-Transfers also match by timing: a renter's screenshot and what is owed then | N/A | |
| REQ-1113 | The signature saves at once; the ID check never makes the signer wait (replaces REQ-723) | N/A | |
| REQ-1118 | Sauga City Rentals comparison SEO pages, the same as 01 Motors | N/A | |
| REQ-1121 | A total typed on the offer form is worked out at once, or says why it cannot be | N/A | |
| REQ-1115 | A card payment the bank authorized is never released because of its card type | N/A | |
| REQ-1116 | The app's To do page shows its tiles and buttons, and every page and click works on the app and the website (Dec 12 2026) | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-1125 | The site reads the Airwallex wallet balance itself and never sends a payout the wallet cannot cover (Dec 13 2026) | N/A | |
| REQ-1134 | Due-back reminders go by text and email, also to a renter who never verified a phone (Dec 13 2026) | KIT | email: investor/index.ts, investor/README.md, investor/investor.test.ts |
| REQ-1122 | The app uses the phone's own features for every role, on iPhone and Android | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-1123 | Home Screen and Lock Screen widgets, a Live Activity and the Dynamic Island for every role | KIT | widget: search/README.md, search/search.test.ts, whatsnew/README.md |
| REQ-1132 | Rewards and each role's most important places are bottom tabs in the app | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-1131 | Each app portal shows what that role needs, has the maps, and has every website feature | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-1133 | Every customer and staff notice has an app alert, and app alerts can replace texts and emails | KIT | push: investor/investor.test.ts, ai/ai.test.ts, places/index.ts |
| REQ-1140 | A paid booking's lines read paid everywhere, and what is owed comes from one figure (Dec 13 2026) | N/A | |
| REQ-1142 | Apple Hide My Email addresses on renter forms (Dec 13 2026) | KIT | hide-my: none |
| REQ-1143 | App Store review checklist from the 'get your app on the App Store today' reel (Dec 13 2026) | KIT | native-app: native-app/README.md |
| REQ-1144 | The app looks as polished as the website on every screen (Dec 13 2026) | KIT | native: sql/attest.sql.tmpl, ui/bug-overlay.ts, ui/README.md |
| REQ-1145 | Every lead gets an instant reply, then an answer, then the team, on every channel (Dec 13 2026) | KIT | chat: sql/tests/19_chat.sql, sql/places.sql.tmpl, sql/chat.sql.tmpl |
| REQ-1146 | An Admin removes a fee or the short-notice upcharge from a confirmed booking (Dec 13 2026) | N/A | |
| REQ-1148 | The role agents run on the company's server, not an office PC (Dec 13 2026) | KIT | agents: comms/calls.ts |
| REQ-1149 | No request is ever left not started | KIT | todo: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/payments.sql.tmpl |
| REQ-1150 | Gemini studio never picks a dead photo | N/A | |
| REQ-1152 | A failed bank debit set-up shows its real reason (Dec 14 2026) | N/A | |
| REQ-1153 | Win back Google indexing after the core and spam updates (Dec 14 2026) | KIT | seo: sql/tests/17_self_heal.sql, sql/gsc.sql.tmpl, index.ts |
| REQ-1154 | Every car card frames its photo edge to edge (Dec 14 2026) | N/A | |
| REQ-1155 | One spelling of each make in the filter, and a guard (Dec 14 2026) | N/A | |
| REQ-1156 | The car page title is the model only; the car code is the small line (Dec 14 2026) | N/A | |
| REQ-1157 | Sample covers drive off too (Dec 14 2026) | N/A | |
| REQ-1160 | Every car with a cutout is in the pull-to-refresh pool and the home cutouts (Dec 14 2026) | N/A | |
| REQ-1081 | An alert someone has seen leaves the main list; every alert stays under All alerts | KIT | alerts: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1082 | To do's of finished bookings close by themselves | KIT | todo: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/payments.sql.tmpl |
| REQ-1083 | A callback To do closes when the customer is called or texted back | KIT | todo: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/payments.sql.tmpl |
| REQ-1091 | Every To do type closes by itself, and a type without a rule cannot be added | KIT | todo: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/payments.sql.tmpl |
| REQ-1092 | Every existing car is marked insurer-confirmed | N/A | |
| REQ-1100 | One alert for one event: licence photos and live-chat lines | KIT | alerts: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/self-heal.sql.tmpl |
| REQ-1108 | Rentals nobody checked out complete by themselves so owners can be paid | KIT | todo: sql/steps.sql.tmpl, sql/site-errors.sql.tmpl, sql/payments.sql.tmpl |
| REQ-1129 | Field staff expense cards in Apple Pay, switched on only when needed (Dec 13 2026) | N/A | |

Counts: {'KIT': 84, 'N/A': 95, 'UNSORTED': 0}

## Verified gaps in the kit (Dec 18, grep of packages/kit/src, kit 0.33.0)
No file mentions: Apple Hide My Email (REQ-1142), an AI spend alert and stop (REQ-861), Lens click and scroll analytics and Watch (REQ-1096, 1097), upsell pop-ups (REQ-1065), voice dictation, instant lead reply (REQ-1145). Pull-to-refresh actions (REQ-845, 1002) exist in native-app/pull-actions. Auto-close exists for chats only; the To do auto-close rules (REQ-1082, 1083, 1091) are not in the kit.

## Blocker for the builds
The CarmaCars checkout in this session is the small `main` (no REQ-861, 1096 or 1065 code). The implementations sit on CarmaCars train and thread branches. Each build needs its source branch named by the coordinator before it can be ported; without it the build would be new code, not a port.
