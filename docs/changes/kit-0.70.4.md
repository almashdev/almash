# Kit 0.70.4: an Admin's To dos go to Admins (REQ-116)

The kit writes To dos about bug reports, crashes, self-healing and AI spend without a role. A To do list that shows such a To do to everyone then showed it to every staff member, with a link that answers "not found". `sql/todo-admin.sql.tmpl` gives those To dos the role admin and adds `app.todo_seen(role, person)`: an Admin To do shows to Admins and to the person an Admin gave it to.

The package installs no SQL by itself. One migration per brand, in its next release:

1. the `pg_temp.patch_fn` block of the kit's `patch-fn.sql.tmpl`
2. `todo-admin.sql.tmpl` with `app.staff` for `{{STAFF_TABLE}}`
3. the brand's own lines below
4. the brand's usual schema marker line

Zillions already shows a To do without a role to Admins only, and BuyBack has its own fix: neither needs anything. In the other five the change was tried on a database built from the migrations on main: another staff member stops seeing the To do, an Admin and the person it is given to still see it, and no database test changed its result.

## Ajar

```sql
select pg_temp.patch_fn('app.d_todos(jsonb)'::regprocedure, $o$from app.todo where done_at is null$o$, $n$from app.todo where app.todo_seen(role, assignee_staff_id) and done_at is null$n$);
```

## Boook

```sql
select pg_temp.patch_fn('app.s_tasks(jsonb)'::regprocedure, $o$from app.todo d where d.done_at$o$, $n$from app.todo d where app.todo_seen(d.role, d.assignee_staff_id) and d.done_at$n$);
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$from app.todo where done_at is null)$o$, $n$from app.todo where app.todo_seen(role, assignee_staff_id) and done_at is null)$n$);
select pg_temp.patch_fn('app.s_today(jsonb)'::regprocedure, $o$where done_at is null and (snoozed_until$o$, $n$where app.todo_seen(role, assignee_staff_id) and done_at is null and (snoozed_until$n$);
grant execute on function app.todo_admin_role() to service_role;
```

## CleanGuys

```sql
select pg_temp.patch_fn('app.todos_list(jsonb)'::regprocedure, $o$from app.todo t
           where ($o$, $n$from app.todo t
           where app.todo_seen(t.role, t.assignee) and ($n$);
select pg_temp.patch_fn('app.overview(jsonb)'::regprocedure, $o$from app.todo where done_at is null and due_at < now())$o$, $n$from app.todo where app.todo_seen(role, assignee) and done_at is null and due_at < now()),
    'open_todos', (select count(*) from app.todo where app.todo_seen(role, assignee) and done_at is null)$n$);
revoke all on function app.todo_seen(text, uuid) from service_role;
```

## AdRunners

```sql
select pg_temp.patch_fn('app.staff_todos()'::regprocedure, $o$from app.todo t where t.done_at is null or t.done_at > now() - interval '2 days'$o$, $n$from app.todo t where app.todo_seen(t.role, t.assignee_staff_id) and (t.done_at is null or t.done_at > now() - interval '2 days')$n$);
select pg_temp.patch_fn('app.staff_overview()'::regprocedure, $o$from app.todo where done_at is null)$o$, $n$from app.todo where app.todo_seen(role, assignee_staff_id) and done_at is null)$n$);
revoke all on function app.todo_seen(text, uuid) from service_role;
```

## TokenRocket

```sql
revoke all on function app.todo_seen(text, uuid) from service_role;
```
