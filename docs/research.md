# 참고 논문과 실험

설계에 참고한 논문과, 직접 돌려 봤거나 앞으로 확인할 실험의 목록입니다. 지금 설계와 코드에 쓰인 것만 적었습니다.

## 논문

확인 수준은 이렇게 나눕니다.

- **원문**: 논문 본문이나 저자 원고를 읽었습니다. 일부만 읽었으면 범위를 적었습니다.
- **원문 일부**: 본문에서 여기 적은 내용이 나오는 부분만 확인했습니다.
- **초록**: 초록만 읽었습니다.
- **미확인**: 다른 글에 인용된 내용만 봤습니다. 근거로 쓰지 않고 테스트로 따로 확인합니다.

### 매칭 규칙

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [Gale & Shapley (1962)](https://www.math.utoronto.ca/mccann/assignments/477/GaleShapley62.pdf), College Admissions and the Stability of Marriage | 원문 | 안정 매칭은 항상 있습니다. 지연 수락 절차의 결과는 제안하는 쪽에 가장 좋습니다. |
| [Roth (1982)](https://stanford.edu/%7Ealroth/papers/1982_MOR_EconomicsOfMatching.pdf), The Economics of Matching: Stability and Incentives | 원문 | 모든 사람에게 솔직한 순위가 최선인 안정 매칭 규칙은 없습니다. 이 프로젝트가 쓰는 평등 안정 매칭도 마찬가지입니다. |
| [McVitie & Wilson (1970)](https://doi.org/10.1007/BF01934199), Stable Marriage Assignment for Unequal Sets | 초록 | 한 안정 매칭에서 짝이 없는 사람은 다른 안정 매칭에서도 짝이 없습니다. |
| [Irving, Leather & Gusfield (1987)](https://doi.org/10.1145/28869.28871), An Efficient Algorithm for the "Optimal" Stable Marriage | 초록 | 순위 합이 가장 좋은 안정 매칭을 다항 시간에 찾을 수 있습니다. |
| [Cooper & Manlove (2019)](https://arxiv.org/abs/1905.06626), Two-Sided Profile-Based Optimality in the Stable Marriage Problem | 원문 2.3절 | 안정 매칭 사이를 오가는 '회전'의 선행 관계입니다. [평등 안정 매칭 구현](../matchcore/egalitarian.go)에 씁니다. |
| [Kato (1993)](https://doi.org/10.1007/BF03167200), Complexity of the Sex-Equal Stable Marriage Problem | 초록 | 남녀 순위 합의 차이가 가장 작은 안정 매칭을 찾는 문제는 NP-hard입니다. 그래서 차이가 아니라 합을 줄입니다. |
| [Haeringer & Klijn (2009)](https://econpapers.repec.org/RePEc:eee:jetheo:v:144:y:2009:i:5:p:1921-1947), Constrained School Choice | 초록 | 정해진 수까지만 지망을 적을 수 있는 학교 배정을 다룹니다. 여기서는 순위 칸을 줄이지 않고 후보 7명 모두에게 순위를 줄 수 있게 했습니다. |
| [Gale & Sotomayor (1985)](https://doi.org/10.1016/0166-218X(85)90074-5), Some Remarks on the Stable Matching Problem | 미확인 | 순위에서 상대를 뺄 수 있을 때도 짝이 없는 사람이 같다는 성질의 출처로 알려져 있습니다. 아래 전수 조사로 직접 확인했습니다. |
| Gusfield & Irving (1989), The Stable Marriage Problem: Structure and Algorithms | 미확인 | Cooper & Manlove가 회전 이론의 출처로 드는 책입니다. |

### 후보, 성비, 관심 표시

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [Pronk & Denissen (2020)](https://doi.org/10.1177/1948550619866189), A Rejection Mind-Set: Choice Overload in Online Dating | 원문 일부 | 후보를 계속 볼수록 수락할 확률이 처음보다 평균 27% 낮아졌습니다. 스와이프 대신 후보를 최대 7명만 보여 줍니다. 7명이라는 수의 근거는 아닙니다. |
| [Ashlagi, Kanoria & Leshno (2017)](https://doi.org/10.1086/689869), Unbalanced Random Matching Markets: The Stark Effect of Competition | 초록 | 한쪽이 조금만 많아도 많은 쪽이 크게 불리해집니다. 그래서 성비를 맞춥니다. 무작위 선호를 가정한 결과입니다. |
| [Lee & Niederle (2015)](https://doi.org/10.1007/s10683-014-9425-9), Propose with a Rose? Signaling in Internet Dating Markets | 원문 | 한국 온라인 데이팅 현장 실험에서 수가 제한된 '장미'를 붙인 신청의 수락률이 3.3%p(약 20%) 높았습니다. 신청을 수락하는 구조라 순위를 매기는 이 서비스와는 다릅니다. |
| [Coles, Kushnir & Niederle (2013)](https://doi.org/10.1257/mic.5.2.99), Preference Signaling in Matching Markets | 초록 | 관심을 한 곳에만 표시하게 하면 매칭 수가 늘어납니다. |
| [Eastwick, Finkel, Mochon & Ariely (2007)](https://doi.org/10.1111/j.1467-9280.2007.01897.x), Selective Versus Unselective Romantic Desire | 원문 | 한 사람에게만 보인 호감은 돌아오는 편이고, 두루 보인 호감은 덜 돌아왔습니다. |
| [Sönmez & Ünver (2010)](https://econpapers.repec.org/RePEc:ier:iecrev:v:51:y:2010:i:1:p:99-123), Course Bidding at Business Schools | 초록 | 입찰 하나가 선호 표현과 우선권을 함께 맡으면 실제 선호가 왜곡될 수 있습니다. 그래서 포인트 입찰 대신 순위를 받습니다. |

### 사진

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [White, Sutherland & Burton (2017)](https://doi.org/10.1186/s41235-017-0058-3), Choosing Face: The Curse of Self in Profile Image Selection | 원문 일부 | 학생 102명의 사진 가운데 모르는 사람이 고른 사진이 본인이 고른 사진보다 신뢰와 유능함에서 좋은 인상을 줬습니다. 매력은 뚜렷한 차이가 없었습니다. 순위에 넣은 사람들이 가장 많이 고른 사진을 본인에게 알려 줍니다. 이 연구에서는 같은 성별의 모르는 사람이 골랐고, 실제 만남이나 매칭은 보지 않았습니다. |

### 만나기 전의 연락

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [Ramirez 외 (2015)](https://doi.org/10.1111/jcc4.12101), When Online Dating Partners Meet Offline | 원문 일부 | 최근 3개월 안에 데이팅 사이트의 상대를 직접 만난 433명에게 그 만남을 물었습니다. 만나기 전 온라인으로 연락한 기간이 길어지면 첫 만남의 평가가 처음에는 좋아지다가 나빠졌습니다. 저자들은 그래프를 보고 꺾이는 때를 17~23일쯤으로 어림했습니다. 그래서 연락처를 연 화면에서 2주 안에 만날 날을 잡아 보라고 권합니다. 기억에 기댄 한 시점의 조사라 원인은 알 수 없습니다. |

### 스와이프와 까다로움

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [Bruch & Newman (2018)](https://doi.org/10.1126/sciadv.aap9815), Aspirational Pursuit of Mates in Online Dating Markets | 원문 일부 | 2014년 미국 네 도시의 이성애자 이용자는 남녀 모두 자신보다 평균 25% 더 인기 있는 상대에게 연락했습니다. 차이가 클수록 답장이 줄었습니다. |
| [Hitsch, Hortaçsu & Ariely (2010)](https://doi.org/10.1257/aer.100.1.130), Matching and Sorting in Online Dating | 초록 | 온라인 데이팅에서 실제로 맺어진 상대가 게일-섀플리 알고리즘으로 예측한 안정 매칭과 비슷했습니다. |
| [Thomas, Binder & Matthes (2022)](https://doi.org/10.1016/j.chb.2021.106977), The Agony of Partner Choice | 초록 | 프로필 91개를 본 집단은 11개를 본 집단보다 선택이 버겁다고 느끼고 혼자 남을까 봐 더 두려워했으며, 그 순간의 자존감이 낮았습니다. |
| [Tyson 외 (2016)](https://arxiv.org/abs/1607.01952), A First Look at User Activity on Tinder | 원문 일부 | 틴더에서 '좋아요'가 매칭으로 이어진 비율은 여성 프로필 10.5%, 남성 프로필 0.6%였습니다. 본 사람의 10% 이하에게만 '좋아요'를 누른다는 답은 여성 41명 중 59%, 남성 90명 중 9%였습니다. |
| [Strubel & Petrie (2017)](https://doi.org/10.1016/j.bodyim.2017.02.006), Love Me Tinder: Body Image and Psychosocial Functioning Among Men and Women | 초록 | 남성 틴더 이용자는 비이용자보다 자존감이 낮았습니다. 남성 이용자는 31명뿐이었습니다. |
| [Strübel & Petrie (2022)](https://digitalcommons.uri.edu/tmd_facpubs/76), Tinder Use, Gender, and the Psychosocial Functioning of Young Adults | 초록 | **반대 근거입니다.** 같은 저자들의 후속 연구에서 틴더 이용은 심리적 안녕과 관련이 없었습니다. |
| [Cela & Wood (2026)](https://doi.org/10.1038/s44271-026-00488-7), A Systematic Review and Meta-Analysis of the Mental Health Correlates of Swiping-Based Dating App Use | 원문 일부 | 연구 27건을 모으니 스와이프 앱 이용자가 강박적 사용 같은 행동 조절 문제를 더 보고했습니다(g=0.44, 연구 6건). 대부분 한 시점의 조사라 원인은 알 수 없습니다. |
| [Gelastopoulos (2026)](https://arxiv.org/abs/2606.31802), Feedback Dynamics in Matching Networks Drive Behavioral Differentiation Despite Overlapping Objectives | 원문 일부 | 원하는 만큼 맺어지지 않으면 덜 가리고 넘치면 더 가린다고 두면, 남녀 수가 같아도 한쪽만 아주 까다로워질 수 있습니다. 이론 모형이고 실제 자료로 검증되지 않았습니다. 동료 심사를 거쳤는지는 확인하지 못했습니다. |

### 설문

| 논문 | 확인 | 참고한 내용 |
| --- | --- | --- |
| [Joel, Eastwick & Finkel (2017)](https://doi.org/10.1177/0956797617714580), Is Romantic Desire Predictable? | 원문 | 100개가 넘는 설문 척도로도 특정한 두 사람 사이의 호감은 예측하지 못했습니다. 그래서 궁합 점수를 만들지 않습니다. |
| [Joel 외 (2020)](https://doi.org/10.1073/pnas.1917036117), Machine Learning Uncovers the Most Robust Self-Report Predictors of Relationship Quality | 초록 | 11,196쌍의 자료에서 개인의 특성과 상대의 응답은 관계의 질을 거의 더 설명하지 못했습니다. |
| [Dyrenforth 외 (2010)](https://doi.org/10.1037/a0020385), Predicting Relationship and Life Satisfaction From Personality | 초록 | 부부의 성격이 비슷한 정도는 관계 만족도의 0.5% 미만을 설명했습니다. 성격 문항을 넣지 않습니다. |
| [Luo & Klohnen (2005)](https://doi.org/10.1037/0022-3514.88.2.304), Assortative Mating and Marital Quality in Newlyweds | 초록 | **반대 근거입니다.** 신혼부부의 성격이 비슷할수록 결혼의 질이 높았습니다. |
| [Galesic & Bosnjak (2009)](https://doi.org/10.1093/poq/nfp031), Effects of Questionnaire Length on Participation | 초록 | 설문이 길다고 안내할수록 시작하고 끝내는 사람이 줄었습니다. 설문을 12문항 안팎으로 둡니다. 12라는 수의 근거는 아닙니다. |
| [Montoya, Horton & Kirchner (2008)](https://doi.org/10.1177/0265407508096700), Is Actual Similarity Necessary for Attraction? | 초록 | 비슷한 사람에게 끌리는 효과는 만나기 전과 만남 초반에 나타나고, 이미 사귀는 사이에서는 뚜렷하지 않았습니다. 공통점은 대화 거리로만 보여 줍니다. |

## 스와이프와 성비에 대한 가설

이 프로젝트를 만들면서 세운 가설 두 가지입니다. 가설 전체를 한 번에 검증한 연구는 찾지 못해서 부분마다 근거를 따로 적었습니다.

**가설 1. 스와이프는 안정 매칭에서 만날 상대보다 위를 계속 노리게 한다.**

| 부분 | 근거 | 내용 |
| --- | --- | --- |
| 자신보다 인기 있는 상대에게 시도한다 | 있음 | Bruch & Newman (2018). 메시지를 보내는 사이트의 자료라 스와이프 때문이라고 할 수는 없습니다. |
| 계속 넘기면 눈이 높아진다 | 일부 | Pronk & Denissen (2020)에서 볼수록 수락률이 떨어졌습니다. 저자들은 사진에 대한 만족과 잘될 거라는 기대가 함께 줄어든 결과로 설명합니다. |
| 안정 매칭에서 만날 상대보다 위를 노린다 | 못 찾음 | 직접 잰 연구를 찾지 못했습니다. Hitsch 외 (2010)에서는 실제로 맺어진 상대가 안정 매칭의 예측과 비슷했습니다. |
| 짧은 영상처럼 뇌를 자극한다 | 못 찾음 | 직접 잰 연구를 찾지 못했습니다. Cela & Wood (2026)는 앱의 보상 구조가 불규칙한 보상과 닮았다고 해석하지만 검증하지는 않았습니다. |

**가설 2. 성비가 기울면 여성은 더 까다로워지고 남성은 자존감이 낮아진다.**

| 부분 | 근거 | 내용 |
| --- | --- | --- |
| 여성이 더 까다롭게 고른다 | 있음 | Tyson 외 (2016). Pronk & Denissen (2020)의 세 연구에서도 남성이 여성보다 더 많이 수락했습니다. |
| 남성의 자존감이 낮아진다 | 엇갈림 | Strubel & Petrie의 2017년 연구에서는 낮았지만 2022년 연구에서는 심리적 안녕과 관련이 없었습니다. 자존감이 낮은 사람이 앱을 더 쓰는 것일 수도 있습니다. |
| 성비가 원인이다 | 못 찾음 | 실제 자료로 확인한 연구를 찾지 못했습니다. Gelastopoulos (2026)의 모형에서는 남녀 수가 같아도 한쪽이 까다로워집니다. |

**설계와의 관계.** Gelastopoulos의 모형에서는 만나는 사람 수를 줄이면 까다로운 쪽이 덜 가리게 됩니다. 후보 수를 제한하는 이론적 근거로만 씁니다.

- 만나는 사람 수가 원하는 매칭 수와 비슷해질 만큼 줄어야 까다로움이 거의 사라집니다. 후보 7명이면 충분하다는 뜻은 아닙니다.
- 맺어진 사람이 바로 다시 상대를 찾는다고 가정합니다. 한 시즌에 한 번 맺는 이 서비스와 다릅니다.
- 성비를 맞추는 근거로는 쓰지 않습니다. 성비를 맞추는 이유는 한 사람이 한 명과만 맺어져서, 많은 쪽에서 남는 사람은 짝을 얻을 수 없기 때문입니다.

**시즌 1에서 볼 것.** 앞 순위에 둔 상대가 자신보다 높은 순위를 많이 받은 사람인지, 남녀가 각각 후보 몇 명에게 순위를 매기는지 봅니다. 스와이프를 쓰는 비교 집단이 없어서 스와이프의 효과는 알 수 없습니다.

## 실험

### 코드로 확인한 것

모두 가상 데이터로 했고, 저장소에서 다시 돌려 볼 수 있습니다.

**[후보 수 실험](../matchcore/README.md#후보-수-실험)**: 같은 가상 시즌에서 후보 상한만 6명, 7명, 8명, 10명으로 바꿔 비교합니다. 지금 쓰는 7명은 8명일 때보다 첫 매칭에서 짝이 생긴 사람의 비율이 500명 시즌에서 89.92%에서 88.88%로, 1,000명 시즌에서 89.52%에서 87.64%로 낮았습니다. 100명 시즌에서는 69.20%로 같았습니다. 한 사람이 볼 프로필이 8명이면 많다고 보고 7명으로 정했고(2026-12-30), 7이라는 수를 뒷받침하는 논문은 없습니다.

```sh
go run ./cmd/simulate -seed 2026 -runs 5
```

**매칭 규칙의 성질**: 작은 시장을 무작위로 만들고, 가능한 경우를 모두 나열해 정의와 비교합니다. 만들어 본 시장에서 반례가 없었다는 뜻이며 증명은 아닙니다.

| 확인한 것 | 방법 | 테스트 |
| --- | --- | --- |
| 평등 안정 매칭의 순위 합이 안정 매칭 가운데 가장 작다 | 시장 400개 | [stable_test.go](../matchcore/stable_test.go) |
| 짝이 없는 사람은 어느 안정 매칭에서나 같다 | 시장 2,000개 | [stable_test.go](../matchcore/stable_test.go) |
| 한쪽에 가장 좋은 안정 매칭은 다른 쪽에 가장 나쁘다 | 시장 400개 | [fairness_test.go](../matchcore/fairness_test.go) |
| 제안 규칙에서 제안하는 쪽은 순위를 속여도 이득이 없다 | 시장 600개에서 가능한 거짓 순위를 모두 시도 | [fairness_test.go](../matchcore/fairness_test.go) |
| 제안받는 쪽과 평등 안정 매칭에서는 속여서 이득을 볼 수 있다 | 실제로 통하는 예 2개 | [fairness_test.go](../matchcore/fairness_test.go) |
| 안정 매칭은 짝의 수를 최대로 하지 않는다 | 2쌍이 가능하지만 1쌍만 맺는 예 | [fairness_test.go](../matchcore/fairness_test.go) |
| 서로 지목한 쌍을 먼저 확정해도 안정적이다 | 무작위 시즌 1,000개. 지목한 상대를 후보보다 더 원한다고 가정 | [fairness_test.go](../matchcore/fairness_test.go) |
| 재매칭은 남은 사람 사이에서만 안정적이다 | 깨지는 예 1개, 무작위 시장 300개 | [fairness_test.go](../matchcore/fairness_test.go) |
| 후보 배정의 부족분 제곱합이 가장 작다 | 무작위 입력 300개 | [candidates_test.go](../matchcore/candidates_test.go) |

```sh
go test ./matchcore -run 'Fairness|Theory|전수조사|목적함수' -v
```

### 시즌 1에서 확인할 가설

논문 근거가 없거나 다른 상황에서 나온 결과를 옮겨 온 장치입니다. 아직 결과가 없습니다.

| 가설로 둔 장치 | 볼 지표 |
| --- | --- |
| 후보를 최대 7명씩 서로 보이게 배정한다 | 순위 제출률, 매칭률 |
| 후보를 보여 주는 순서를 사람마다 무작위로 섞는다 | 표시 순서별 순위 분포 |
| 관심은 한 명에게만 보내고 메시지는 붙이지 않는다 | 보낸 비율, 한 사람에게 쏠린 정도, 관심이 오간 쌍의 수락률 |
| 관심은 마감 때 한꺼번에 공개하고 그다음 순위를 받는다 | 순위 제출률 |
| 관심을 받지 못한 사람에게는 따로 알리지 않는다 | 받은 관심 수에 따른 재참여 의향 |
| 설문은 12문항 안팎으로 하고 '꼭 맞아야 해요'를 켠 문항만 후보를 거른다 | 문항별 이탈률, 후보 7명을 채우지 못한 비율 |
| 연락처를 연 화면에서 2주 안에 만날 날을 잡아 보라고 권한다 | 만났다고 답한 비율 |
| 순위에 넣을 때 그 사람의 가장 괜찮은 사진을 한 장 고르고, 매칭이 모두 끝나면 가장 많이 고른 사진을 본인에게 알린다 | 한 사람이 순위에 넣은 사람 수, 순위 제출률, 사진 결과가 나온 사람의 비율 |
| 상대가 수락했는지는 결과가 정해질 때까지 알리지 않는다 | 응답까지 걸린 시간, 수락률 |

### 아직 하지 않은 시뮬레이션

지금 시뮬레이터는 각자의 선호를 독립적으로 뽑고 첫 매칭까지만 계산합니다. 다음은 아직 돌려 보지 않았습니다.

- 많은 사람이 같은 상대를 좋아할 때 매칭률과 제안하는 쪽의 이점이 어떻게 달라지는지
- 남녀 수가 다를 때 결과가 얼마나 기우는지
- 후보 수나 순위 칸을 줄이면 순위를 속여 얻는 이득이 커지는지
- 안정성을 포기하고 순위 합만 줄이면 서로를 더 원하는 쌍이 몇이나 남는지
- 거절과 재매칭까지 포함하면 최종 매칭률이 얼마인지
