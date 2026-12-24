# Hub: test run, bugs and ideas (Dec 24 2026, REQ-115, REQ-038)

## What was run
The built hub, its own Postgres, eight fake businesses that answer every internal read, and staff for owner, admin, Sales, Service, Finance, Field, a person with no role, the demo reviewer and a new invite. Chromium at 375 and 1440 px.

| Check | Result after the fixes |
|---|---|
| Every page and tab as 7 roles at 2 widths (console, server and request errors, sideways scroll, clipped text, 44 px targets, serious axe issues, dead links, pages a role may not open) | 738 openings, 0 problems (before: 668 openings, 9,787 lines) |
| Access by direct action and API, 6 roles, signed out and demo | 218 checks, 0 failed (before: 11 failed) |
| Buttons pressed, result checked in the hub's database and in what the business received | 99 checks, 0 failed |
| One business down, slow, answering 500, answering nonsense; all empty; all with 500 rows | 108 pages, 0 with a problem |

## Bugs found and fixed
1. Links to a business written as a path opened a missing hub page.
2. A page error in the browser on Today, Welcome and Meeting (a pop-up inside a paragraph).
3. Agents and Meeting crashed for a person with no role.
4. Detail lists lost their two columns.
5. Earnings held only the last four days.
6. Sales, Service, Finance and Field could read admin approvals in Unanswered and Search.
7. A To do could be changed by its id without seeing it.
8. The demo account could read some portal APIs.
9. A person with no access had no way to sign out.
10. A down business emptied Leads, Orders and Business admin, or gave a 404.
11. One bad row stopped a business's whole feed.
12. Snoozed hub To dos never came back.
13. Approving more than 100 at once failed; a lost connection left a button on "Working".
14. The Inbox jumped on opening and its bar covered the list on a phone.
15. A pop-up kept old values after a change.
16. Lists stopped at 50 rows without saying so. Orders were not newest first.
17. A business approval named `application:` was treated as a hub applicant.
18. "Older" in Activity skipped and repeated rows. Reports cut days by UTC, not Toronto time.
19. "Take it" showed on work that was already yours.
20. After sign-in every address led to Today, so a link in an email lost its page.
21. A required drop-down showed its first option as chosen and then refused it ("Give a role", "Add a candidate"). The role list held the same value once per business, and an admin had to type a role's code.
22. "Add a role" failed when the work mode was left alone, with a programmer's message.
23. Ctrl K, "staff", Enter opened Staff meeting instead of Staff.
24. The key x could select an item that is not decided in the hub, and the button counted it.
25. The picture in a bug report was blocked by the page's own security rule.
26. Notes on a phone thread with only texts were saved but never shown.
27. "Ask" showed for an agent that is switched off, and cancelling an item had two buttons named Cancel.
28. On a phone: small tap targets, chips in a wall, the bug button over the menu.

## Ideas, best first
| # | Idea | Built | Note |
|---|---|---|---|
| 1 | "Needs you now" across brands, with the button there | yes | Today |
| 2 | One approval queue with bulk approve | yes | existed; now in groups of 50, any number |
| 3 | Undo a decision | yes | 6 seconds; nothing is sent before |
| 4 | Health per brand: site, database, last deploy, failing jobs, last payment | yes | Today (More), Businesses |
| 5 | Last good answer when a business is down, with its age | yes | Leads, Orders, Business admin |
| 6 | Leads going cold | yes | setting `leads.cold_hours` |
| 7 | Bottom bar on a phone, one grouped menu | yes | 23 links in a row before |
| 8 | Find anything: pages, customers, leads, orders, staff | yes | Ctrl K and Search |
| 9 | Month goal, pace, same days last month | yes | Earnings |
| 10 | Whole earnings history | yes | was four days |
| 11 | Weekly summary, on a page and by email | yes | email off until a person switches it on |
| 12 | Bulk To dos | yes | up to 100 a call, each checked |
| 13 | Snooze choices | yes | at most 7 days |
| 14 | Give a lead or To do to a colleague | yes | admins, to people of that business |
| 15 | One customer's story across brands | yes | orders, calls and texts |
| 16 | Saved filters | yes | filters only, never a search word |
| 17 | Spreadsheet of earnings | yes | owner only, no customer data |
| 18 | Live refresh that waits while you type or tick | yes | all lists |
| 19 | Your devices, sign one out | yes | My settings |
| 20 | Install as an app, count on the icon | yes | not tried on a real phone |
| 21 | Colour dot per brand, name always beside it | yes | |
| 22 | Short phone cards: empty fields left out, details behind a tap | yes | all tables |
| 23 | Offline notice | yes | |
| 24 | Empty pages say what to do next | yes | |
| 25 | Reports by business with a trend line | yes | |
| 26 | Audit filters in plain words | yes | |
| 27 | Sign-in returns to the page you opened | yes | |
| 28 | Keyboard help | yes | in the menu |
| 29 | Phone alert when a lead waits too long | no | needs the store app or a push account for each phone (owner step) |
| 30 | Slack or text alerts to the owner | no | an outside account and outside messages |
| 31 | Refunds and payouts in the hub | no | decided rule D7: money is prepared and approved in its business with step-up |
| 32 | A written summary of the day by AI | no | "Needs you now" says it without a paid model; ask first |
| 33 | One goal over all brands together | no | two currencies; adding them needs a rate the owner chooses |
| 34 | Drag to order the brand cards | no | not needed: "Needs you now" orders the work |
| 35 | Spreadsheet of customers or leads | no | the hub has no customer export, by design |
| 36 | Editing prices and settings of a business from the hub | no | the business checks its own forms; one click opens them |
| 37 | Edit phone scripts with the current text filled in | no | the form opens empty; it belongs to the calls work on another branch |

## Pictures
Not in the repository. Made by `crawl.mjs <folder>` with made-up people.
