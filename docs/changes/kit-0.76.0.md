# Kit 0.76.0: To do rules (REQ-112)

`sql/todo-rules.sql.tmpl`: the right role for each To do, one "contact this person" To do per person, handed-back work that closes, answers to staff requests, and bug reports that open again when the fault comes back. A brand that only takes the new version changes nothing.

## How a brand takes it

One migration, in this order:

1. the `pg_temp.patch_fn` block of `patch-fn.sql.tmpl`
2. `todo-rules.sql.tmpl` with `{{STAFF_TABLE}}`, `{{STAFF_ACTIVE}}`, `{{STAFF_ADMIN}}`, `{{TIMEZONE}}`, and `{{TODO_PERSON}}`: the column of `app.todo` that names the person it was given to (`assignee`, `assignee_id` or `assignee_staff_id`)
3. the brand's own rows in `app.todo_rule`. `src` is the first word of the To do's source (else its kind, else the first word of its subject). `one_person` is for "contact this person" kinds only: never money, a missed call or a waiting chat. An Admin kind needs `admin_only`, the reason why nobody else can do it: when another role can, give it that role
4. `select app.todo_rules_apply();` for the To dos that are open now
5. for each request table with `status`, `asked_by` and `decided_by`: `create trigger refund_ask_told after update of status on app.refund_ask for each row execute function app.ask_answered('refund', '/staff/approvals');` A third argument names the column with the reason of the person who decided, only where that column is theirs
6. the brand's usual schema marker line, and the new names in `db/tests/02_security.sql`

In the brand's test database: `alter database ... set app.todo_strict = 'on'`. A To do for an Admin without a written reason then fails the tests.

Good to know:

- An insert that joins an open To do returns no row. A writer that needs the id reads it again.
- A To do that joined another is kept whole in `app.todo.merged`. When a job closes the first one, what joined it opens again. When a person ticks it off, all of it is done.
- `app.alert_who(url)` finds the person from the page, so a writer must give the page of the lead, not the list.
- A To do table with a unique `ref` over closed rows too can never raise the same thing twice: make that index `where done_at is null`.
- `app.reply_watch` looks at handed-back work every 10 minutes. No new job.
