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
| [순위 제출](http://localhost:5173/ranking?scenario=ranking) | 카드 선택, 사진 고르기와 순위 정하기 |
| [결과 발표](http://localhost:5173/match?scenario=respond) | 수락과 거절 |
| [상호 수락](http://localhost:5173/match?scenario=connected) | 연락처와 첫 대화 주제 |
| [사전 지목](http://localhost:5173/match?scenario=mutual) | 서로 지목해 발표와 함께 연락처가 열리는 경우 |
| [내 사진 결과](http://localhost:5173/photo-result?scenario=photos) | 매칭이 모두 끝난 뒤, 가장 많이 고른 내 사진 |
| [시즌 설문](http://localhost:5173/match/feedback?scenario=photos) | 짝을 찾지 못한 사람이 답하는 설문. [연락처가 열린 사람의 설문](http://localhost:5173/match/feedback?scenario=connected)은 문항이 더 많습니다 |
| [화면 모음](http://localhost:5173/dev) | 화면별 예시와 다른 시나리오 |

시나리오 링크를 열면 예시 상태로 다시 시작합니다. 데모에서는 문자를 보내지 않습니다. 어느 번호를 적어도 코드 `123456`이 맞고, 가입한 사람으로 로그인할 때의 번호는 `010-0000-0000`입니다.

입력한 값은 브라우저의 로컬 저장소에 남을 수 있습니다. 실제 사진, 인증 정보, 연락처는 입력하지 마세요. 저장한 데모 정보를 지우려면 해당 사이트의 브라우저 데이터를 삭제하세요.

## 테스트와 빌드

`web/`에서 실행합니다.

```sh
npm test
npm run build
```

`npm run build`는 타입 검사 후 정적 파일을 만듭니다. 개발용 모의 API와 화면 모음은 빌드에서 빠지므로 완성된 화면 흐름은 개발 서버에서 체험하세요. 배포용 빌드는 [API 명세](../api/README.md)를 구현한 서버가 필요합니다.

## 연구 TIP

화면 아래에 빈 자리가 남으면 [논문 목록](../docs/research.md)에서 고른 연구 한 가지를 짧게 보여 줍니다. 내용은 [tips.json](src/content/tips.json) 한 파일에 있고, [TIP 모음](http://localhost:5173/dev/tips)에서 한꺼번에 볼 수 있습니다.

| 칸 | 넣을 값 |
| --- | --- |
| `text` | 75자까지. 논문에서 확인한 것만 적습니다 |
| `source` | 화면에 보일 이름과 주소. `url`과 `checked`는 논문 목록의 주소, 확인 수준과 같아야 합니다. 미확인 논문은 넣지 않습니다 |
| `places` | 보여 줄 자리. 이름은 [tips.ts](src/logic/tips.ts)의 `TIP_PLACES`에 있습니다. 한 자리에 여러 개를 넣으면 날마다 하나씩 바뀝니다 |

설문이나 후보, 순위, 수락 화면에는 TIP을 넣지 않습니다. 사람을 고르는 행동에 대한 연구는 매칭이 모두 끝난 뒤의 자리인 `after`에만 넣습니다. 참가자의 선택과 시즌 연구 결과에 영향을 줄 수 있기 때문입니다.

## 휴대폰 인증

가입과 로그인은 Firebase Authentication의 휴대폰 인증을 씁니다. Firebase를 부르는 코드는 [phoneAuth.ts](src/app/phoneAuth.ts) 한 파일에 있고, 화면은 확인을 마친 ID 토큰만 [API](../api/README.md#가입과-로그인)로 보냅니다.

배포한 웹앱은 Firebase 설정값을 Firebase Hosting의 [예약된 주소](https://firebase.google.com/docs/hosting/reserved-urls) `/__/firebase/init.json`에서 읽습니다. 그래서 빌드할 때 넣을 환경 변수가 없습니다. 다른 곳에 배포한다면 `loadConfig`를 바꿔야 합니다. 문자를 보내려면 콘솔에서 다음을 설정하세요.

1. 프로젝트를 Blaze 요금제로 바꿉니다. 문자는 [보낸 건수대로 과금](https://cloud.google.com/identity-platform/pricing)되므로 예산 알림도 함께 만드세요.
2. Authentication의 로그인 방법에서 전화를 켭니다.
3. SMS 지역 정책에서 한국만 허용합니다. [새 프로젝트는 어느 지역도 허용하지 않은 상태](https://firebase.google.com/docs/auth/web/phone-auth)로 시작합니다.
4. 승인된 도메인에 배포 주소가 있는지 확인합니다. `localhost`에서는 휴대폰 인증을 쓸 수 없습니다.

휴대폰 인증은 그 번호를 가진 사람인지만 확인합니다. 생년월일과 성별은 본인이 적은 값이고, 확인된 값이 아닙니다.

Firebase는 [통신사를 옮긴 번호로는 문자가 가지 않는다](https://firebase.google.com/docs/auth/faq-and-troubleshooting)고 안내합니다. 한국 번호에서도 그런지는 확인하지 못했습니다. 모집 전에 번호이동한 휴대폰과 알뜰폰으로 실제 문자를 받아 보세요.

## 소스 코드 제공

시작 화면과 내 정보의 **소스 코드** 링크는 [공개 저장소](https://github.com/shin1244/fair-match-public)를 엽니다. 내 정보에서는 [라이선스](../LICENSE)와 [저작권 고지](../NOTICE)도 내려받을 수 있습니다.

수정한 버전을 서비스한다면 `VITE_SOURCE_URL`에 실제 운영 버전의 전체 소스를 무료로 받을 수 있는 URL을 지정한 뒤 빌드하세요. 빌드 및 설치에 필요한 스크립트도 제공하고, 로그인하지 않은 브라우저에서 접근할 수 있는지 확인하세요. 빌드에 포함되는 공개 URL에 토큰이나 개인 정보를 넣지 마세요.
