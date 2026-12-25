# infra: a browser may call a brand's sign-in service (Dec 25)

`infra/compose/biz/docker-compose.yml`: `GOTRUE_CORS_ALLOWED_HEADERS: apikey` for every brand. A browser first asks the sign-in service which headers it may send. The service does not name `apikey` by itself (the gateway we leave out did that), so the email-link request was never sent. Only the header name is allowed; which addresses may call stays as it was.

Only CleanGuys calls the service from the browser today. It takes effect when `almash up <slug>` runs after the next server bootstrap.

Test: checked by the CleanGuys side against the real sign-in service 2.197.0 behind Caddy.
