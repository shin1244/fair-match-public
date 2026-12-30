// Package matchcore 는 시즌제 소개팅 매칭의 코어다.
//
// DB, 시계, 전역 난수를 쓰지 않는 순수 함수만 둔다. 같은 입력과 같은 시드를
// 넣으면 항상 같은 결과가 나오고, 입력 슬라이스의 나열 순서가 달라도 결과가
// 같아야 한다. 입력은 변경하지 않는다.
//
// # 한 시즌의 흐름
//
// 사람의 입력을 기다리는 지점이 두 번 있어서 코어는 세 구간으로 나뉜다.
//
//	[순위 제출 전]
//	1. CrushMarket   + StableMatch  상호 호감 쌍을 먼저 확정한다
//	2. EligiblePairs                남은 사람끼리 하드 조건을 통과한 쌍을 구한다
//	3. AssignCandidates             후보를 최대 7명씩 대칭으로 배정한다
//	   (참가자가 후보 프로필을 보고 순위를 낸다)
//	[순위 제출 후]
//	4. NewMarket     + StableMatch  제출된 순위를 검증하고 안정 매칭을 돌린다
//	   (양쪽이 48시간 안에 수락 또는 거절한다)
//	[응답 후]
//	5. RematchMarket + StableMatch  남은 사람끼리 다시 매칭한다
//
// 1, 4, 5단계는 모두 Market 을 만든 뒤 같은 StableMatch 를 부른다.
// 알고리즘은 StableMatch 와 AssignCandidates 두 곳에만 있다.
//
// # 근거와 확인 수준
//
// 원문을 읽은 것, 초록만 읽은 것, 읽지 못한 것을 구분한다.
//
//   - Gale & Shapley (1962), College Admissions and the Stability of Marriage,
//     American Mathematical Monthly 69(1): 9-15. [원문 확인]
//     안정 매칭은 항상 존재한다(Theorem 1). 지연 수락 절차의 결과는 제안하는
//     쪽에 최적이다. 남녀 수가 같다는 조건은 필수가 아니라고 적혀 있다.
//     stable_test.go 의 3x3 예제는 이 논문의 Example 1 이다.
//   - Roth (1982), The Economics of Matching: Stability and Incentives,
//     Mathematics of Operations Research 7(4): 617-628. [원문 확인]
//     모든 참가자에게 진실 보고가 우월전략인 안정 매칭 절차는 없다(Theorem 3).
//     한쪽에 최적인 안정 매칭을 내는 절차에서는 그쪽의 진실 보고가
//     우월전략이다(Theorem 5). 따라서 Egalitarian 은 누구에게도 조작 불가능성을
//     보장하지 않는다.
//   - McVitie & Wilson (1970), Stable marriage assignment for unequal sets,
//     BIT 10: 295-309. [초록 확인]
//     한 안정 매칭에서 짝이 없는 사람은 다른 모든 안정 매칭에서도 짝이 없다.
//     그래서 규칙(Rule)을 바꿔도 "누가 매칭되는가"는 같고 "누구와"만 달라진다.
//   - Irving, Leather & Gusfield (1987), An Efficient Algorithm for the
//     "Optimal" Stable Marriage, Journal of the ACM 34(3): 532-543. [초록 확인]
//     상대가 내 목록에서 차지한 순위로 만족도를 재고, 그 합이 가장 좋은 안정
//     매칭을 O(n^4)에 찾는다. 안정 매칭 전체의 구조를 이용한다고 적혀 있다.
//     구체적인 절차는 원문을 확인하지 못했다.
//   - Cooper & Manlove (2019), Two-sided profile-based optimality in the stable
//     marriage problem, arXiv:1905.06626. [2.3절 확인]
//     회전 사이의 선행 관계를 정하는 두 규칙과, 닫힌 회전 집합이 안정 매칭과
//     일대일로 대응한다는 정리를 여기서 확인했다. 이 논문이 출처로 드는
//     Gusfield & Irving (1989) 의 책은 확인하지 못했다. Egalitarian 구현이 이
//     규칙을 쓰며, internal_test.go 가 전수 조사로 대응 관계를 검사한다.
//   - 순위에서 뺀 상대(수용 불가)가 있을 때도 위 성질이 유지된다는 확장은
//     Gale & Sotomayor (1985), Roth (1984, 1986)로 알려져 있으나 [원문·초록
//     미확인, 위키백과 요약만 확인]. 대신 stable_test.go 가 작은 시장을 전수
//     조사해 이 성질을 직접 검사한다.
//
// # 논문 근거가 없는 설계 선택 (가설)
//
//   - 상호 호감 쌍을 먼저 확정하면 blocking pair 를 막는다는 주장은 "서로
//     호감을 적은 상대를 후보 7명 누구보다 선호한다"는 가정에서만 성립한다.
//   - 후보를 대칭으로, 같은 수로 배정하면 인기 쏠림이 줄어든다는 것.
//   - AssignCandidates 의 목적함수(제곱 부족분 합 최소).
//   - Egalitarian 에서 순위 합이 최소인 해 중 각 쌍의 큰 순위를 더한 값이
//     가장 작은 해를 고르는 것. 두 기준 모두 동률일 때 시드로 남은 선택을
//     정한다. 모든 최적해의 당첨 확률이 같지는 않다.
//   - 무응답자를 재매칭에서 빼는 것.
//
// # 재현성
//
// 난수는 이 패키지 안의 SplitMix64 생성기(rng.go)만 쓴다. 표준 라이브러리
// 난수는 Go 버전에 따라 수열이 달라질 수 있어서 쓰지 않는다. 시드는
// AssignCandidates 의 동률 처리와 Egalitarian 의 동률 처리 두 곳에만 쓰인다.
//
// # 알아 둘 한계
//
//   - 안정성은 서로 후보로 배정된 사람 사이에서만 성립한다. 서로 보지 못한
//     두 사람이 서로를 더 좋아했을 가능성은 검사할 수 없다.
//   - 재매칭 뒤의 전체 결과는 처음 낸 순위 기준으로 안정적이지 않을 수 있다.
//     이미 확정된 쌍은 건드리지 않기 때문이다.
package matchcore
