# 모바일 웹 데모

React와 TypeScript로 만든 시즌제 소개팅 화면입니다. 개발 모드에서는 [Mock Service Worker](src/mocks/handlers.ts)가 브라우저 안에서 API 요청에 응답합니다. 매칭 결과는 [시나리오별 예시](src/mocks/scenarios.ts)로 제공하며 Go 매칭 코어는 [별도로 실행](../matchcore/README.md)할 수 있습니다.

## 실행

Node.js 24.15 이상인 24.x 버전을 권장합니다. 저장소 루트에서 다음 명령을 실행하세요.

```sh
cd web
npm ci
npm run dev
```

기본 주소는 [localhost:5173](http://localhost:5173)입니다. 다른 포트가 표시되면 터미널에 나온 주소를 사용하세요.

| 주소 | 확인할 수 있는 내용 |
| --- | --- |
| [시작](http://localhost:5173/?scenario=visitor) | 가입 전 첫 화면과 참가 신청 |
| [후보 목록](http://localhost:5173/candidates?scenario=browsing) | 후보 카드, 프로필과 관심 보내기 |
| [순위 제출](http://localhost:5173/ranking?scenario=ranking) | 카드 선택과 순위 정하기 |
| [결과 발표](http://localhost:5173/match?scenario=respond) | 수락과 거절 |
| [상호 수락](http://localhost:5173/match?scenario=connected) | 연락처와 첫 대화 주제 |
| [사전 지목](http://localhost:5173/match?scenario=mutual) | 서로 지목해 발표와 함께 연락처가 열리는 경우 |
| [화면 모음](http://localhost:5173/dev) | 화면별 예시와 다른 시나리오 |

시나리오 링크를 열면 예시 상태로 다시 시작합니다. 모의 메일 인증에는 `doyun@example.com`과 코드 `123456`을 사용할 수 있습니다. 실제 메일은 발송하지 않습니다.

입력한 값은 브라우저의 로컬 저장소에 남을 수 있습니다. 실제 사진, 인증 정보, 연락처는 입력하지 마세요. 저장한 데모 정보를 지우려면 해당 사이트의 브라우저 데이터를 삭제하세요.

## 테스트와 빌드

`web/`에서 실행합니다.

```sh
npm test
npm run build
```

`npm run build`는 타입 검사 후 정적 파일을 만듭니다. 개발용 모의 API와 화면 모음은 빌드에서 빠지므로 완성된 화면 흐름은 개발 서버에서 체험하세요. 배포용 빌드는 [API 명세](../api/README.md)를 구현한 서버가 필요합니다.

## 소스 코드 제공

시작 화면과 내 정보의 **소스 코드** 링크는 [공개 저장소](https://github.com/shin1244/fair-match-public)를 엽니다. 내 정보에서는 [라이선스](../LICENSE)와 [저작권 고지](../NOTICE)도 내려받을 수 있습니다.

수정한 버전을 서비스한다면 `VITE_SOURCE_URL`에 실제 운영 버전의 전체 소스를 무료로 받을 수 있는 URL을 지정한 뒤 빌드하세요. 빌드 및 설치에 필요한 스크립트도 제공하고, 로그인하지 않은 브라우저에서 접근할 수 있는지 확인하세요. 빌드에 포함되는 공개 URL에 토큰이나 개인 정보를 넣지 마세요.
