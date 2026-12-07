#!/usr/bin/env bash
# Runs migrations + behavioural tests against a THROWAWAY local Postgres (never Supabase).
# Usage: PGHOST=/tmp/hs_pg PGPORT=54999 PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=hs_test_$$
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
P="psql -v ON_ERROR_STOP=1 -q -d $DB"
$P -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do $P -f "$f"; done
$P -f supabase/tests/10_rls_and_flows.sql
