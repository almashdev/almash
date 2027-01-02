# Almash (hub + almash.ca site): notification registry (generated Dec 5 2026)

Source: this repo's email catalogue plus the kit investor emails. Reference: the CarmaCars alert matrix. Email goes through the notification outbox (Amazon SES).

- Portals: public site almash.ca (contact, careers), hub (staff portal, owner), SSO to every brand
- Push: FCM from the hub (hub/src/lib/server/notify.ts)
- SMS: hub text gateway on the shared line (hub/src/app/internal/v1/comms/text); the site sends no texts. Missed callers get one fixed text a day only when the owner turns it on (hub 0037, off by default)
- In-app: hub inbox and digest (hub.push_outbox, app.digest_queue); no per-role rule table

## Emails

| Code | Goes to | Category | Moment | Wired in code |
| --- | --- | --- | --- | --- |
| `enquirer_request_received` | enquirer | transactional | To the person who sent the contact form, at once. | yes |
| `customer_sign_in_code` | customer | transactional | A customer asks to sign in with the Almash login (6 digit code, 10 minutes) | yes (hub/db/migrations/0033_customer_login.sql) |
| `staff_enquiry_new` | staff | staff | To Admins and the extra addresses in Settings, at once. | yes |
| `staff_site_alert` | staff | staff | To Admins when a watchdog raises an alert. | yes |
| `staff_site_recovered` | staff | staff | To Admins when the alert clears. | yes |
| `staff_job_failed` | staff | staff | To Admins after three failures in a row. | yes |
| `enquirer_chat_reply` | enquirer | transactional | Staff answer a live chat on almash.ca after the visitor left the page and left an email (once per ten minutes) | yes |
| `applicant_application_received` | applicant | transactional | To an applicant, at once. | yes |
| `applicant_interview_invite` | applicant | transactional | Staff set an interview for a candidate (hub app._interview_invites) | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `applicant_interview_moved` | applicant | transactional | An interview time changes | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `applicant_interview_cancelled` | applicant | transactional | An interview is cancelled | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `staff_interview_invite` | staff | staff | An interviewer is added to a candidate interview (calendar invite) | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `staff_meeting_invite` | staff | staff | A staff meeting or call is created (calendar invite) | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `staff_meeting_updated` | staff | staff | A staff meeting changes | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `staff_meeting_cancelled` | staff | staff | A staff meeting is cancelled | yes (hub/db/migrations/0017_staff_meeting_calls.sql) |
| `staff_agreement_reminder` | staff | staff | A new staff member has not signed the agreement | yes (hub/db/migrations/0014_staff_onboarding.sql) |
| `staff_agreement_signed` | staff | staff | A staff member signs the agreement (to the owner) | yes (hub/db/migrations/0014_staff_onboarding.sql) |
| `staff_academy_reminder` | staff | staff | A staff member has academy lessons left | yes (hub/db/migrations/0014_staff_onboarding.sql) |
| `staff_digest_morning_admin` | staff | staff | Morning digest, one per person across every business | yes (hub/db/migrations/0015_admin_inbox.sql) |
| `staff_digest_eod_admin` | staff | staff | End-of-day digest | yes (hub/db/migrations/0015_admin_inbox.sql) |
| `staff_missed_call_urgent` | staff | staff | A missed caller needs somebody now (accident, locked out, stranded, no show, a third call in two hours): everyone on shift, else the owner, by email and phone alert | yes (hub/db/migrations/0037_missed_calls.sql) |
| `staff_server_alert` | staff | staff | The server reports a fault: a site near its limit at once, any other fault after 4 minutes; to the owner, by email and phone alert, one message for each business in two hours, and once more when it gets worse | yes (hub/db/migrations/0059_server_alert_told.sql) |
| `applicant_offer` | applicant | account | Staff move a candidate to offer (hub app.hire_move, 0021) | yes (hub/db/migrations/0021_hiring_decision_emails.sql) |
| `applicant_referred` | applicant | account | An Admin refers a candidate to Sales (app.hire_refer, 0036); its button opens /careers/yes | yes (hub/db/migrations/0036_hire_refer.sql) |
| `applicant_declined` | applicant | account | Staff move a candidate to declined, or decline at screening (0021) | yes (0021) |
| `applicant_withdrawn` | applicant | account | Staff move a candidate to withdrawn (0021) | yes (0021) |
| `staff_hired_welcome` | new hire | account | The owner hires a candidate (app.hire_make_staff, 0021) | yes (0021) |
| `investor_sign_in` | investor | account | An investor asks to sign in | yes (kit investor/email.ts) |
| `investor_invite` | investor | account | Staff invite an investor | yes (kit investor/email.ts) |
| `investor_document_updated` | investor | transactional | An investor document is updated | yes (kit investor/email.ts) |

## Gaps against the CarmaCars standard

- Fixed Dec 5 (hub 0021): candidate moves to offer, declined or withdrawn now email the applicant.
- Fixed Dec 5 (hub 0021): hiring sends the new hire a welcome email (staff_hired_welcome).
- Candidate: Staff alert when an applicant applies (site/src/features/careers/actions.ts:47-48 emails only the applicant).
- Verified: Every brand vendors kit 0.2.1 (cleanguys 0.1.7). Kit 0.3.0 (almash packages/kit, SES for every category, no Resend) is not in any brand. PiggyBank still sends marketing through Resend only (piggybank/src/integrations/mail/index.ts:17). Fix: re-vendor 0.3.0 and apply sql/upgrade-email-ses-only.sql.tmpl per brand.
- Verified: Texts leave through the hub gateway on the shared line in six brands (AdRunners, BuyBack, CleanGuys, Boook, Ajar, Zillions). TokenRocket and PiggyBank have no text queue. The shared Quo/Twilio line itself is REQ-065, not started: it needs the Quo key and a Twilio account from the owner, so texts cannot reach phones yet.
- Verified: No brand has the CarmaCars staff alert rule table (who, tier, topic, enabled) or per-role routing; staff mail goes to a generic staff list.
- Verified: Investor portal emails (sign_in, invite, document_updated, kit investor/email.ts) are sent in every brand but are in no brand catalogue, so no registry lists them.
- Verified: No check fails a build when an event has no registry entry (REQ-030 not started).
