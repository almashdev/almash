#!/usr/bin/env bash
# The kit's SQL templates, applied to an empty database and checked (npm run test:sql).
#
#   KIT_TEST_PGURL=postgres://postgres@127.0.0.1:5432/postgres packages/kit/bin/test-sql.sh
#
# The URL is a superuser on a server you already run: the script makes the roles (anon, authenticated, service_role,
# kit_owner) when missing and a database kit_test, which it drops first. The database is a PLAIN one on purpose: no
# default privileges, so a template that forgets a grant or a revoke fails here even though the Almash server's
# defaults (infra/pg/create-db.sql.tmpl) would hide it. Assertions never abort; the summary lists every failure.
set -euo pipefail

KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SQL="$KIT/src/sql"
DB="${KIT_TEST_DB:-kit_test}"
ADMIN_URL="${KIT_TEST_PGURL:?set KIT_TEST_PGURL to a superuser URL, for instance postgres://postgres@127.0.0.1:5432/postgres}"
DB_URL="${ADMIN_URL%/*}/$DB"
run() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

echo "== roles and database"
run "$ADMIN_URL" <<SQL
set client_min_messages = warning;
drop database if exists $DB;
do \$\$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'kit_owner'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end \$\$;
create database $DB owner kit_owner;
SQL
run "$DB_URL" -c "alter database $DB set timezone to 'UTC'" -c "revoke all on schema public from public" \
              -c "grant usage on schema public to anon, authenticated, service_role"

echo "== templates (each one transaction, as the owner, in the order of the README)"
for t in platform door signals alerts telephony gsc seo-earned payments payments-webhook-guards manual-payout airwallex-payout airwallex-payout-guards airwallex-payout-proven booking esign learn bug-report chat guide-me photo-render investor-portal checkins steps site-errors self-heal crawl-watch admin-email-quiet blog ai-spend reply-watch lens data-checks social-plan freshness hot-reasons lead-dashboard leads supplier-leads lead-email lead-email-add alert-who chat-waiting chat-cards learn-new-section card-refused plans personal-page live-map live-map-now role-agents agent-undo glance uploads alert-seen todo-admin todo-rules agents-always-answer answer-order six-misses reply-words claim invite-who start-watch hold-renew holiday-greetings list-sorts feed-order sign-docs bank-receipts inbound-mail supplier-quotes step-reminders by-category inbox slow-pages heal-back-on staff-ok agents-learn five-agents agents-words agents-waiting agents-knowledge agents-calls text-fit follow-watch-tick staff-reach ask outreach review-asks collect ask-reach agent-calls; do
  echo "   $t.sql.tmpl"
  sed -e 's/{{BUSINESS}}/kit/g' -e 's/{{NUMBER_PATTERN}}/KT[ -]?[0-9]+/g' -e 's/{{SCHEMA_VERSION}}/1/g' -e 's#{{TIMEZONE}}#America/Toronto#g' -e 's/{{USERS_TABLE}}/app.staff/g' -e 's/{{GSC_PAGES}}/app.gsc_page_totals/g' \
      -e 's/{{STAFF_TABLE}}/app.staff/g' -e 's/{{STAFF_ACTIVE}}/s.active/g' -e "s/{{STAFF_ADMIN}}/(s.owner or s.role = 'admin')/g" -e 's/{{LEAD_TABLE}}/app.lead/g' -e "s/{{LIVE_TOPIC}}/visitors/g" -e 's/{{TODO_PERSON}}/assignee/g' -e "s/{{CLAIM_BUSINESS}}/app.fx_shop/g" -e "s/{{LIVE_MAP_STAFF}}/s.role = 'sales'/g" -e 's/{{CHAT_KEY}}/conversation_id/g' -e 's/{{CHAT_WHO}}/sender/g' -e 's/{{CHAT_VISITOR}}/visitor/g' -e 's#{{CHAT_URL}}#/staff/chat?c=#g' -e 's#{{INBOX_URL}}#/staff/inbox#g' -e 's/{{SITE_HOST_RE}}/kit\\.test/g' -e 's/{{THEIRS}}/order|booking/g' -e 's/{{THEIRS_TAG}}/record/g' -e 's/{{THEIRS_OK}}/confirmed|active/g' -e 's/{{PHONE}}/true/g' -e 's/{{CHAT}}/app.fx_chat/g' -e 's/{{QUIZ_ROLE}}/sales/g' -e 's#{{AGENTS_URL}}#/admin/agents#g' "$SQL/$t.sql.tmpl" \
    | { [ ! -f "$SQL/tests/fixtures/$t-brand.sql" ] || cat "$SQL/tests/fixtures/$t-brand.sql"; [ "$t" != follow-watch-tick ] || sed -n '/^create function app._agent_follow_watch(/,/^end \$\$;/p' "$SQL/follow-ups.sql.tmpl" | sed -e 's/{{ROLE}}/sales/g' -e '$ a revoke all on function app._agent_follow_watch(timestamptz) from public, anon, authenticated;\ngrant execute on function app._agent_follow_watch(timestamptz) to service_role;'; cat; } \
    | case "$t" in crawl-watch|todo-rules|agents-always-answer|answer-order|six-misses|reply-words|agent-undo|step-reminders|supplier-leads|inbox|heal-back-on|agents-learn|five-agents|agents-words|agents-waiting|agents-knowledge|agents-calls|follow-watch-tick|ask|outreach|agent-calls) cat "$SQL/patch-fn.sql.tmpl" - ;; *) cat ;; esac \
    | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
done

echo "== upgrade-grants.sql.tmpl on top (the migration for older databases must change nothing here)"
run "$DB_URL" -1 -c "set role kit_owner" -c "set client_min_messages = warning" -f "$SQL/upgrade-grants.sql.tmpl" >/dev/null

echo "== upgrade-email-routing.sql.tmpl on top, twice (it must change nothing here and be safe to repeat)"
for n in 1 2; do run "$DB_URL" -1 -c "set role kit_owner" -c "set client_min_messages = warning" -f "$SQL/upgrade-email-routing.sql.tmpl" >/dev/null; done
echo "== upgrade-email-ses-only.sql.tmpl on top, twice (kit 0.3.0: marketing may go through SES)"
for n in 1 2; do run "$DB_URL" -1 -c "set role kit_owner" -c "set client_min_messages = warning" -f "$SQL/upgrade-email-ses-only.sql.tmpl" >/dev/null; done

echo "== text-stop.sql.tmpl after them (it changes app.email_may_send, which upgrade-email-routing writes whole)"
cat "$SQL/tests/fixtures/text-stop-brand.sql" "$SQL/patch-fn.sql.tmpl" "$SQL/text-stop.sql.tmpl" | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null

echo "== greeting-partners and sign-docs-chase on top (they change functions of holiday-greetings, text-stop and sign-docs)"
for t in greeting-partners sign-docs-chase; do
  cat "$SQL/patch-fn.sql.tmpl" "$SQL/tests/fixtures/$t-brand.sql" "$SQL/$t.sql.tmpl" | sed 's#{{TIMEZONE}}#America/Toronto#g' | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
done

echo "== upgrade-email-routing.sql.tmpl on an outbox as kit 0.1.1 made it (database ${DB}_old)"
OLD_URL="${ADMIN_URL%/*}/${DB}_old"
run "$ADMIN_URL" -c "set client_min_messages = warning" -c "drop database if exists ${DB}_old" -c "create database ${DB}_old owner kit_owner"
run "$OLD_URL" -1 -c "set role kit_owner" -c "set client_min_messages = warning" -f "$SQL/tests/fixtures/outbox-0.1.1.sql" -f "$SQL/upgrade-email-routing.sql.tmpl" -f "$SQL/tests/fixtures/outbox-0.1.1-check.sql" >/dev/null
run "$ADMIN_URL" -c "drop database ${DB}_old"

echo "== tests (a failed assertion prints a WARNING line and is listed in the summary)"
run "$DB_URL" -f "$SQL/test-helpers.sql" >/dev/null
for f in "$SQL"/tests/[0-9]*.sql; do
  echo "   $(basename "$f")"
  run "$DB_URL" -f "$f" >/dev/null
done

echo "== mail-answer.sql.tmpl on top (it changes what inbound-mail does with an email)"
cat "$SQL/patch-fn.sql.tmpl" "$SQL/mail-answer.sql.tmpl" | sed 's/{{LEAD_TABLE}}/app.lead/g' | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
run "$DB_URL" -f "$SQL/tests/after/mail-answer.sql" >/dev/null
run "$DB_URL" -f "$SQL/tests/after/inbox-leads.sql" >/dev/null
echo "== mail-aside.sql.tmpl on top (what was set aside is shown, and a person passes it on)"
cat "$SQL/patch-fn.sql.tmpl" "$SQL/mail-aside.sql.tmpl" | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
run "$DB_URL" -f "$SQL/tests/after/mail-aside.sql" >/dev/null

echo "== reply-words-all.sql.tmpl on top (a waiting chat shows the last three messages)"
sed -e 's/{{CHAT_KEY}}/conversation_id/g' -e 's/{{CHAT_WHO}}/sender/g' -e 's/{{CHAT_VISITOR}}/visitor/g' -e 's#{{CHAT_URL}}#/staff/chat?c=#g' -e 's/created_at/at/g' "$SQL/reply-words-all.sql.tmpl" | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
run "$DB_URL" -f "$SQL/tests/after/reply-words-all.sql" >/dev/null

echo "== follow-ups.sql.tmpl and agents-supply.sql.tmpl on top (they need the lead of an email)"
for t in follow-ups agents-supply; do
  cat "$SQL/patch-fn.sql.tmpl" "$SQL/tests/fixtures/$t-brand.sql" "$SQL/$t.sql.tmpl" | sed -e 's/{{ROLE}}/sales/g' -e 's/{{OPEN}}/lead/g' -e 's/{{SUPPLY_ROLE}}/ops/g' -e 's/{{SUPPLY_OPEN}}/shop_lead/g' -e 's/{{CHAT}}/app.fx_chat/g' | run "$DB_URL" -1 -c "set role kit_owner" -f - >/dev/null
done
run "$DB_URL" -f "$SQL/tests/after/agents-supply.sql" >/dev/null

echo "== summary"
psql -X -q -At "$DB_URL" -c "select format('%s: %s passed, %s failed', suite, count(*) filter (where passed), count(*) filter (where not passed)) from test.results group by suite order by suite" \
                         -c "select format('FAIL  %s / %s  %s', suite, name, coalesce(detail, '')) from test.results where not passed order by id"
FAILED="$(psql -X -q -At "$DB_URL" -c "select count(*) from test.results where not passed")"
[ "$FAILED" = "0" ] || { echo "FAILED: $FAILED assertion(s)"; exit 1; }

echo "== through the real driver (jsonb parameters round-trip; the payment flows on the fake provider against this database)"
if (cd "$KIT" && node -e "import('postgres')" >/dev/null 2>&1); then
  for t in src/db/postgres.pg.test.ts src/payments/flows.pg.test.ts src/esign/esign.pg.test.ts src/sign-docs/sign-docs.pg.test.ts src/learn/learn.pg.test.ts src/plans/plans.pg.test.ts src/outreach/outreach.pg.test.ts; do
    (cd "$KIT" && KIT_TEST_PGURL="$DB_URL" node --test --experimental-strip-types --no-warnings "$t" > "${TMPDIR:-/tmp}/kit-pg-test.$$" 2>&1) || { cat "${TMPDIR:-/tmp}/kit-pg-test.$$"; rm -f "${TMPDIR:-/tmp}/kit-pg-test.$$"; echo "FAILED: $t"; exit 1; }
    grep -q '^# skipped 0' "${TMPDIR:-/tmp}/kit-pg-test.$$" || { cat "${TMPDIR:-/tmp}/kit-pg-test.$$"; rm -f "${TMPDIR:-/tmp}/kit-pg-test.$$"; echo "FAILED: $t was skipped"; exit 1; }
    rm -f "${TMPDIR:-/tmp}/kit-pg-test.$$"
    echo "   $t passed"
  done
else
  echo "FAILED: the postgres package is not installed (npm install in packages/kit)"; exit 1
fi
echo "ALL TESTS PASSED"
