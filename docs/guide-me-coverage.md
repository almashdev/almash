# Guide me coverage (the hub and almash.ca)

Every workflow below has a step file, a Guide me entry in the header menu (this page's workflows first), and step anchors (`data-guide`) on the live screens, checked by each app's `flows.test.ts` (kit `guide-me/check.ts`). Runs are kept per person (`app.guide_me_run`); an Admin reads completions and the drop-off step with `app.guide_me_report`.

| App | Who | Workflow | Step file |
|---|---|---|---|
| Hub | Every staff member, Admins | Decide an item in the Inbox | `hub/src/features/guide-me/flows/hub-approve.json` |
| Hub | Every staff member, Admins | Close a To-do | `hub/src/features/guide-me/flows/hub-close-todo.json` |
| Hub | Every staff member, Admins | Report a bug | `hub/src/features/guide-me/flows/hub-report-bug.json` |
| Site staff portal | Staff, Admins | Answer an enquiry | `site/src/features/guide-me/flows/site-answer-enquiry.json` |
| Site staff portal | Staff, Admins | Report a bug | `site/src/features/guide-me/flows/site-report-bug.json` |

Not covered yet (next pass): hub hiring, leads, phone, Customers and the owner pages; the site's careers, settings and academy setup. The public site has no accounts, so no visitor workflows.
