# Fair Match API

[OpenAPI 3.1 명세](openapi.yaml)에는 웹 데모에 쓰이는 55개 작업의 요청과 응답이 정의돼 있습니다. 기본 경로는 `/api/v1`입니다. 공개판에는 [Go 서비스 인터페이스](../server/api/service.go), [자료형](../server/api/types.go), [모의 API](../web/src/mocks/handlers.ts)가 포함됩니다. 실제 사용자 인증이나 회원 정보를 저장하는 서버는 제공하지 않습니다.

| 화면 | 주요 작업 |
| --- | --- |
| 내 프로필 | `GET /me/profile`, `PUT /me/profile` |
| 후보 목록 | `GET /seasons/{season_id}/candidates` |
| 비공개 순위 | `PUT /seasons/{season_id}/ranking` |
| 발표 | `GET /seasons/{season_id}/match` |
| 수락·거절 | `POST /matches/{match_id}/response` |

후보 목록에는 본인이 입력한 키와 체형이 들어갑니다. 연락처는 공개 조건이 충족된 뒤에만 매칭 상대에게 제공하는 설계입니다. 모의 응답은 실제 접근 권한을 검증하지 않습니다.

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
