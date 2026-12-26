# Kit 0.113.0: emails that would arrive together arrive as one (REQ-136)

- Before: one step in an order or a rental could send a person two or three emails in the same minute, and staff got one email for each thing that happened.
- Now `runOutbox` sends one email for them: the newest email's subject "and 2 more updates", the newest on top, one header, one footer, each email a section with its own heading and buttons. Every row in the outbox gets the same result, so counts, bounces and retries work as before. Nothing waits longer than it did.
- Only emails marked by the brand's template are joined (`markTogether`). Always alone: sign-in links and codes, receipts, money and a cancellation for a customer, papers to sign, safety, legal and late notices, summaries, invitations and marketing (`standsAlone`), an email with its own stop link, and an email that failed once.
- Kept apart too: another sender name, another look (a shop's own brand), another answer address, staff and customer email, and more than about 90 KB together (mail apps cut longer ones).
- `combineEmails(parts)` no longer takes a subject and works with content inside one cell or in table rows. No brand used the old form.
- The marks in an email are now `mail:content` (they were `almash:content`): an email of a brand never names another company, also not in a hidden comment. A brand that looks for the old mark itself uses `contentRange` instead (TokenRocket's investor emails).
- A brand's steps: content marks around the heading and body in its layout, `markTogether` where it renders, its own list of codes that go alone, and a test over its whole catalogue. No migration.
