#!/usr/bin/env bash
# Applies all migrations to a throwaway local Postgres (with a Supabase auth stub) and runs the
# workflow/security tests. Usage: PGHOST=/tmp PGPORT=5432 ./supabase/test/run-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=slash_test_$$
psql -q -U postgres -c "create database $DB"
trap 'psql -q -U postgres -c "drop database $DB" >/dev/null' EXIT
psql -q -U postgres -d $DB -v ON_ERROR_STOP=1 -c "do \$\$ begin create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; exception when duplicate_object then null; end \$\$;"
sed '1d' test/stub.sql | psql -q -U postgres -d $DB -v ON_ERROR_STOP=1
for f in migrations/*.sql; do
  [[ $f == *storage* ]] && continue   # needs Supabase Storage
  psql -q -U postgres -d $DB -v ON_ERROR_STOP=1 -f "$f"
done
psql -q -t -A -U postgres -d $DB -f test/workflow_test.sql 2>&1 | grep -E "PASS|FAIL|ERROR" | sed 's/^psql:[^ ]* NOTICE:  //'
