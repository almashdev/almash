# Kit 0.84.0: who a first email to a business may go to (REQ-105)

`sql/invite-who.sql.tmpl`: `app.is_shared_mailbox(email)` and `app.is_own_domain(email, website)`, with the order of the rules and what to keep as proof written at its top. From the check of the invitations of Ajar (its migration 0200) and Boook (0202) against Canada's anti-spam and privacy law.

Ajar and Boook have both functions already and do nothing. Boook's list of mailbox words is the longer one (stay@, marina@, limo@). A brand that starts to write to businesses copies the file as a migration after `claim`.

No table, no code change, nothing is sent by this. It is a check of the published law and guidance, not a lawyer's opinion.
