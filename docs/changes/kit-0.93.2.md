# kit 0.93.2: bank payments pair themselves, emails file themselves (REQ-112)

Nothing changes for a brand that only takes the tag. To switch it on, in the brand:

1. **One migration** from the templates, with the brand's own number as `{{NUMBER_PATTERN}}` (capitals, a regular expression, for
   instance `AB[ -]?[0-9]+`) and `{{TIMEZONE}}`:
   - `sql/bank-receipts.sql.tmpl` where e-Transfers are taken. Then write again `app._bank_owed`, `app._bank_paid`,
     `app._bank_record`, `app._bank_todo` and `app._bank_todo_close` with the brand's tables. `_bank_record` locks the order, checks
     again what is owed, stores the bank reference with the payment, and raises when it does not fit. It must call the same
     function a person's payment goes through, so receipts, emails and statuses follow.
   - `sql/inbound-mail.sql.tmpl`. Then write again `app._mail_people` and `app._mail_items`.
2. **The door**: `app/api/inbound/mail/route.ts`, public, no session, `runtime = 'nodejs'`:
   `export const POST = (req: Request) => takeMail(req, { secret: process.env.MAIL_IN_SECRET, ours: [...], payTo: [...], receipt, file });`
   `ours` never holds the mailbox's own Google address when the mailbox serves several businesses.
3. **Jobs**: `app.bank_receipt_tick()` every 5 minutes, `app.inbound_mail_clean()` once a day.
4. **Screens**: `BankReceipts` for Finance and Admin, `MailList` for the desk, and the emails of an order (`app.inbound_mail_of`) on
   its page. Check the role in the brand before `app.inbound_mail_*`: the kit checks only that the person is active staff.
5. Tests: a proven, exact payment is recorded once; more than is owed, an unknown number and an email without Interac's signature
   are not.

**Off until an owner switches it on.** Recording by itself starts off (`app.bank_receipt_setting`). Until then each e-Transfer is
listed with the order it fits, and a person records it with one tap.

**What the owner does once** (never a thread): paste `assets/mail-in/mail-in.gs` in the mailbox that receives the emails, add the
secret of each site, and run `setup`.

## Every page in the sitemaps (REQ-134)

- `@almash/kit/seo`: list a brand's pages as `PagePart`s, strongest first (a name, a count, and a function from a number to an
  address). `indexResponse(origin, parts, n)` answers the n-th index (at most 50,000 files), `fileResponse(origin, parts, name)` one
  file. Name every index in robots.txt (`indexTotal(parts)`).
- Wrap both in `sitemapLane`: two files are made at once, the next asker gets 503 with Retry-After.
- Titles: `onePerTown(rows)` first (a town listed twice is one page, the other address moves), then `placeNames(places)` and
  `placeTitle(cores, names, after)`: 20 to 60 characters, and no two places share one. Give it the page's words said shorter and
  shorter, each with every choice of the page in it.
- `npx almash-sitemap-check <address>` draws random pages from every kind of file. Each must answer 200, say index and name itself
  as canonical.
