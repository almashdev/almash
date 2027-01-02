# sign-docs: any PDF, filled in and signed by one or more people

Staff upload a PDF, the tool finds the places to fill in, staff check them and send. Each signer gets a private link, reads,
fills in, agrees and signs, on a phone or a computer. When the last one has signed, everyone gets the signed PDF with its
certificate. `esign` stays the engine for a business's own agreements (its text, one signer, versions); this module is for any
other PDF. It has its own tables and evidence chain, so a business without `esign.sql.tmpl` can use it, and it takes the
certificate, the consent words and the hashes from `esign`.

## Rules the database keeps

- What was sent does not change. For a change: withdraw it, or make a new one from it.
- A signed document is never withdrawn, replaced or ended by another one. A longer period gets a new document beside it.
- The time of a signature is the database's clock. Nobody can type it.
- After one signature a document is withdrawn only with a reason, and the people who signed get it by email.
- A link is stored as a hash. A wrong or withdrawn link shows nothing; an ended one says so and nothing else.
- When a signer deletes their account, what nobody signed is withdrawn and its PDFs go. What somebody else signed waits for the desk, which gets a To do.
- The emails about the signed copy or a withdrawal are kept until the mailer takes them; after five tries the desk gets a To do.
- One email a day per signer, 10 in all; a daily limit per sender (not for an Admin, and not for the news of a withdrawal). Titles and names cannot hold a link.

## What a business adds

1. Migration: the five hooks named at the top of `sql/sign-docs.sql.tmpl` over its own tables, then the template, then its staff
   door passes `sign_docs`, `sign_doc`, `sign_doc_file`, `sign_people` (reads) and `sign_doc_new`, `sign_doc_save`,
   `sign_doc_send`, `sign_doc_act` (writes) to `app.sign_docs_door(name, p, staff, role)`. A server role with one door only: take
   the grants it does not use away again (it needs `sign_page`, `sign_page_file`, `sign_sign`, `sign_doc_untold`, `sign_copies_take`,
   `sign_copy_filed`, `sign_copy_failed`, `sign_notices_take`, `sign_notices_sent`, `sign_files_due`, `sign_files_gone`, `sign_docs_chain_watch`).
   Call `app.sign_doc_party_moved` where two people are merged and `app.sign_doc_party_gone` where an account is deleted. A document
   sent to a lead or to a typed address belongs to the same person: end the unsigned ones too, but only when the account had proved
   that address. Otherwise a stranger who types somebody's address could withdraw their documents.
2. `createSignDocs({...})` from `sign-docs/server` in one server file, and three routes: `/api/staff/sign-doc` (`staffList`),
   `/api/staff/sign-doc/[id]` (`staffDoc`), `/api/sign/[token]` (`signer`). The write check for another website stays on them.
3. The tick calls `copies()` every minute, `clearFiles()` every hour and `check()` once a day; with `sql/sign-docs-chase.sql.tmpl` also `chase()` once a day, in the morning. `mail` answers false when the address is
   blocked or the email could not be queued. If the outbox keeps the whole email, empty the body of the `document_*` ones when they
   are sent or stopped: the link in it opens the document. A failed one keeps its body for one day, because the repair job may send
   it again; empty it after that, for example in `sign_notices_take`. Emptied earlier, a blank email goes out.
4. Pages: the staff list (`SignDocUpload` and `SignDocsList`), one document (`SignDoc`), and `/sign/[token]` (`open()`, then
   `SignDocument` with `CONSENT_TEXT` from `esign`), private and not indexed. A
   business whose `/sign/` is taken puts its own address in the two `'/sign/'` of the template (Zillions: `'/document/'`). `sign-docs.css` once, with the brand's `--sd-*`.
5. The emails: `signMailWords(code, vars)` gives the words of the five, built with the brand's own template, and one row for
   each in the registry of notifications (`SIGN_MAILS`).
6. `pdfjs-dist` as a dev dependency (4.10.38) and `almash-vendor-pdfjs` before each build. The CSP needs `worker-src 'self'`, and
   `'wasm-unsafe-eval'` only on the pages that show a PDF: the signer's page, the staff list and one document.

7. The guide of the staff names the labels of these screens: add `node_modules/@almash/kit/src/sign-docs` to `ui` in `learn.config.json`.

`sign-docs/sample` makes a made-up agreement for tests.
