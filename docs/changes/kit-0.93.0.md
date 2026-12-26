# Kit 0.93.0: documents to sign (REQ-112)

Staff upload any PDF. The tool finds the places to fill in, staff check them and send it to one or more people. Each gets a private
link, reads, fills in, agrees and signs, typed or drawn, on a phone or a computer. When the last one has signed, everyone gets the
signed PDF with its certificate. From the reference platform (REQ-1339) and AdRunners 0111, now one part for every business.

- `sql/sign-docs.sql.tmpl`: four tables, the rules and the evidence. What was sent never changes; a signature is append only and carries
  the time of the database; a signed document is never withdrawn, replaced or ended by another one, so a period that was signed for stays
  covered; a withdrawal after one signature needs a reason, and those who signed are told.
- `@almash/kit/sign-docs` (words and model), `/server` (`createSignDocs`: three routes and three jobs), `/Staff` (upload, editor, one
  document), `/SignDocsList`, `/SignForm` (the signer), `/sample` (a made-up PDF for tests), `sign-docs.css`.
- `almash-vendor-pdfjs`: copies pdf.js to `public/vendor/pdfjs` before each build. No bundle carries it.
- `esign` stays what it was: the engine for a business's own agreements. The consent words, the certificate and the hashes come from it.
  The PDF job of `esign.sql.tmpl` is not used, because two businesses have tables of the same names; the signed copy has its own small job.

## Steps for a business

`src/sign-docs/README.md` has the seven steps. In short: five hooks and the template in the next migration, the door passes eight names on,
one server file, three routes, three lines in the tick, two staff pages and `/sign/[token]`, five emails, pdfjs-dist 4.10.38 as a dev
dependency. Give the link of a signer to nobody else: keep `/sign/` out of robots, recordings and app links, and do not store it in an
in-app inbox, because anyone can register an address they have not proven.
