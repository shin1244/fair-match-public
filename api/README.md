# Fair Match API

[OpenAPI 3.1 명세](openapi.yaml)에는 웹 데모에 쓰이는 49개 작업의 요청과 응답이 정의돼 있습니다. 기본 경로는 `/api/v1`입니다. 공개판에는 [Go 서비스 인터페이스](../server/api/service.go), [자료형](../server/api/types.go), [모의 API](../web/src/mocks/handlers.ts)가 포함됩니다. 실제 사용자 인증이나 회원 정보를 저장하는 서버는 제공하지 않습니다.

| 화면 | 주요 작업 |
| --- | --- |
| 가입·로그인 | `POST /auth/signup`, `POST /auth/login` |
| 내 프로필 | `GET /me/profile`, `PUT /me/profile` |
| 후보 목록 | `GET /seasons/{season_id}/candidates` |
| 비공개 순위와 사진 고르기 | `PUT /seasons/{season_id}/ranking` |
| 발표 | `GET /seasons/{season_id}/match` |
| 수락·거절 | `POST /matches/{match_id}/response` |
| 피드백 설문 | `GET /seasons/{season_id}/feedback`, `PUT /seasons/{season_id}/feedback` |
| 가장 많이 고른 내 사진 | `GET /seasons/{season_id}/photo-result` |

후보 목록에는 본인이 입력한 키와 체형이 들어갑니다. 연락처는 공개 조건이 충족된 뒤에만 매칭 상대에게 제공하는 설계입니다. 모의 응답은 실제 접근 권한을 검증하지 않습니다.

## 가입과 로그인

문자 코드를 보내고 확인하는 일은 웹앱과 Firebase가 합니다. 웹앱은 확인을 마친 ID 토큰을 API로 보내고, API는 토큰의 서명과 번호를 검증한 뒤 `__session` 쿠키를 줍니다. [Firebase Hosting이 백엔드에 넘기는 쿠키가 `__session`뿐](https://firebase.google.com/docs/hosting/manage-cache#using_cookies)이라 이 이름을 씁니다.

- 가입할 때 생년월일, 성별, 필수 동의(참가 규칙, 개인정보, 만 19세 이상)를 함께 받습니다. 시즌 1은 20대와 30대만 모집해서, 만 20~39세가 아니면 가입할 수 없습니다. 생년월일은 나이를 계산하는 데만 쓰고 출생 연도만 저장합니다. 계산 규칙은 [signup.go](../server/rules/signup.go)에 있습니다.
- 생년월일과 성별은 본인이 적은 값입니다. 휴대폰 인증으로는 확인할 수 없습니다.
- 알림 메일은 본인 주소인지 확인하지 않습니다. 메일 도메인은 같은 회사 사람을 후보에서 뺄 때만 씁니다.

공개판에는 토큰을 검증하고 회원을 저장하는 서버가 없습니다. 운영 서버를 만들 때는 [Firebase Admin SDK의 세션 쿠키](https://firebase.google.com/docs/auth/admin/manage-cookies)를 참고하세요.

## 명세를 바꿀 때

저장소 루트에서 Go 인터페이스와 오류 코드를 검사하고, 웹 타입을 재생성한 뒤 모의 응답을 확인합니다.

```sh
go test ./server/api ./server/apierr
cd web
npm ci
npm run gen:api
npm test
npm run build
```

[Go 계약 테스트](../server/api/contract_test.go)는 작업과 구조체가 명세에 맞는지 검사합니다. [웹 계약 테스트](../web/src/mocks/contract.test.ts)는 모의 서버의 응답 본문과 HTTP 상태 코드를 검사합니다.

## 모집 전 API 실행

저장소 루트에서 `go run ./cmd/api` 또는 [Docker 실행 명령](../README.md#모집-전-api--docker)을 사용하세요.
서버는 모든 인터페이스에서 `PORT` 환경 변수로 지정한 포트를 열며 기본값은 8080입니다.

| GET 경로 | HTTP 상태 | 의미 |
| --- | --- | --- |
| `/healthz` | 200 | 서버가 요청을 받을 수 있습니다. |
| `/api/v1/seasons/current` | 404 · `not_found` | 아직 열린 시즌이 없습니다. |
| `/api/v1/me` | 401 · `unauthenticated` | 로그인한 사용자가 없습니다. |

두 API는 항상 위와 같은 JSON을 반환합니다. 회원가입, 세션 검증, 시즌 생성, 데이터 저장은 구현하지 않았습니다.
웹앱에서 이 두 응답을 받으면 진행 중인 시즌이 없다는 안내가 나옵니다.

### Cloud Run과 Firebase Hosting

1. Cloud Run의 저장소 연결에서 브랜치 `^main$`, Dockerfile 경로 `/Dockerfile`, 컨테이너 포트 `8080`을 지정합니다. 이미지를 빌드할 때 `cmd/api` 테스트가 실행됩니다. 저장소 전체 검사는 별도로 `go test ./...`를 실행하세요.
2. Cloud Run에서 IAM 인증을 요구하면 호출 권한이 있는 계정으로 먼저 `/healthz`를 확인합니다. Firebase Hosting의 일반 웹 요청은 이 인증을 통과할 수 없습니다.
3. 공개 호출을 허용할 준비가 되면 아래 예시처럼 Firebase Hosting의 `rewrites` 배열에서 API 규칙을 기존 웹앱 규칙 앞에 넣고 Hosting을 다시 배포합니다. 서비스 이름과 리전은 실제 Cloud Run 값에 맞추세요. Cloud Run 배포만으로 기존 Hosting 설정은 바뀌지 않습니다.

```json
[
  { "source": "/api/**", "run": { "serviceId": "fair-match-api", "region": "asia-northeast1" } },
  { "source": "**", "destination": "/index.html" }
]
```

회원 기능을 열기 전에는 API에서 요청별 사용자 인증과 권한 검사를 구현해야 합니다.
