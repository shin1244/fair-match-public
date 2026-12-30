<p align="center">
  <img src="docs/images/fair-match.svg" width="100%" alt="Fair Match · 한 시즌, 한 사람.">
</p>

<p align="center">
  <strong>서로의 선택으로 한 쌍을 찾는 비영리 시즌제 소개팅 프로젝트</strong>
</p>
<p align="center">
  <a href="matchcore/README.md">매칭 알고리즘</a> &nbsp;·&nbsp;
  <a href="docs/research.md">참고 논문과 실험</a> &nbsp;·&nbsp;
  <a href="web/README.md">웹 데모</a> &nbsp;·&nbsp;
  <a href="api/README.md">API 명세</a> &nbsp;·&nbsp;
  <a href="LICENSE">GNU AGPLv3</a>
</p>

한 시즌에 최대 **7명**의 프로필을 봅니다. 내가 본 후보도 내 프로필을 봅니다.
만나고 싶은 사람만 골라 순위를 매기면, 서로를 선택한 사람들 사이에서 한 사람과 연결될 수 있습니다.

<p align="center">
  <img src="docs/images/candidates.png" width="31%" alt="예시 후보 7명의 프로필 카드">
  <img src="docs/images/ranking.png" width="31%" alt="만나고 싶은 후보 세 명에게 순위를 매긴 화면">
  <img src="docs/images/match.png" width="31%" alt="매칭 결과와 수락 여부를 선택하는 화면">
</p>

<p align="center"><sub>후보 둘러보기 &nbsp; → &nbsp; 비공개 순위 제출 &nbsp; → &nbsp; 매칭 결과 확인</sub></p>

## 한 시즌이 진행되는 방식

1. **후보를 배정합니다.** 서로의 나이대, 필수 조건과 제외 목록을 확인합니다. 키와 체형은 첫 카드에 표시합니다. 두 항목은 계산에 쓰지 않습니다.
2. **만나고 싶은 사람을 고릅니다.** 관심은 한 명에게 보낼 수 있고, 순위는 원하는 만큼만 채웁니다. 순위에 넣을 때 그 사람의 가장 괜찮은 사진도 한 장 고릅니다. 상대에게 내 순위표는 보이지 않습니다.
3. **서로의 순위를 함께 봅니다.** 양쪽 모두 순위에 넣은 쌍만 매칭합니다. 서로를 더 선호하는 두 사람이 각자 다른 짝과 남지 않도록 조합을 고릅니다.
4. **연락처를 엽니다.** 두 사람이 수락하면 연락처가 바로 열립니다. 앱 내 채팅은 없습니다. 서로 사전에 지목해 매칭이 확정된 쌍은 발표 때 바로 열립니다.
5. **내 사진 결과를 봅니다.** 매칭이 모두 끝나면 나를 순위에 넣은 사람들이 가장 많이 고른 내 사진을 알려 줍니다. 누가, 몇 명이 골랐는지는 알리지 않습니다.

### 둘 다 같은 사람을 1순위로 골랐다면?

[네 사람이 참여하는 예제](matchcore/example_test.go)에서 민수와 준호는 모두 지은을 먼저 골랐습니다.

| 참가자 | 1순위 | 2순위 |
| :--- | :--- | :--- |
| 민수 | 지은 | 하나 |
| 준호 | 지은 | 하나 |
| 지은 | 준호 | 민수 |
| 하나 | 민수 | — |

준호와 지은은 서로 1순위입니다. 두 사람이 짝이 되고, 민수와 하나도 서로를 선택했으므로 연결됩니다. 민수는 지은을 더 선호하지만 지은은 이미 자신이 가장 원하는 상대와 짝이 됐습니다.

이처럼 **현재 결과보다 서로를 더 원하는 쌍이 없는 상태**를 안정 매칭이라고 합니다. 안정적인 조합이 여러 개라면 각자 짝이 된 상대에게 매긴 순위를 더해 합이 가장 작은 조합을 고릅니다. 이 기준은 제출된 순위에만 적용됩니다. 실제 호감이나 만남의 성공을 예측하지 않습니다.

## 직접 실행하기

웹 데모와 Go 매칭 코어를 각각 실행할 수 있습니다. 둘 다 실제 회원 계정이나 운영 DB가 필요 없습니다.

```sh
git clone https://github.com/shin1244/fair-match-public.git
cd fair-match-public
```

### 웹 데모 · Node.js 24.15 이상 권장

```sh
cd web
npm ci
npm run dev
```

[후보 목록](http://localhost:5173/candidates?scenario=browsing) · [순위 정하기](http://localhost:5173/ranking?scenario=ranking) · [발표 화면](http://localhost:5173/match?scenario=respond) · [전체 화면 모음](http://localhost:5173/dev)

각 링크는 해당 단계의 예시 데이터로 시작합니다. 데모에서 입력한 내용은 브라우저에 남을 수 있으니 가상 정보만 사용하세요. 웹 데모의 발표 화면은 미리 준비한 시나리오입니다. 실제 매칭 계산은 아래 Go 명령으로 검증할 수 있습니다.

### 매칭 코어 · Go 1.26 이상

저장소 루트에서 실행합니다.

```sh
go test ./matchcore -run ExampleStableMatch -v
go test ./...
go run ./cmd/simulate -seed 2026 -runs 1
```

마지막 명령은 동일한 가상 참가자에게 후보 상한을 6명, 7명, 8명, 10명으로 바꿔 적용합니다. 예를 들어 참가자 500명과 시드 2026에서는 각각 219쌍, 226쌍, 226쌍, 232쌍이 나옵니다. [실험 조건과 한계](matchcore/README.md#후보-수-실험)도 함께 확인하세요.

### API 서버 · Docker

저장소 루트에서 [Dockerfile](Dockerfile)로 API 서버를 실행합니다.

```sh
docker build -t fair-match-api .
docker run --rm -p 127.0.0.1:8080:8080 fair-match-api
```

[상태 확인](http://127.0.0.1:8080/healthz)에서 `{"status":"ok"}`가 반환됩니다. DB를 연결하지 않으면 진행 중인 시즌과 로그인한 사용자가 없는 상태만 제공합니다. [API 응답과 Cloud Run 연결 방법](api/README.md#모집-전-api-실행), [가입·로그인을 켜는 설정](server/README.md#설정)을 참고하세요.

## 코드 둘러보기

| 경로 | 살펴볼 내용 |
| --- | --- |
| [matchcore](matchcore/) | 대칭 후보 배정, 안정 매칭, 동점 처리, 전수 조사 테스트 |
| [cmd/simulate](cmd/simulate/) | 가상 시즌 생성과 후보 수 비교 |
| [server/rules](server/rules/) | 사전 지목, 순위 검증, 매칭과 재매칭 규칙 |
| [server](server/README.md) | 가입·로그인 API, Firebase 휴대폰 인증, 설정 방법 |
| [web](web/) | React와 TypeScript로 만든 모바일 화면, 모의 API |
| [api](api/) | OpenAPI 3.1 명세와 Go·웹의 응답 형식 검사 |
| [db](db/) | PostgreSQL 스키마, 개인정보를 다루는 방식, 제약 테스트 |

매칭 알고리즘, 웹 데모와 함께 시즌 1 서버의 코드를 공개합니다. 서버는 [가입·로그인](server/README.md)까지 있습니다. 실제 회원 데이터와 비밀 키는 포함하지 않습니다. 이슈나 기여 코드에는 실제 사진, 연락처, 순위표, 인증 정보가 들어가지 않도록 해주세요.

## 라이선스

Copyright (c) 2026 shin1244. [GNU AGPLv3](LICENSE) (`AGPL-3.0-only`)를 따릅니다.
수정한 버전을 네트워크로 서비스할 때는 이용자가 그 버전에 대응하는 전체 소스를 무료로 받을 수 있도록 안내해야 합니다. [소스 링크 설정](web/README.md#소스-코드-제공)과 [이전 버전의 저작권 고지](NOTICE)를 참고하세요.
