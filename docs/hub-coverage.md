# Hub coverage: every business admin function and what the hub does with it

Made by `node scripts/hub-coverage.mjs --write` from the code of every business: its admin and staff pages, the door reads
each page uses and the reads it lets the hub call. Change the rules in the script, never this file by hand.
PiggyBank and CarmaCars are out of scope (hub spec section 0).

- **full**: done in the hub (read and act), with that business's own rules deciding.
- **read**: shown in the hub as the signed-in person; changes open the business page in one click (SSO, no second sign-in).
- **deep-link**: belongs in the business; the reason is given.
- **gap**: an Admin reads it daily and the hub cannot show it. The reason names what is missing and what closes it.

## Counts

| Business | Full | Read | Deep-link | Gap | Pages |
|---|---|---|---|---|---|
| Almash site | 4 | 6 | 5 | 1 | 16 |
| Zillions | 8 | 36 | 24 | 2 | 70 |
| CleanGuys | 10 | 30 | 24 | 6 | 70 |
| AdRunners | 7 | 19 | 29 | 4 | 59 |
| TokenRocket | 12 | 24 | 28 | 5 | 69 |
| EJAR | 10 | 39 | 30 | 6 | 85 |
| Boook | 11 | 44 | 28 | 2 | 85 |
| BuyBack Program | 10 | 35 | 20 | 1 | 66 |
| **All** | **72** | **233** | **188** | **27** | **520** |

Hub-wide (every business at once): one sign-in; Inbox (approvals, To dos and alerts in one list); People waiting; Earnings; Leads; Orders; Visitors; Customers directory; Phone; Hiring and onboarding; Staff and memberships; Reports and The week; Audit; Business admin console; one digest email and one phone alert per person.

## The approval queue

What each business puts in the Inbox for a decision. Anything else that needs a person arrives as a To do or an alert.

| Business | Kinds |
|---|---|
| Almash site | bug report |
| Zillions | bug report, claim, payout, social post |
| CleanGuys | application, bug report, change, claim, other, payout, refund, social post |
| AdRunners | change, refund, social post |
| TokenRocket | bug report, change, refund, social post |
| EJAR | application, bug report, claim, content, id check, listing, refund, social post |
| Boook | booking request, listing, other, refund, reimbursement, review reply, social post |
| BuyBack Program | content, id check, other, payout, review, social post |

## Gaps

- Almash site `/staff/seo`: Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/almash (site) adds staff_read seo to app.hub_door_allow; Business admin then lists it by itself.
- Zillions `/staff/reports`: Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/zillions adds staff_read reports to app.hub_door_allow; Business admin then lists it by itself.
- Zillions `/staff/reviews`: a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/zillions adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/check-ins`: a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/cleanguys adds staff_read photo_checks, staff_read start_checks to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/incidents`: each new incident arrives as an alert or a To do; the list of open ones is not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read incidents to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/kpis`: Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read kpis to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/live`: who is on the site is on the Visitors map; the rest of this page is not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read live_now to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/reviews`: a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself.
- CleanGuys `/staff/seo`: Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read seo to app.hub_door_allow; Business admin then lists it by itself.
- AdRunners `/staff/distributors`: a new distributor arrives as a To do; the whole list is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read distributors to app.hub_door_allow; Business admin then lists it by itself.
- AdRunners `/staff/incidents`: each new incident arrives as an alert or a To do; the list of open ones is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read incidents to app.hub_door_allow; Business admin then lists it by itself.
- AdRunners `/staff/reviews`: a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/adrunners adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself.
- AdRunners `/staff/tips`: a tip that waits for a name arrives as a To do; what each person is owed is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read tips to app.hub_door_allow; Business admin then lists it by itself.
- TokenRocket `/admin/kpis`: Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds admin_read kpis to app.hub_door_allow; Business admin then lists it by itself.
- TokenRocket `/staff/data-checks`: the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself.
- TokenRocket `/staff/live`: who is on the site is on the Visitors map; the rest of this page is not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read live to app.hub_door_allow; Business admin then lists it by itself.
- TokenRocket `/staff/reports`: Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read reports to app.hub_door_allow; Business admin then lists it by itself.
- TokenRocket `/staff/reviews`: a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/admin/audit`: Activity shows what people did and Audit what was done from the hub; the whole log of the business is not in the hub. To close it: one migration in almashdev/ajar adds admin_read audit to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/admin/health`: Businesses checks that the site is up and its schema is right; the rest of this page is not in the hub. To close it: one migration in almashdev/ajar adds admin_read site_health to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/staff/checkins`: a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/ajar adds staff_read checkin_queue to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/staff/data-checks`: the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/ajar adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/staff/listings`: a listing to check is in the Inbox; the whole list is not in the hub. To close it: one migration in almashdev/ajar adds staff_read listings to app.hub_door_allow; Business admin then lists it by itself.
- EJAR `/staff/search-console`: Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/ajar adds staff_read search_console to app.hub_door_allow; Business admin then lists it by itself.
- Boook `/staff/checkins`: a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/boook.ca adds staff_read checkin_queue to app.hub_door_allow; Business admin then lists it by itself.
- Boook `/staff/data-checks`: the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/boook.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself.
- BuyBack Program `/staff/data-checks`: the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/buybackprogram.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself.

## Matrix

| Business | Admin page | Area | Hub | Where in the hub | Why not full |
|---|---|---|---|---|---|
| Almash site | `/staff` | Running the business | read | Business admin, Running the business and Leads: Activity, Alerts, Enquiries, Todos | changes are made in the business, with its own checks |
| Almash site | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Almash site | `/staff/academy-setup` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Almash site | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Almash site | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| Almash site | `/staff/careers` | People | full | Hiring: roles, applicants, decisions in the inbox |  |
| Almash site | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| Almash site | `/staff/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Almash site | `/staff/enquiries` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Almash site | `/staff/enquiries/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Almash site | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Almash site | `/staff/health` | Running the business | read | Business admin, Running the business: Health | changes are made in the business, with its own checks |
| Almash site | `/staff/outbox` | Running the business | read | Business admin, Running the business: Outbox | changes are made in the business, with its own checks |
| Almash site | `/staff/seo` | Content | gap | Opens the business page with SSO (one click from Business admin) | Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/almash (site) adds staff_read seo to app.hub_door_allow; Business admin then lists it by itself |
| Almash site | `/staff/settings` | Running the business | read | Business admin, Running the business: Settings | changes are made in the business, with its own checks |
| Almash site | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| Zillions | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Zillions | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| Zillions | `/admin/audit` | Running the business | read | Business admin, Running the business: Audit | changes are made in the business, with its own checks |
| Zillions | `/admin/company-documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| Zillions | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Zillions | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| Zillions | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| Zillions | `/admin/ops` | Running the business | read | Business admin, Running the business: Ops | changes are made in the business, with its own checks |
| Zillions | `/admin/payouts` | Money | read | To dos: one for each payout to approve or to pay by hand; Earnings for the totals | moves money: decided in the business (D7) |
| Zillions | `/admin/promos` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Zillions | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Zillions | `/admin/rewards` | Running the business | read | Business admin, Running the business: Rewards | changes are made in the business, with its own checks |
| Zillions | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| Zillions | `/admin/seo` | Content and marketing | read | Business admin, Content and marketing: Seo | publishing and editing happen in the business, with its own checks |
| Zillions | `/admin/settings` | Running the business | read | Business admin, Running the business: Settings | changes are made in the business, with its own checks |
| Zillions | `/admin/staff-access` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| Zillions | `/admin/terms` | Running the business | read | Business admin, Running the business: Terms | changes are made in the business, with its own checks |
| Zillions | `/staff` | Running the business | read | Business admin, Running the business: Dashboard | changes are made in the business, with its own checks |
| Zillions | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Zillions | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Zillions | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| Zillions | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| Zillions | `/staff/agreement` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| Zillions | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| Zillions | `/staff/blanks` | Running the business | read | Business admin, Running the business: Providers | changes are made in the business, with its own checks |
| Zillions | `/staff/break-glass` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Zillions | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| Zillions | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| Zillions | `/staff/claims` | Orders and work | read | Business admin, Orders and work: Claims | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/claims/[id]` | Orders and work | read | Business admin, Orders and work: Claim (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/customers` | Customers | read | Business admin, Customers: Customers | edits to a record stay in the business (its own forms and rules) |
| Zillions | `/staff/customers/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| Zillions | `/staff/data-checks` | Running the business | read | Business admin, Running the business: Data checks | changes are made in the business, with its own checks |
| Zillions | `/staff/disputes` | Money | read | Business admin, Money: Disputes | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| Zillions | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| Zillions | `/staff/evidence` | Money | read | Business admin, Money: Evidence | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/fulfilment` | Orders and work | read | Business admin, Orders and work: Fulfilment | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/fulfilment/[id]` | Orders and work | read | Business admin, Orders and work: Fulfilment job (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/guides` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Zillions | `/staff/inbox` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| Zillions | `/staff/investors` | Running the business | read | Business admin, Running the business: Investors | changes are made in the business, with its own checks |
| Zillions | `/staff/investors/[id]` | Running the business | read | Business admin, Running the business: Investor (Details on its row in the list) | changes are made in the business, with its own checks |
| Zillions | `/staff/invoices` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| Zillions | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Zillions | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Zillions | `/staff/listings` | Running the business | read | Business admin, Running the business: Listings | changes are made in the business, with its own checks |
| Zillions | `/staff/money` | Money | read | Business admin, Money: Money | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/money/model` | Money | read | Business admin, Money: Finance model | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/no-access` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Zillions | `/staff/notifications` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Zillions | `/staff/orders` | Orders and work | read | Business admin, Orders and work: Order fulfilment, Orders | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/orders/[id]` | Orders and work | read | Business admin, Orders and work: Order (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/partners` | Customers | read | Business admin, Customers: Partner applications, Partners | edits to a record stay in the business (its own forms and rules) |
| Zillions | `/staff/partners/[id]` | Customers | read | Business admin, Customers: Partner (Details on its row in the list) | edits to a record stay in the business (its own forms and rules) |
| Zillions | `/staff/payouts` | Money | read | Business admin, Money: Shop payouts | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/print-shops` | Orders and work | read | Business admin, Orders and work: Print shops | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/print-shops/[id]` | Orders and work | read | Business admin, Orders and work: Print shop (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/print-shops/[id]/statements/[sid]` | Money | read | Business admin, Money: Shop statement (Details on its row in the list) | moves money or changes a price: decided in the business (D7) |
| Zillions | `/staff/quotes` | Orders and work | read | Business admin, Orders and work: Quotes | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/quotes/[id]` | Orders and work | read | Business admin, Orders and work: Quote (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/quotes/new` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a form that makes a new record with the business's own prices and checks (D7) |
| Zillions | `/staff/replies` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Zillions | `/staff/reports` | Running the business | gap | Opens the business page with SSO (one click from Business admin) | Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/zillions adds staff_read reports to app.hub_door_allow; Business admin then lists it by itself |
| Zillions | `/staff/reviews` | Content | gap | Opens the business page with SSO (one click from Business admin) | a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/zillions adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself |
| Zillions | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| Zillions | `/staff/stores` | Orders and work | read | Business admin, Orders and work: Stores | creating and changing one runs the business's own pricing and messages (D7) |
| Zillions | `/staff/supplier-prices` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Zillions | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| Zillions | `/staff/work-chats` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | links to the business's own staff groups: each person joins once |
| CleanGuys | `/admin` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| CleanGuys | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| CleanGuys | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| CleanGuys | `/admin/audit` | Running the business | read | Business admin, Running the business and People: Audit, Staff | changes are made in the business, with its own checks |
| CleanGuys | `/admin/customers` | Customers | read | Customers: the directory across businesses, consent shown read only | edits to a record stay in the business (its own forms and rules) |
| CleanGuys | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| CleanGuys | `/admin/financials` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| CleanGuys | `/admin/fleets` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| CleanGuys | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| CleanGuys | `/admin/invoices` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| CleanGuys | `/admin/jobs` | Orders and work | read | Orders: every business, live; new requests also in People waiting | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/admin/jobs/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| CleanGuys | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| CleanGuys | `/admin/logs` | Running the business | read | Business admin, Running the business: Logs | changes are made in the business, with its own checks |
| CleanGuys | `/admin/payouts` | Money | read | To dos: one for each payout to approve or to pay by hand; Earnings for the totals | moves money: decided in the business (D7) |
| CleanGuys | `/admin/quotes` | Orders and work | read | Orders: every business, live; new requests also in People waiting | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| CleanGuys | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| CleanGuys | `/admin/services` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| CleanGuys | `/admin/settings` | Running the business | read | Business admin, Running the business: Legal, Settings | changes are made in the business, with its own checks |
| CleanGuys | `/admin/sites` | Running the business | read | Business admin, Running the business: Wl sites | changes are made in the business, with its own checks |
| CleanGuys | `/admin/staff-access` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| CleanGuys | `/staff` | Running the business | read | Business admin, Running the business: Activity, Overview, Todos | changes are made in the business, with its own checks |
| CleanGuys | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| CleanGuys | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| CleanGuys | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| CleanGuys | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| CleanGuys | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| CleanGuys | `/staff/approvals` | Approvals | full | Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7) |  |
| CleanGuys | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| CleanGuys | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| CleanGuys | `/staff/check-ins` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/cleanguys adds staff_read photo_checks, staff_read start_checks to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/company-documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| CleanGuys | `/staff/data-checks` | Orders and work | read | Business admin, Orders and work: Data issues | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/staff/disputes` | Money | read | Business admin, Money: Disputes | moves money or changes a price: decided in the business (D7) |
| CleanGuys | `/staff/disputes/[id]` | Money | read | Business admin, Money: Dispute pack (Details on its row in the list) | moves money or changes a price: decided in the business (D7) |
| CleanGuys | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| CleanGuys | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| CleanGuys | `/staff/games` | Running the business | read | Business admin, Running the business and Orders and work: Game prizes, Game claims | changes are made in the business, with its own checks |
| CleanGuys | `/staff/gift-cards` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| CleanGuys | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| CleanGuys | `/staff/incidents` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | each new incident arrives as an alert or a To do; the list of open ones is not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read incidents to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/jobs` | Orders and work | read | Business admin, Orders and work: Jobs | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/staff/jobs/[id]` | Orders and work | read | Business admin, Orders and work: Job (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/staff/kpis` | Running the business | gap | Opens the business page with SSO (one click from Business admin) | Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read kpis to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| CleanGuys | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| CleanGuys | `/staff/listings` | Running the business | read | Business admin, Running the business: Listings | changes are made in the business, with its own checks |
| CleanGuys | `/staff/live` | Visitors | gap | Opens the business page with SSO (one click from Business admin) | who is on the site is on the Visitors map; the rest of this page is not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read live_now to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/messages` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| CleanGuys | `/staff/no-access` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| CleanGuys | `/staff/payments` | Money | read | Business admin, Money: Payments | moves money or changes a price: decided in the business (D7) |
| CleanGuys | `/staff/payouts` | Money | read | Business admin, Money: Sub payouts | moves money or changes a price: decided in the business (D7) |
| CleanGuys | `/staff/promos` | Running the business | read | Business admin, Running the business: Promos | changes are made in the business, with its own checks |
| CleanGuys | `/staff/quotes` | Orders and work | read | Business admin, Orders and work: Quotes | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/staff/quotes/[id]` | Orders and work | read | Business admin, Orders and work: Quote (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| CleanGuys | `/staff/referrals` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| CleanGuys | `/staff/reviews` | Content | gap | Opens the business page with SSO (one click from Business admin) | a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/schedule` | Running the business | read | Business admin, Running the business: Sched board | changes are made in the business, with its own checks |
| CleanGuys | `/staff/search` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | searches inside this one business: the hub's Search covers every business |
| CleanGuys | `/staff/seo` | Content | gap | Opens the business page with SSO (one click from Business admin) | Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/cleanguys adds staff_read seo to app.hub_door_allow; Business admin then lists it by itself |
| CleanGuys | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| CleanGuys | `/staff/subcontractors` | People | read | Business admin, People: Subs | pay and team records are changed in the business |
| CleanGuys | `/staff/subcontractors/[id]` | People | read | Business admin, People: Sub (Details on its row in the list) | pay and team records are changed in the business |
| CleanGuys | `/staff/supplier-prices` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| CleanGuys | `/staff/tips` | Money | read | Business admin, Money: Tips | moves money or changes a price: decided in the business (D7) |
| CleanGuys | `/staff/todos` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| CleanGuys | `/staff/unanswered` | Messages | read | People waiting: everyone who waits for an answer, longest first, from every business | the answer is written in the business, where the whole conversation is |
| CleanGuys | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| CleanGuys | `/staff/work-chats` | Messages and calls | read | Business admin, Messages and calls: Work chats | writing to a customer happens in the business (D7) |
| AdRunners | `/staff` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| AdRunners | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| AdRunners | `/staff/academy-setup` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| AdRunners | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| AdRunners | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| AdRunners | `/staff/advertisers` | Customers | read | Business admin, Customers: Advertisers | edits to a record stay in the business (its own forms and rules) |
| AdRunners | `/staff/advertisers/[id]` | Customers | read | Business admin, Customers: Advertiser (Details on its row in the list) | edits to a record stay in the business (its own forms and rules) |
| AdRunners | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| AdRunners | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| AdRunners | `/staff/approvals` | Approvals | full | Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7) |  |
| AdRunners | `/staff/bills` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| AdRunners | `/staff/bookings` | Orders and work | read | Business admin, Orders and work: Bookings | creating and changing one runs the business's own pricing and messages (D7) |
| AdRunners | `/staff/bookings/[id]` | Orders and work | read | Business admin, Orders and work: Booking (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| AdRunners | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| AdRunners | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| AdRunners | `/staff/data-checks` | Running the business | read | Business admin, Running the business: Data checks | changes are made in the business, with its own checks |
| AdRunners | `/staff/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| AdRunners | `/staff/disputes` | Money | read | Business admin, Money: Disputes | moves money or changes a price: decided in the business (D7) |
| AdRunners | `/staff/distributors` | People | gap | Opens the business page with SSO (one click from Business admin) | a new distributor arrives as a To do; the whole list is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read distributors to app.hub_door_allow; Business admin then lists it by itself |
| AdRunners | `/staff/distributors/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| AdRunners | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| AdRunners | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| AdRunners | `/staff/evidence` | Money | read | Business admin, Money: Evidence | moves money or changes a price: decided in the business (D7) |
| AdRunners | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| AdRunners | `/staff/inbox` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| AdRunners | `/staff/incidents` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | each new incident arrives as an alert or a To do; the list of open ones is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read incidents to app.hub_door_allow; Business admin then lists it by itself |
| AdRunners | `/staff/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| AdRunners | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| AdRunners | `/staff/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| AdRunners | `/staff/logs` | Running the business | read | Business admin, Running the business: Logs | changes are made in the business, with its own checks |
| AdRunners | `/staff/my-page` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| AdRunners | `/staff/notifications` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| AdRunners | `/staff/phone` | Messages and calls | read | Business admin, Messages and calls: Calls, Threads | writing to a customer happens in the business (D7) |
| AdRunners | `/staff/places` | Running the business | read | Business admin, Running the business: Places | changes are made in the business, with its own checks |
| AdRunners | `/staff/print` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| AdRunners | `/staff/print/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| AdRunners | `/staff/print/partners` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| AdRunners | `/staff/promos` | Running the business | read | Business admin, Running the business: Promos | changes are made in the business, with its own checks |
| AdRunners | `/staff/reconciliation` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| AdRunners | `/staff/referral-partners` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| AdRunners | `/staff/referral-partners/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| AdRunners | `/staff/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| AdRunners | `/staff/results` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| AdRunners | `/staff/reviews` | Content | gap | Opens the business page with SSO (one click from Business admin) | a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/adrunners adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself |
| AdRunners | `/staff/routes` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| AdRunners | `/staff/routes/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| AdRunners | `/staff/runs` | Orders and work | read | Business admin, Orders and work: Runs | creating and changing one runs the business's own pricing and messages (D7) |
| AdRunners | `/staff/runs/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| AdRunners | `/staff/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| AdRunners | `/staff/seo` | Content and marketing | read | Business admin, Content and marketing: Seo | publishing and editing happen in the business, with its own checks |
| AdRunners | `/staff/settings` | Running the business | read | Business admin, Running the business: Settings | changes are made in the business, with its own checks |
| AdRunners | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| AdRunners | `/staff/staff-pages` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| AdRunners | `/staff/supplier-prices` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| AdRunners | `/staff/terms` | Running the business | read | Business admin, Running the business: Terms, Terms pending | changes are made in the business, with its own checks |
| AdRunners | `/staff/tips` | Money | gap | Opens the business page with SSO (one click from Business admin) | a tip that waits for a name arrives as a To do; what each person is owed is not in the hub. To close it: one migration in almashdev/adrunners adds staff_read tips to app.hub_door_allow; Business admin then lists it by itself |
| AdRunners | `/staff/todos` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| AdRunners | `/staff/unanswered` | Messages | read | People waiting: everyone who waits for an answer, longest first, from every business | the answer is written in the business, where the whole conversation is |
| AdRunners | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| TokenRocket | `/admin` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| TokenRocket | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| TokenRocket | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| TokenRocket | `/admin/alerts` | Running the business | read | Business admin, Running the business: Alert rules | changes are made in the business, with its own checks |
| TokenRocket | `/admin/audit` | Running the business | read | Business admin, Running the business: Audit | changes are made in the business, with its own checks |
| TokenRocket | `/admin/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| TokenRocket | `/admin/bug-reports/[id]` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| TokenRocket | `/admin/clients` | Customers | read | Business admin, Customers: Clients | edits to a record stay in the business (its own forms and rules) |
| TokenRocket | `/admin/company-documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| TokenRocket | `/admin/company-documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| TokenRocket | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| TokenRocket | `/admin/emails` | Running the business | read | Business admin, Running the business: Outbox | changes are made in the business, with its own checks |
| TokenRocket | `/admin/greetings` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| TokenRocket | `/admin/health` | Running the business | read | Business admin, Running the business: Health | changes are made in the business, with its own checks |
| TokenRocket | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| TokenRocket | `/admin/kpis` | Running the business | gap | Opens the business page with SSO (one click from Business admin) | Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds admin_read kpis to app.hub_door_allow; Business admin then lists it by itself |
| TokenRocket | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| TokenRocket | `/admin/notes` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| TokenRocket | `/admin/pages` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| TokenRocket | `/admin/prices` | Running the business | read | Business admin, Running the business: Prices | changes are made in the business, with its own checks |
| TokenRocket | `/admin/redirects` | Running the business | read | Business admin, Running the business: Redirects | changes are made in the business, with its own checks |
| TokenRocket | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| TokenRocket | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| TokenRocket | `/admin/seo` | Content and marketing | read | Business admin, Content and marketing: Seo, Seo pages | publishing and editing happen in the business, with its own checks |
| TokenRocket | `/admin/seo/pages` | Content and marketing | read | Business admin, Content and marketing: Seo pages | publishing and editing happen in the business, with its own checks |
| TokenRocket | `/admin/settings` | Running the business | read | Business admin, Running the business: Settings | changes are made in the business, with its own checks |
| TokenRocket | `/admin/sow` | Running the business | read | Business admin, Running the business: Sow | changes are made in the business, with its own checks |
| TokenRocket | `/admin/stats` | Running the business | read | Business admin, Running the business: Stats | changes are made in the business, with its own checks |
| TokenRocket | `/admin/team` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| TokenRocket | `/admin/wallets` | Money | read | Business admin, Money: Wallets | moves money or changes a price: decided in the business (D7) |
| TokenRocket | `/staff` | Orders and work | read | Business admin, Orders and work and Running the business: Projects, Today, Todos | creating and changing one runs the business's own pricing and messages (D7) |
| TokenRocket | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| TokenRocket | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| TokenRocket | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| TokenRocket | `/staff/activity` | To dos, alerts, activity | full | Activity: every business in one list |  |
| TokenRocket | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| TokenRocket | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| TokenRocket | `/staff/approvals` | Approvals | full | Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7) |  |
| TokenRocket | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| TokenRocket | `/staff/bug-reports/[id]` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| TokenRocket | `/staff/case-studies` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| TokenRocket | `/staff/case-studies/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| TokenRocket | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| TokenRocket | `/staff/client-reports` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| TokenRocket | `/staff/data-checks` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself |
| TokenRocket | `/staff/enquiries` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| TokenRocket | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| TokenRocket | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| TokenRocket | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| TokenRocket | `/staff/leads/origins` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| TokenRocket | `/staff/live` | Visitors | gap | Opens the business page with SSO (one click from Business admin) | who is on the site is on the Visitors map; the rest of this page is not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read live to app.hub_door_allow; Business admin then lists it by itself |
| TokenRocket | `/staff/messages` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| TokenRocket | `/staff/money` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| TokenRocket | `/staff/my-page` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| TokenRocket | `/staff/notifications` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| TokenRocket | `/staff/payments` | Money | read | Business admin, Money: Payments | moves money or changes a price: decided in the business (D7) |
| TokenRocket | `/staff/projects` | Orders and work | read | Business admin, Orders and work: Projects | creating and changing one runs the business's own pricing and messages (D7) |
| TokenRocket | `/staff/projects/[id]` | Orders and work | read | Business admin, Orders and work: Project (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| TokenRocket | `/staff/projects/[id]/reports` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| TokenRocket | `/staff/proposals/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| TokenRocket | `/staff/referrals` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | moves money or changes what is owed: decided in the business (D7); what needs a person arrives in the hub as a To do |
| TokenRocket | `/staff/reports` | Running the business | gap | Opens the business page with SSO (one click from Business admin) | Reports and The week hold the counts every business sends; its own targets and sources are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read reports to app.hub_door_allow; Business admin then lists it by itself |
| TokenRocket | `/staff/reviews` | Content | gap | Opens the business page with SSO (one click from Business admin) | a review that needs a person arrives as an alert or a To do; the list and the average are not in the hub. To close it: one migration in almashdev/tokenrocket.ca adds staff_read reviews to app.hub_door_allow; Business admin then lists it by itself |
| TokenRocket | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| TokenRocket | `/staff/tasks` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| TokenRocket | `/staff/to-sign` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| TokenRocket | `/staff/to-sign/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| TokenRocket | `/staff/unanswered` | Messages | read | People waiting: everyone who waits for an answer, longest first, from every business | the answer is written in the business, where the whole conversation is |
| TokenRocket | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| EJAR | `/admin` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| EJAR | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| EJAR | `/admin/access` | Running the business | read | Business admin, Running the business: Permissions | changes are made in the business, with its own checks |
| EJAR | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| EJAR | `/admin/attributes` | Running the business | read | Business admin, Running the business: Attributes | changes are made in the business, with its own checks |
| EJAR | `/admin/audit` | Audit | gap | Opens the business page with SSO (one click from Business admin) | Activity shows what people did and Audit what was done from the hub; the whole log of the business is not in the hub. To close it: one migration in almashdev/ajar adds admin_read audit to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/admin/categories` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/checkout-steps` | Running the business | read | Business admin, Running the business: Checkout steps | changes are made in the business, with its own checks |
| EJAR | `/admin/content` | Content and marketing | read | Business admin, Content and marketing: Content | publishing and editing happen in the business, with its own checks |
| EJAR | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| EJAR | `/admin/game` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/health` | Running the business | gap | Opens the business page with SSO (one click from Business admin) | Businesses checks that the site is up and its schema is right; the rest of this page is not in the hub. To close it: one migration in almashdev/ajar adds admin_read site_health to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| EJAR | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| EJAR | `/admin/lister-fields` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/payouts` | Money | read | To dos: one for each payout to approve or to pay by hand; Earnings for the totals | moves money: decided in the business (D7) |
| EJAR | `/admin/rental-terms` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| EJAR | `/admin/settings` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/admin/team` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| EJAR | `/admin/terms` | Running the business | read | Business admin, Running the business: Terms notices, Terms pending | changes are made in the business, with its own checks |
| EJAR | `/staff` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| EJAR | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| EJAR | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| EJAR | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| EJAR | `/staff/accounts` | Customers | read | Customers: the directory across businesses, consent shown read only | edits to a record stay in the business (its own forms and rules) |
| EJAR | `/staff/accounts/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| EJAR | `/staff/activity` | To dos, alerts, activity | full | Activity: every business in one list |  |
| EJAR | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| EJAR | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| EJAR | `/staff/approvals` | Approvals | full | Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7) |  |
| EJAR | `/staff/availability` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a question with two dates, asked while a customer waits |
| EJAR | `/staff/book` | Content and marketing | read | Business admin, Content and marketing and Running the business: Book search, Drafts, Holds | publishing and editing happen in the business, with its own checks |
| EJAR | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| EJAR | `/staff/catalog` | Running the business | read | Business admin, Running the business: Catalog | changes are made in the business, with its own checks |
| EJAR | `/staff/chat` | Messages | read | People waiting: every chat and message nobody answered in time, one tap from its conversation | writing to a customer happens in the business (D7); the shared line and its texts are full in the hub |
| EJAR | `/staff/checkins` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/ajar adds staff_read checkin_queue to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/staff/checkins/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| EJAR | `/staff/checklists` | Running the business | read | Business admin, Running the business: Checklists | changes are made in the business, with its own checks |
| EJAR | `/staff/claims` | Orders and work | read | Business admin, Orders and work: Claims | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/claims/[id]` | Orders and work | read | Business admin, Orders and work: Claim (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/collections` | Running the business | read | Business admin, Running the business: Collections | changes are made in the business, with its own checks |
| EJAR | `/staff/companies` | Customers | read | Business admin, Customers: Companies | edits to a record stay in the business (its own forms and rules) |
| EJAR | `/staff/currencies` | Running the business | read | Business admin, Running the business: Currencies | changes are made in the business, with its own checks |
| EJAR | `/staff/data-checks` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/ajar adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/staff/deposits` | Money | read | Business admin, Money: Deposits | moves money or changes a price: decided in the business (D7) |
| EJAR | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| EJAR | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| EJAR | `/staff/fees` | Orders and work | read | Business admin, Orders and work: Rental rules | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| EJAR | `/staff/id-checks` | Approvals | read | Business admin, Approvals: Id checks | the document is opened and decided in the business, where it is kept |
| EJAR | `/staff/inbox` | Messages and calls | read | Business admin, Messages and calls: Messages | writing to a customer happens in the business (D7) |
| EJAR | `/staff/item-pages` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| EJAR | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| EJAR | `/staff/listers` | Customers | read | Customers: the directory across businesses, consent shown read only | edits to a record stay in the business (its own forms and rules) |
| EJAR | `/staff/listings` | Content | gap | Opens the business page with SSO (one click from Business admin) | a listing to check is in the Inbox; the whole list is not in the hub. To close it: one migration in almashdev/ajar adds staff_read listings to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/staff/listings/renders` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/staff/live` | Running the business | read | Business admin, Running the business: Live | changes are made in the business, with its own checks |
| EJAR | `/staff/money` | Money | read | Business admin, Money: Money | moves money or changes a price: decided in the business (D7) |
| EJAR | `/staff/onboarding` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| EJAR | `/staff/page-refresh` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/staff/plans` | Running the business | read | Business admin, Running the business: Plans | changes are made in the business, with its own checks |
| EJAR | `/staff/pricing` | Running the business | read | Business admin, Running the business: Price rules | changes are made in the business, with its own checks |
| EJAR | `/staff/privacy` | Running the business | read | Business admin, Running the business: Privacy | changes are made in the business, with its own checks |
| EJAR | `/staff/promos` | Running the business | read | Business admin, Running the business: Promos | changes are made in the business, with its own checks |
| EJAR | `/staff/quotes` | Orders and work | read | Business admin, Orders and work: Quotes | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/reports` | Running the business | read | Business admin, Running the business: Reports | changes are made in the business, with its own checks |
| EJAR | `/staff/requests` | Orders and work | read | Orders: every business, live; new requests also in People waiting | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/requests/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| EJAR | `/staff/reviews` | Content and marketing | read | Business admin, Content and marketing: Reviews | publishing and editing happen in the business, with its own checks |
| EJAR | `/staff/risk` | Running the business | read | Business admin, Running the business: Risk queue | changes are made in the business, with its own checks |
| EJAR | `/staff/sales` | Orders and work | read | Business admin, Orders and work: Sales | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/scripts` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| EJAR | `/staff/search` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | searches inside this one business: the hub's Search covers every business |
| EJAR | `/staff/search-console` | Content | gap | Opens the business page with SSO (one click from Business admin) | Growth holds the listings and links; the search figures are not in the hub. To close it: one migration in almashdev/ajar adds staff_read search_console to app.hub_door_allow; Business admin then lists it by itself |
| EJAR | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| EJAR | `/staff/sourcing` | Orders and work | read | Business admin, Orders and work: Rental businesses | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/sponsored` | Running the business | read | Business admin, Running the business: Sponsored | changes are made in the business, with its own checks |
| EJAR | `/staff/stores` | Orders and work | read | Business admin, Orders and work: Stores | creating and changing one runs the business's own pricing and messages (D7) |
| EJAR | `/staff/tasks` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| EJAR | `/staff/unanswered` | Messages and calls | read | Business admin, Messages and calls: Unanswered | writing to a customer happens in the business (D7) |
| EJAR | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| EJAR | `/staff/wallet` | Money | read | Business admin, Money: Wallet | moves money or changes a price: decided in the business (D7) |
| Boook | `/admin` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own start page: Today in the hub shows its To dos, alerts, leads, orders and money |
| Boook | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Boook | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| Boook | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Boook | `/admin/email` | Running the business | read | Business admin, Running the business: Outbox | changes are made in the business, with its own checks |
| Boook | `/admin/health` | Running the business | read | Business admin, Running the business: Health, Help stuck | changes are made in the business, with its own checks |
| Boook | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| Boook | `/admin/kpis` | Running the business | read | Business admin, Running the business: Kpis | changes are made in the business, with its own checks |
| Boook | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| Boook | `/admin/listings` | Running the business | read | Business admin, Running the business: Listings | changes are made in the business, with its own checks |
| Boook | `/admin/listings/[id]` | Running the business | read | Business admin, Running the business: Listing (Details on its row in the list) | changes are made in the business, with its own checks |
| Boook | `/admin/logs` | Running the business | read | Business admin, Running the business: Audit | changes are made in the business, with its own checks |
| Boook | `/admin/payouts` | Money | read | To dos: one for each payout to approve or to pay by hand; Earnings for the totals | moves money: decided in the business (D7) |
| Boook | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Boook | `/admin/rewards` | Running the business | read | Business admin, Running the business: Rewards | changes are made in the business, with its own checks |
| Boook | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| Boook | `/admin/seo` | Content and marketing | read | Business admin, Content and marketing: Seo | publishing and editing happen in the business, with its own checks |
| Boook | `/admin/settings` | Running the business | read | Business admin, Running the business: Settings | changes are made in the business, with its own checks |
| Boook | `/admin/staff` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| Boook | `/admin/taxes` | Running the business | read | Business admin, Running the business: Taxes | changes are made in the business, with its own checks |
| Boook | `/admin/terms` | Running the business | read | Business admin, Running the business: Terms notices, Terms pending | changes are made in the business, with its own checks |
| Boook | `/staff` | Running the business | read | Business admin, Running the business: Today | changes are made in the business, with its own checks |
| Boook | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Boook | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Boook | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| Boook | `/staff/activity` | To dos, alerts, activity | full | Activity: every business in one list |  |
| Boook | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| Boook | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| Boook | `/staff/approvals` | Approvals | full | Inbox, Approvals: one queue; what moves money is listed there and decided in the business (D7) |  |
| Boook | `/staff/bug` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Boook | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| Boook | `/staff/calendar` | Orders and work | read | Business admin, Orders and work: Calendar | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/checkins` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | a late visit arrives as a To do or an alert where the business makes one. To close it: one migration in almashdev/boook.ca adds staff_read checkin_queue to app.hub_door_allow; Business admin then lists it by itself |
| Boook | `/staff/checkins/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| Boook | `/staff/commissions` | Money | read | Business admin, Money: Commissions | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/company` | Customers | read | Business admin, Customers: Company | edits to a record stay in the business (its own forms and rules) |
| Boook | `/staff/crew-plan` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| Boook | `/staff/daily` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Boook | `/staff/data-checks` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/boook.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself |
| Boook | `/staff/deposits` | Money | read | Business admin, Money: Deposits | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| Boook | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| Boook | `/staff/expenses` | Money | read | Business admin, Money: Expenses | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| Boook | `/staff/house/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| Boook | `/staff/inbox` | Messages and calls | read | Business admin, Messages and calls: Inbox | writing to a customer happens in the business (D7) |
| Boook | `/staff/inbox/[id]` | Messages and calls | read | Business admin, Messages and calls: Thread (Details on its row in the list) | writing to a customer happens in the business (D7) |
| Boook | `/staff/issues` | Orders and work | read | Business admin, Orders and work: Issues | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/issues/[id]` | Orders and work | read | Business admin, Orders and work: Issue (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Boook | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| Boook | `/staff/maintenance` | Orders and work | read | Business admin, Orders and work: Maintenance | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/money` | Money | read | Business admin, Money: Money | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/no-access` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| Boook | `/staff/now` | Running the business | read | Business admin, Running the business: Now | changes are made in the business, with its own checks |
| Boook | `/staff/owners` | Customers | read | Business admin, Customers: Owners | edits to a record stay in the business (its own forms and rules) |
| Boook | `/staff/owners/[id]` | Customers | read | Business admin, Customers: Owner (Details on its row in the list) | edits to a record stay in the business (its own forms and rules) |
| Boook | `/staff/owners/listing/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| Boook | `/staff/owners/onboarding` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| Boook | `/staff/partners` | Customers | read | Business admin, Customers: Partners | edits to a record stay in the business (its own forms and rules) |
| Boook | `/staff/pay` | Money | read | Business admin, Money: Pay terms, My pay | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/payouts` | Money | read | Business admin, Money: Payouts | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/payroll` | Money | read | Business admin, Money: Payroll | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/phone` | Running the business | read | Business admin, Running the business: Scripts | changes are made in the business, with its own checks |
| Boook | `/staff/pricing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Boook | `/staff/records` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| Boook | `/staff/referrals` | Orders and work | read | Business admin, Orders and work: QR referrals | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/requests` | Orders and work | read | Business admin, Orders and work: Requests | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/requests/[id]` | Orders and work | read | Business admin, Orders and work: Request (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/requests/new` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a form that makes a new record with the business's own prices and checks (D7) |
| Boook | `/staff/reviews` | Content | full | Inbox, Approvals: reply to or hide a review, publish or hide (where the business moderates) |  |
| Boook | `/staff/search` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | searches inside this one business: the hub's Search covers every business |
| Boook | `/staff/social` | Approvals | full | Inbox, Approvals: every post of every business, approve or decline with a reason, bulk, keys, swipe |  |
| Boook | `/staff/statements` | Money | read | Business admin, Money: Statements | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/statements/[id]` | Money | read | Business admin, Money: Statement (Details on its row in the list) | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/supplier-prices` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| Boook | `/staff/supplies` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | a work board of one trade, used in the business by the people who do that work |
| Boook | `/staff/supply` | Orders and work | read | Business admin, Orders and work: Local businesses | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/tasks` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| Boook | `/staff/tips` | Money | read | Business admin, Money: Tips | moves money or changes a price: decided in the business (D7) |
| Boook | `/staff/turnovers` | Orders and work | read | Business admin, Orders and work: Turnovers | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/turnovers/[id]` | Orders and work | read | Business admin, Orders and work: Turnover (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| Boook | `/staff/unanswered` | Messages and calls | read | Business admin, Messages and calls: Unanswered | writing to a customer happens in the business (D7) |
| Boook | `/staff/verify` | Approvals | read | Business admin, Approvals: Id queue | the document is opened and decided in the business, where it is kept |
| Boook | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| BuyBack Program | `/admin` | People | read | Business admin, People and Running the business: Staff list, Today | pay and team records are changed in the business |
| BuyBack Program | `/admin/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| BuyBack Program | `/admin/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| BuyBack Program | `/admin/api` | Running the business | read | Business admin, Running the business: Api keys list | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/deck` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| BuyBack Program | `/admin/growth` | Running the business | read | Business admin, Running the business and Customers and Content and marketing: Ai usage, Campaigns list, Games admin, Partners list, Social list, Social plan | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/guides` | Running the business | read | Business admin, Running the business and Content and marketing: Crm status, Fr intros list, Guides admin | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/health` | Running the business | read | Business admin, Running the business: Health view | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/investors` | Money | deep-link | Opens the business page with SSO (one click from Business admin) | private money records of that company: they never leave it |
| BuyBack Program | `/admin/kpis` | Running the business | read | Business admin, Running the business: Kpi board | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/lens` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | replays and heat maps drawn over that site's own pages, from its own recordings |
| BuyBack Program | `/admin/market-prices` | Running the business | read | Business admin, Running the business: Prices list | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/marketing` | Content and marketing | read | Business admin, Content and marketing: Marketing view | publishing and editing happen in the business, with its own checks |
| BuyBack Program | `/admin/reply-channels` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| BuyBack Program | `/admin/self-healing` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | what the site repaired by itself: one it could not repair opens a To do, and To dos are in the hub |
| BuyBack Program | `/admin/sellers/[id]` | One record | deep-link | Opens the business page with SSO (one click from Business admin) | the page of one record, with its own buttons: a row, To do or alert about it in the hub opens it there |
| BuyBack Program | `/admin/seo` | Content and marketing | read | Business admin, Content and marketing: Seo admin, Seo drafts list, Search Console view | publishing and editing happen in the business, with its own checks |
| BuyBack Program | `/admin/settings` | Running the business | read | Business admin, Running the business: Legal list, Settings list | changes are made in the business, with its own checks |
| BuyBack Program | `/admin/staff-access` | People | full | Staff, memberships and onboarding live in the hub (one sign-in, roles per business) |  |
| BuyBack Program | `/admin/staff-pages` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | a form with the business's own checks and wording, changed now and then, not daily work across businesses |
| BuyBack Program | `/admin/usage` | Running the business | read | Business admin, Running the business: Usage banner, Usage view | changes are made in the business, with its own checks |
| BuyBack Program | `/staff` | Running the business | read | Business admin, Running the business: Greeting, Today, Todos list | changes are made in the business, with its own checks |
| BuyBack Program | `/staff/academy` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| BuyBack Program | `/staff/academy/[slug]` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| BuyBack Program | `/staff/account` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| BuyBack Program | `/staff/accounting` | Money | full | Earnings: revenue, net, payouts, outstanding, per business and combined, any range, trends, drill-down |  |
| BuyBack Program | `/staff/activity` | To dos, alerts, activity | full | Activity: every business in one list |  |
| BuyBack Program | `/staff/agents` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | the business's own role agents, with its rules and answers: the hub's Agents page runs the agents of the shared line |
| BuyBack Program | `/staff/alerts` | To dos, alerts, activity | full | Alerts and Inbox: every business, newest first, each opens its row |  |
| BuyBack Program | `/staff/bug-reports` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| BuyBack Program | `/staff/bug-reports/[id]` | Running the business | read | Inbox: each new report, as an approval or a To do | the pictures, the browser log and the answer stay with the report in the business |
| BuyBack Program | `/staff/business` | Running the business | read | Business admin, Running the business: Business list | changes are made in the business, with its own checks |
| BuyBack Program | `/staff/chats` | Messages and calls | read | Business admin, Messages and calls: Chats list | writing to a customer happens in the business (D7) |
| BuyBack Program | `/staff/chats/[id]` | Messages and calls | read | Business admin, Messages and calls: Chat get (Details on its row in the list) | writing to a customer happens in the business (D7) |
| BuyBack Program | `/staff/commissions` | Money | read | Business admin, Money: Commissions view | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/connect` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| BuyBack Program | `/staff/dashboard` | Orders and work | read | Business admin, Orders and work: Sales dashboard | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/data-checks` | Orders and work | gap | Opens the business page with SSO (one click from Business admin) | the site asks the customers by itself; who still owes an answer is not in the hub. To close it: one migration in almashdev/buybackprogram.ca adds staff_read data_checks to app.hub_door_allow; Business admin then lists it by itself |
| BuyBack Program | `/staff/disputes` | Money | read | Business admin, Money: Disputes | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/disputes/[id]` | Money | read | Business admin, Money: Dispute pack (Details on its row in the list) | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/documents` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| BuyBack Program | `/staff/documents/[id]` | People | deep-link | Opens the business page with SSO (one click from Business admin) | papers are opened, signed and kept in the business: one that waits for a signature opens a To do, and To dos are in the hub |
| BuyBack Program | `/staff/guide` | Training | deep-link | Opens the business page with SSO (one click from Business admin) | training for that business's own staff: each person's progress and the guides belong to the pages they explain |
| BuyBack Program | `/staff/identity` | Approvals | read | Business admin, Approvals: Identity queue | the document is opened and decided in the business, where it is kept |
| BuyBack Program | `/staff/intake` | Orders and work | read | Business admin, Orders and work: Intake queue | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/leads` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| BuyBack Program | `/staff/leads/[id]` | Leads | full | Leads: every business, assign, status, note (live, 30 s cache) |  |
| BuyBack Program | `/staff/live-map` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
| BuyBack Program | `/staff/market-prices` | Running the business | read | Business admin, Running the business: Prices list | changes are made in the business, with its own checks |
| BuyBack Program | `/staff/model` | Money | read | Business admin, Money: Finance model | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/money` | Money | read | Business admin, Money: Money view, Tips report | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/my-page` | One person | deep-link | Opens the business page with SSO (one click from Business admin) | one person's own page (their settings, their day, their sign-in or a form they send), not admin work |
| BuyBack Program | `/staff/payouts` | Money | read | Business admin, Money: Payouts list | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/prices` | Running the business | read | Business admin, Running the business: Prices list | changes are made in the business, with its own checks |
| BuyBack Program | `/staff/quotes` | Orders and work | read | Business admin, Orders and work: Quotes list | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/reviews` | Content | full | Inbox, Approvals: reply to or hide a review, publish or hide (where the business moderates) |  |
| BuyBack Program | `/staff/risk` | Running the business | read | Business admin, Running the business: Risk list | changes are made in the business, with its own checks |
| BuyBack Program | `/staff/sales` | Orders and work | read | Business admin, Orders and work: Sales dashboard, Sales list | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/sales/[id]` | Orders and work | read | Business admin, Orders and work: Sale get (Details on its row in the list) | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/sales/[id]/test/[device]` | Orders and work | deep-link | Opens the business page with SSO (one click from Business admin) | the bench test of one device, done with the device in hand |
| BuyBack Program | `/staff/scorecard` | Money | read | Business admin, Money and People: My tips, Scorecard | moves money or changes a price: decided in the business (D7) |
| BuyBack Program | `/staff/search` | Running the business | deep-link | Opens the business page with SSO (one click from Business admin) | searches inside this one business: the hub's Search covers every business |
| BuyBack Program | `/staff/shop` | Orders and work | read | Business admin, Orders and work: Resale list | creating and changing one runs the business's own pricing and messages (D7) |
| BuyBack Program | `/staff/todos` | To dos, alerts, activity | full | To dos: every business, close, take, give, snooze, one or many |  |
| BuyBack Program | `/staff/unanswered` | Messages | read | People waiting: everyone who waits for an answer, longest first, from every business | the answer is written in the business, where the whole conversation is |
| BuyBack Program | `/staff/visitors` | Visitors | full | Visitors: one live map of every business, coloured and filtered by business |  |
