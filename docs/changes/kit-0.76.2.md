# Kit 0.76.2: an ID photo nobody can read is asked for again at once (REQ-112)

No database change.

`security`: `idPhotoProblem(sharp, bytes, who, side)` looks at a photo of an ID the moment it arrives. It gives the exact reason to ask for another one: too small, too dark, too bright, blurred, not a photo, or the same photo as the other side. Null means it can go on.

- Plain measurements of the picture. Nothing on the ID is read, and no ID is approved by the site: staff still decide each one.
- Nobody is locked out. A side is asked for again once a day. After that the photo goes to staff whatever it looks like.
- A PDF is not looked at.

**For a brand that takes ID photos (Ajar, Boook, BuyBack):** call it in the upload route after the type check and before the file is stored, with the brand's own `sharp`. `who` is the account or the sale. Answer 422 with the words, so the queue shows them with Retry and Remove.

Also: the note of 0.76.0 said to set `app.todo_strict` on the test database. The database user of CI may not do that. Use a trigger that runs before the rules: see `db/tests/00_todo_strict.sql` in any brand.
