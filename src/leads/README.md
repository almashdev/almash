# @almash/kit/leads

An unfinished form and a phone number given for the photos become leads, and every lead has a next step (REQ-123).

What it does:
- **Typed, not sent.** A name, an email address or a phone number is saved when the person leaves the field and it is complete: one open row for each form and browser. Nothing else that is typed is sent. After `capture_minutes` with no sending it is a lead; the same person's open lead is used again. Sending the form closes the row. No account is ever opened for a typed address.
- **The phone box.** After N free photos (or before the full availability) one box asks for a mobile number: Continue, Skip for now, sign in, and offers by text (not ticked). A number is remembered 90 days in a cookie without the number, a skip until the browser closes. Signed-in people are never asked. Every photo stays in the HTML.
- **Follow-up.** Take a lead or the next free one; a claim without contact ends after `claim_minutes`; each call, text, email or visit gets an outcome and a time to try again; a lead nobody contacted opens a To do after `follow_minutes`; a booking closes it as won. One "finish your request" email to a person in all, never to someone who unsubscribed.
- **Privacy.** With Global Privacy Control, or when `allowed()` is false, nothing unsent is saved. When a visitor chooses the least after typing, call `forgetUnsent()` (leads/capture). Rows are deleted after `keep_days`, and so is a lead made of one that nobody contacted.

Wire it up:
1. Migration: the functions named at the top of `sql/leads.sql.tmpl` (a whole example: `sql/tests/fixtures/leads-brand.sql`), then the template with `{{TIMEZONE}}` filled. Read and write through the brand's own gateway and door: visitors `lead_typed`, `lead_form_done`, `lead_forget`, `lead_phone`, `lead_box_count`; staff `lead_take`, `lead_give_back`, `lead_outcome`, `lead_typed_of`, `lead_box_report`; the brand's own erasure of a person calls `lead_erase(email, phone)`; the job `lead_follow` every 5 minutes, which returns the new leads and the emails to send (category marketing, with the unsubscribe link).
2. Route `/api/leads`: `export const { GET, POST } = createLeadsRoute({ rpc, forms, visitor, account, staff, limit, onLead })`.
3. Public layout: `<LeadsSetup brand rules allowed />` from a client file, and `leads/leads.css` (set `--akpb-*`).
4. Each form: `<CaptureForm form="contact" />` inside the `<form>`, and `captureSent('contact')` when it went through. A form without contact fields: `started`.
5. A gallery: `const { show, locked, box } = usePhotoGate(photos.length)`; press or swipe calls `show(i, () => setAt(i))`; draw `{box}` once. A calendar: `const { ask, box } = usePhoneBox()` and `ask('dates', () => setAll(true))`.
6. The phone app: `PhoneBox` from `native-app/PhoneBox`; for its forms one `createUnsent({ read, keep, id, post })` from `leads/app` and `useUnsentForm(unsent, form, about, values)` in each (`left` on blur, `sent` when it went through); and one act of its own API that calls `leadOp`.
7. A line in the privacy policy, and the rates of the box and the source words (`sourceWords`, `heldLine`, `gateTotals`) on the staff leads page.
8. The lead's page, beside the call button: `<CallResult id act />` from `leads/call`, only while the lead is open, with `leads/leads.css` (and `--akpb-*` on a dark page). The action passes `callTap(fd)` to `lead_outcome`. An app draws `CALL_TAPS`.

## Supplier leads (sql/supplier-leads.sql.tmpl)

For a site that lists other businesses' items and takes the requests itself. The business hears of requests, unsent forms and long looks, never of who: no name, email, phone or account id. `app.mask_contact` hides contact details in every text one side writes for the other.
- Apply after `leads.sql.tmpl`, with `sql/patch-fn.sql.tmpl` in the same migration; write `app.biz_about(path)` and `app.biz_own(business, account)` before it and teach `app.lead_open` the form `long_look`.
- What a business reads never follows from a typed contact: a person is their signed-in account, else their browser. An unsent form is listed after half an hour and goes when the form is sent or taken back.
- Call `app.biz_lead_add` (stage `request`) when a request is sent; show `app.biz_leads(business)` to the business; email from `app.biz_lead_due()` in a job (at most once a day each).
- Pages: `<LookWatch about={path} />` (leads/capture). App: `unsent.look(path, signedIn)` after the same time on the screen. A page named by a record id (`/ask/<uuid>`) is matched by `publicPage` in the route deps, or the id is masked.
