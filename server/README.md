# server

시즌 1 회원 API 서버입니다. 실행 파일은 [`cmd/api`](../cmd/api/)이고, 요청과 응답은 [API 명세](../api/openapi.yaml)를 따릅니다.

지금은 가입, 로그인, 동의, 내 계정, 탈퇴와 시즌 보기까지 11개 작업이 있습니다. 명세의 나머지 38개(프로필, 사진, 참가 신청, 후보, 매칭 등)는 `501 not_implemented`로 답합니다.

| 폴더 | 하는 일 |
| --- | --- |
| [`httpapi`](httpapi/) | 경로, 쿠키와 CSRF 헤더, JSON, 로그 |
| [`app`](app/) | 작업의 순서와 DB |
| [`rules`](rules/) | DB와 상관없는 규칙(나이, 전화번호, 순위, 매칭) |
| [`phoneauth`](phoneauth/) | Firebase 휴대폰 인증. 서버에서 Firebase를 아는 곳은 여기뿐입니다 |
| [`pg`](pg/), [`config`](config/) | DB 연결, 환경 변수 |
| [`api`](api/), [`apierr`](apierr/) | 명세와 같은 자료형, 오류 코드 |

## 설정

`DATABASE_URL`이 없으면 회원 기능을 끄고 [모집 전 응답](../api/README.md#모집-전-api-실행)만 합니다. 있으면 아래 값이 모두 있어야 하고, 하나라도 틀리면 뜨지 않습니다. Cloud Run은 새 버전이 뜨지 않으면 이전 버전을 계속 씁니다.

| 환경 변수 | 값 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 주소. [스키마](../db/)를 먼저 올려 둡니다 |
| `FM_HMAC_KEY` | 전화번호 HMAC의 키. `openssl rand -base64 32`로 만듭니다 |
| `FM_FIREBASE_PROJECT` | Firebase 프로젝트 ID. 이 프로젝트의 토큰만 받습니다 |
| `FM_PUBLIC_URL` | 웹 주소. 동의서 링크에 씁니다 |

- `DATABASE_URL`과 `FM_HMAC_KEY`는 비밀값입니다. 저장소에 넣지 말고 Secret Manager 같은 곳에 두세요.
- **`FM_HMAC_KEY`는 바꾸거나 잃어버리면 안 됩니다.** 번호 원문이 없어서, 키가 바뀌면 이미 가입한 사람과 이용을 제한한 번호를 찾을 수 없습니다. DB 백업과 따로 보관하세요.
- 서버를 실행하는 서비스 계정에 [Firebase Authentication 관리자](https://firebase.google.com/docs/projects/iam/roles-predefined-product)(`roles/firebaseauth.admin`) 역할이 있어야 합니다. 세션을 만들고 탈퇴한 번호를 지울 때 씁니다.

## Cloud SQL 연결

[`deploy/cloudsql.sh`](../deploy/cloudsql.sh)가 Cloud SQL을 만들고 Cloud Run에 연결합니다. 프로젝트 소유자로 로그인한 [Cloud Shell](https://shell.cloud.google.com/)에서 실행하세요.

```sh
git clone https://github.com/shin1244/fair-match-public && cd fair-match-public
deploy/cloudsql.sh create   # DB, 비밀값, 권한. 여기서부터 DB 요금이 나옵니다
deploy/cloudsql.sh connect  # 서비스에 연결
```

- `connect`를 해도 `seasons`에 열린 시즌이 없으면 화면은 모집 전 그대로입니다. 되돌릴 때는 `deploy/cloudsql.sh disconnect`를 씁니다.
- 비밀값 세 개는 Secret Manager에만 있습니다. `fm-hmac-key`는 따로 한 번 더 보관하세요. 이것을 잃으면 가입한 사람을 찾을 수 없습니다.
- 서버가 쓰는 `fm_app` 계정은 행을 읽고 쓰기만 하고, 표를 바꾸거나 지울 수 없습니다. 스키마를 바꿀 때는 `deploy/cloudsql.sh psql`로 접속합니다.
- 기본 사양 `db-f1-micro`는 Google이 [실제 운영에는 쓰지 말라고 하는](https://docs.cloud.google.com/sql/docs/postgres/instance-settings) 시험용이고 가동률 보장이 없습니다. 모집을 열기 전에 올리세요. 바꾸는 동안 1분 안쪽으로 멈춥니다.

```sh
gcloud sql instances patch fair-match --tier=db-custom-1-3840
```

## 로그인이 이어지는 방식

1. 웹이 Firebase에서 받은 ID 토큰을 보냅니다. 서버는 서명, 프로젝트, 만료와 함께 휴대폰으로 인증했는지, 인증한 지 5분이 지나지 않았는지 확인합니다.
2. 서버가 [Firebase 세션 쿠키](https://firebase.google.com/docs/auth/admin/manage-cookies)를 받아 `__session` 쿠키로 줍니다. 14일 동안 씁니다.
3. 요청마다 쿠키의 서명을 확인하고 DB에서 회원을 찾습니다. 탈퇴했거나 `users.status`가 `suspended`이면 남은 쿠키도 바로 쓸 수 없습니다.

서버는 세션을 저장하지 않습니다. 그래서 로그아웃은 그 기기의 쿠키만 지우고, 빠져나간 쿠키 하나만 골라 막을 수는 없습니다.

가입하지 못한 사람(나이, 동의, 없는 계정 등)의 번호는 Firebase에서도 바로 지웁니다. 문자 인증만 마치고 창을 닫은 사람의 번호는 Firebase에 남으며, 이것을 치우는 작업은 아직 없습니다.

문자 인증은 지금 그 번호를 쓰는 사람인지만 확인합니다. 해지된 번호를 새로 받은 사람이 로그인하면 이전 주인의 계정으로 들어갑니다.

## 이용 제한

운영자 화면은 아직 없어서 DB에서 직접 합니다. 이미 가입한 사람은 두 가지를 함께 합니다.

```sql
UPDATE users SET status = 'suspended' WHERE id = '…';
INSERT INTO banned_identities (phone_hmac, reason)
SELECT phone_hmac, '사유' FROM users WHERE id = '…';
```

## 테스트

```sh
go test ./server/... ./cmd/api
TEST_DATABASE_URL=postgres:///postgres go test ./server/app
npx firebase-tools emulators:exec --only auth --project demo-fair-match "go test ./server/phoneauth"
```

`TEST_DATABASE_URL`에는 데이터베이스를 만들 수 있는 계정을 넣습니다. 테스트마다 새 데이터베이스를 만들고 끝나면 지웁니다. DB나 [Firebase 에뮬레이터](https://firebase.google.com/docs/emulator-suite)가 없으면 해당 테스트는 건너뜁니다.

에뮬레이터는 토큰의 서명을 확인하지 않습니다. 그래서 Cloud Run에서 `FIREBASE_AUTH_EMULATOR_HOST`가 있으면 서버가 뜨지 않습니다.
