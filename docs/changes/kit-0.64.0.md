# Kit 0.64.0: stricter rules for the role agents (REQ-050)

For a business that adds the role agents (`sql/role-agents.sql.tmpl`) from now on. The seven sites that have them carry the same text in their own migration.

- An amount in a message must be one our own records show as money in this run, and a percentage one of percentages. A number a customer typed, or a field that holds what a customer asked for, is never our price. Amounts in words are refused.
- Nothing is given away: no waived fee, half price, discount, "on us", "costs nothing". "Free" passes only when our published facts call that same thing free.
- A day needs its month and comes from a record or the item. Everyday numbers pass: 3 nights, 1 to 2 business days, a street number from the record.
- A link leads only to the business's own site, also when it is written with spaces or words. No account, handle or address of anyone else.
- An answer to a waiting person goes only to that person, and a call that names two records is refused.
- Text cannot hide in a nested value, a field name or an argument of another type.
- `agents-sql.mjs` exports the sites of a business.
