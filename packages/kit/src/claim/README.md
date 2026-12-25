# @almash/kit/claim

A business takes over its own page (REQ-112): proof first, then its details, a password, the terms, and the full account is open.

- **Proof.** A one-time link, sent to the address the business shows on its own website, or to an address at exactly that website's domain. Never a look-alike, a free mail domain (unless that very address is on the site), a school or an internet provider, a website shared by several businesses, or a website that is one page on a domain. Anybody else: a person calls or looks at a document, and then sends the link. A claim alone opens nothing. The proof is asked again when the link is opened.
- **The website of the first listing.** Open maps can be edited by anyone. A website that is not the one we first listed the business with never proves anything by itself, however long ago it changed: whoever changed it also decides what it shows, the phone number and street we knew included. The brand keeps that fact (`site_moved`, set with `biz_claim_moved(old, new)`), and marks what it cannot tell. `biz_claim_host` is the one reader of hosts: null when a browser could read the address in another way (`plainSite` in `supply/kinds` is the same check at import).
- **A no counts.** After an undo every claim of that page goes to a person. After a refusal or an end by the team that address gets no link for 30 days, and others at that page wait for a person too.
- **One answer for everybody**, whether the page exists, has an owner or not. Tries are limited by place, by page and by address.
- **Steps**, each saved. The link gives a session of the steps only (cookie), not an account. The account is always for the address that was proven.
- **Reminders** on day 2, 5 and 10, one email a day for an address, then a To do. They stop when the claim ends: done, "I did not ask for this", unsubscribed, page removed, or 30 days.
- **Staff** see every claim with its proof. An Admin undoes a wrong one: the brand's `biz_claim_detach(claim, true)` puts the page back as it was, closes the account and holds its money. An owner who deletes the account gives the page back (`biz_claim_forget` calls it with false), and the claim can still be marked as wrong.

Wire it up:
1. Migration: the type and functions named at the top of `sql/claim.sql.tmpl` (example: `sql/tests/fixtures/claim-brand.sql`), then the template with `{{CLAIM_BUSINESS}}` and `{{TIMEZONE}}` filled, then one row in `app.biz_claim_terms`. Call `app.biz_claim_close(business, why)` where a page is removed, and `app.biz_claim_forget(account, email)` where an account is deleted, before it is emptied.
2. Pages with `claim/ClaimParts` and `claim/claim.css`: start (`biz_claim_start`; queue `send` with the email and answer the same words always), the emailed link (`biz_claim_view`, `biz_claim_enter`, `biz_claim_again`, `biz_claim_stop`), the steps (`biz_claim_steps`, `biz_claim_save`; when it is `done`, sign the person in and email `tell`).
3. A document: check `biz_claim_key(key)` before you store the file, then `biz_claim_doc`; delete the file it gives back as `drop`.
4. The job every few minutes: `biz_claim_due`: queue `mails`, delete `docs`.
5. Staff: `biz_claim_list`, `biz_claim_do` behind the brand's door (undo: Admin), drawn with `claimLine` and `claimActs`.

There is no code by phone: the shared line sends texts, most published numbers are landlines, and numbers from open maps are not proof. A person calls.
