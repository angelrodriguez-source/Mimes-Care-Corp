#!/usr/bin/env bash
# ============================================================
# test-db.sh — Monta la base de datos entera en un Postgres VACIO y
# comprueba los permisos. Es destructivo: nunca contra produccion.
#
# Uso:  TEST_DB_URL='postgresql://postgres:x@localhost:5432/postgres' bash scripts/test-db.sh
# ============================================================
set -euo pipefail
: "${TEST_DB_URL:?define TEST_DB_URL (un Postgres vacio de pruebas)}"

case "$TEST_DB_URL" in
  *@localhost:*|*@127.0.0.1:*) ;;
  *) echo "ERROR: test-db.sh solo se ejecuta contra un Postgres local" >&2; exit 1 ;;
esac

cd "$(dirname "$0")/.."
sql() { psql "$TEST_DB_URL" -q -v ON_ERROR_STOP=1 "$@"; }
export PGOPTIONS='-c client_min_messages=warning'

echo "== Esquema historico"
sql -f supabase/tests/00_supabase_falso.sql -f supabase/schema.sql
for f in $(ls supabase/migration_v*.sql | sort -V); do sql -f "$f"; done

echo "== Migraciones (dos veces: la segunda no debe aplicar nada)"
SUPABASE_DB_URL="$TEST_DB_URL" bash scripts/apply-migrations.sh
SUPABASE_DB_URL="$TEST_DB_URL" bash scripts/apply-migrations.sh | tee /dev/stderr | grep -q "^Hecho: 0 aplicadas"

echo "== Permisos"
for f in supabase/tests/golf_*.sql; do
  PGOPTIONS='-c client_min_messages=notice' sql -o /dev/null -f "$f" 2>&1 | sed 's/^.*NOTICE:  //'
done
echo "== Todo correcto"
