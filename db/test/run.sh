#!/usr/bin/env bash
# 스키마 테스트: 빈 DB 에 마이그레이션을 올리고(up), 제약 테스트를 돌리고,
# 되돌린 뒤(down) 다시 올려 down 도 깨지지 않는지 본다.
#
#   DATABASE_URL=postgres://localhost/fm_test db/test/run.sh
#
# 주의: DATABASE_URL 의 DB 는 비어 있어야 하고, 끝나면 다시 비워진다.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL 을 테스트용 빈 DB 로 지정해 주세요}"
here="$(cd "$(dirname "$0")" && pwd)"
migrations="$here/../migrations"
psql_run() { psql "$DATABASE_URL" -X -q -v ON_ERROR_STOP=1 "$@"; }

existing=$(psql_run -tAc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
if [ "$existing" != "0" ]; then
  echo "public 스키마에 테이블이 $existing 개 있습니다. 빈 DB 에서 돌려 주세요." >&2
  exit 1
fi

for f in "$migrations"/*.up.sql; do psql_run -f "$f"; done
psql_run -f "$here/schema_test.sql"

for f in $(ls -r "$migrations"/*.down.sql); do psql_run -f "$f"; done
left=$(psql_run -tAc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
[ "$left" = "0" ] || { echo "down 뒤에 테이블이 $left 개 남았습니다" >&2; exit 1; }

for f in "$migrations"/*.up.sql; do psql_run -f "$f"; done
for f in $(ls -r "$migrations"/*.down.sql); do psql_run -f "$f"; done
echo "up → 테스트 → down → up → down 통과"
