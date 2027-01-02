# kit 0.134.0: a function setting the server refuses is found before the release (REQ-150)

- `bin/check-migrations.mjs` refuses a new migration in which a function has a setting of its own such as `set app.staff_id = ''`. The server's postgres role is no superuser and may not do that, while a laptop's postgres may: the full check of an Ajar release stopped on it. Use `set_config(name, value, true)` inside the function and put the old value back.
- Every brand gets it with its next kit. Nothing else changes.
