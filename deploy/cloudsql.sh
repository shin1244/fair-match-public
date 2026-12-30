#!/usr/bin/env bash
# Cloud SQL 을 만들고 Cloud Run 의 회원 서버에 연결한다. Google Cloud Shell 에서 실행한다.
#
#   deploy/cloudsql.sh create      DB, 비밀값, 권한을 만든다. 서비스는 바뀌지 않는다
#   deploy/cloudsql.sh connect     서비스에 연결해 회원 기능을 켠다
#   deploy/cloudsql.sh disconnect  회원 기능을 끄고 모집 전 응답으로 돌린다. DB 는 그대로 둔다
#   deploy/cloudsql.sh psql        관리자로 DB 에 접속한다
#
# 중간에 멈추면 같은 명령을 다시 실행한다. 이미 만든 것은 건너뛰고, 비밀값은 새로 만들지 않는다.
set -euo pipefail

PROJECT=${PROJECT:-fairmatch-519201}
REGION=${REGION:-asia-northeast1}
SERVICE=${SERVICE:-fair-match-api}
PUBLIC_URL=${PUBLIC_URL:-https://fairmatch.web.app}
INSTANCE=${INSTANCE:-fair-match}
TIER=${TIER:-db-f1-micro}
DB=fairmatch
APP_ROLE=fm_app

SECRET_ADMIN=fm-db-admin     # postgres 계정의 비밀번호
SECRET_URL=fm-database-url   # 서버가 쓰는 DATABASE_URL
SECRET_HMAC=fm-hmac-key      # 전화번호 HMAC 키

PROXY_VERSION=v2.27.0
PROXY_SHA256=39ed2abcaa073c3b4714585e36a904e2b1d92218c5e07c18224fb73ef4bedde5
PROXY_PORT=${PROXY_PORT:-6543}

ROOT=$(cd "$(dirname "$0")/.." && pwd)
CONNECTION="$PROJECT:$REGION:$INSTANCE"

export CLOUDSDK_CORE_PROJECT=$PROJECT
export CLOUDSDK_CORE_DISABLE_FILE_LOGGING=1 # 비밀번호가 gcloud 로그 파일에 남지 않게 한다

say() { printf '\n▶ %s\n' "$*"; }
die() { printf '\n✗ %s\n' "$*" >&2; exit 1; }

WORK=$(mktemp -d)
PROXY_PID=
cleanup() {
  if [ -n "$PROXY_PID" ]; then kill "$PROXY_PID" 2>/dev/null || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT

# gcloud 가 "없다"고 한 것만 없는 것으로 본다. 권한이나 네트워크 오류면 멈춘다.
exists() {
  local err
  if err=$("$@" 2>&1 >/dev/null </dev/null); then return 0; fi
  if grep -qiE 'NOT_FOUND|not found|does not exist' <<<"$err"; then return 1; fi
  die "$err"
}

has_secret() { exists gcloud secrets versions describe 1 --secret="$1"; }

# 비밀값은 표준 입력으로 받는다. 비밀은 만들어졌는데 값이 없으면 값만 넣는다.
put_secret() {
  if ! exists gcloud secrets describe "$1"; then
    gcloud secrets create "$1" --replication-policy=user-managed --locations="$REGION" --quiet
  fi
  gcloud secrets versions add "$1" --data-file=- --quiet
}

read_secret() { gcloud secrets versions access "${2:-latest}" --secret="$1"; }

instance_state() { gcloud sql instances describe "$INSTANCE" --format='value(state)'; }

start_proxy() {
  command -v psql >/dev/null || die "psql 이 없습니다. sudo apt-get install -y postgresql-client 를 먼저 실행하세요."
  if [ -z "${PROXY_BIN:-}" ]; then
    PROXY_BIN=$WORK/cloud-sql-proxy
    curl -fsSL -o "$PROXY_BIN" \
      "https://storage.googleapis.com/cloud-sql-connectors/cloud-sql-proxy/$PROXY_VERSION/cloud-sql-proxy.linux.amd64"
    echo "$PROXY_SHA256  $PROXY_BIN" | sha256sum --check --quiet || die "받은 cloud-sql-proxy 가 공개된 해시와 다릅니다."
    chmod +x "$PROXY_BIN"
  fi
  "$PROXY_BIN" --gcloud-auth --port "$PROXY_PORT" "$CONNECTION" >"$WORK/proxy.log" 2>&1 &
  PROXY_PID=$!
  export PGHOST=127.0.0.1 PGPORT=$PROXY_PORT PGUSER=postgres PGSSLMODE=disable # 암호화는 프록시가 한다
  PGPASSWORD=$(read_secret "$SECRET_ADMIN")
  export PGPASSWORD
  local i
  for i in $(seq 1 30); do
    if psql -d postgres -Atqc 'SELECT 1' >/dev/null 2>"$WORK/psql.log"; then return 0; fi
    kill -0 "$PROXY_PID" 2>/dev/null || break
    sleep 1
  done
  cat "$WORK/proxy.log" "$WORK/psql.log" >&2
  die "DB 에 접속하지 못했습니다."
}

sql() { psql -v ON_ERROR_STOP=1 -Atq "$@"; }

create() {
  say "필요한 API 켜기"
  gcloud services enable sqladmin.googleapis.com secretmanager.googleapis.com

  say "비밀값 준비"
  if ! has_secret "$SECRET_ADMIN"; then openssl rand -hex 24 | tr -d '\n' | put_secret "$SECRET_ADMIN"; fi
  if ! has_secret "$SECRET_HMAC"; then openssl rand -base64 32 | tr -d '\n' | put_secret "$SECRET_HMAC"; fi

  if exists gcloud sql instances describe "$INSTANCE"; then
    say "Cloud SQL $INSTANCE 는 이미 있습니다"
  else
    say "Cloud SQL $INSTANCE 만들기 ($TIER, $REGION). 이제부터 요금이 나옵니다. 10분쯤 걸립니다"
    gcloud sql instances create "$INSTANCE" \
      --database-version=POSTGRES_16 --edition=enterprise --tier="$TIER" --region="$REGION" \
      --storage-type=SSD --storage-size=10GB --storage-auto-increase --storage-auto-increase-limit=50 \
      --backup --backup-start-time=19:00 --retained-backups-count=7 \
      --ssl-mode=ENCRYPTED_ONLY --deletion-protection \
      --root-password="$(read_secret "$SECRET_ADMIN")" --async --quiet >/dev/null
  fi
  local i
  for i in $(seq 1 120); do
    if [ "$(instance_state)" = RUNNABLE ]; then break; fi
    if [ "$i" = 120 ]; then die "20분이 지나도 준비되지 않았습니다. 잠시 뒤 다시 실행하세요."; fi
    sleep "${POLL_SECONDS:-10}"
  done

  say "DB 와 표 만들기"
  start_proxy
  if [ -z "$(sql -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$DB'")" ]; then
    sql -d postgres -c "CREATE DATABASE $DB"
  fi
  if [ -z "$(sql -d "$DB" -c "SELECT to_regclass('public.users')")" ]; then
    sql -d "$DB" -f "$ROOT/db/migrations/0001_init.up.sql"
  fi

  # 서버는 표를 만들거나 지울 수 없는 계정으로 접속한다.
  if ! has_secret "$SECRET_URL"; then
    local pw
    pw=$(openssl rand -hex 24)
    if [ -z "$(sql -d postgres -c "SELECT 1 FROM pg_roles WHERE rolname = '$APP_ROLE'")" ]; then
      sql -d postgres -c "CREATE ROLE $APP_ROLE LOGIN"
    fi
    sql -d postgres <<<"ALTER ROLE $APP_ROLE PASSWORD '$pw'"
    printf 'host=/cloudsql/%s user=%s password=%s dbname=%s' "$CONNECTION" "$APP_ROLE" "$pw" "$DB" | put_secret "$SECRET_URL"
  fi
  sql -d "$DB" <<SQL
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $APP_ROLE;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO $APP_ROLE;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO $APP_ROLE;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO $APP_ROLE;
SQL
  echo "표 $(sql -d "$DB" -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")개"

  say "서버 계정에 권한 주기"
  local account role secret
  account=$(gcloud run services describe "$SERVICE" --region="$REGION" --format='value(spec.template.spec.serviceAccountName)')
  if [ -z "$account" ]; then
    account="$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')-compute@developer.gserviceaccount.com"
  fi
  echo "$account"
  for role in roles/cloudsql.client roles/firebaseauth.admin; do
    gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$account" --role="$role" --condition=None --quiet >/dev/null
  done
  for secret in "$SECRET_URL" "$SECRET_HMAC"; do
    gcloud secrets add-iam-policy-binding "$secret" --member="serviceAccount:$account" --role=roles/secretmanager.secretAccessor --condition=None --quiet >/dev/null
  done

  say "다 됐습니다. 서비스는 아직 바뀌지 않았습니다. 연결하려면: $0 connect"
}

connect() {
  has_secret "$SECRET_URL" || die "먼저 $0 create 를 실행하세요."
  say "$SERVICE 에 연결하기"
  # 가장 작은 사양은 접속을 25개까지 받는다. 서버 하나가 4개까지 쓰므로 새 버전으로 바뀌는 동안에도 넘지 않게 한다.
  # HMAC 키는 바뀌면 안 되므로 버전을 고정한다.
  gcloud run services update "$SERVICE" --region="$REGION" --quiet \
    --set-cloudsql-instances="$CONNECTION" \
    --update-secrets="DATABASE_URL=$SECRET_URL:latest,FM_HMAC_KEY=$SECRET_HMAC:1" \
    --update-env-vars="FM_FIREBASE_PROJECT=$PROJECT,FM_PUBLIC_URL=$PUBLIC_URL" \
    --max-instances=3
  check 200 "회원 기능이 켜졌습니다. 진행 중인 시즌이 없으면 화면은 모집 전 그대로입니다."
}

disconnect() {
  say "$SERVICE 에서 회원 기능 끄기"
  gcloud run services update "$SERVICE" --region="$REGION" --quiet --remove-secrets=DATABASE_URL
  check 404 "회원 기능이 꺼졌습니다. DB 와 회원 정보는 그대로 있습니다."
}

# 동의서 목록은 회원 기능이 켜졌을 때만 JSON 으로 200 이다. Hosting 이 /api 를 넘기지 않으면 HTML 로 200 이 온다.
check() {
  local url="$PUBLIC_URL/api/v1/consents/current" got
  got=$(curl -s -m 30 -o /dev/null -w '%{http_code} %{content_type}' "$url" || true)
  case "$got" in
    "200 application/json"* | "404 "*) ;;
    *) die "$url 의 응답이 이상합니다: $got" ;;
  esac
  [ "${got%% *}" = "$1" ] || die "$url 의 응답이 ${got%% *} 입니다. $1 이어야 합니다."
  say "$2"
}

case "${1:-}" in
  create) create ;;
  connect) connect ;;
  disconnect) disconnect ;;
  psql) start_proxy; psql -d "$DB" ;;
  *) sed -n '2,9s/^# \{0,1\}//p' "$0"; exit 2 ;;
esac
