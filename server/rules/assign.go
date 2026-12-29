package rules

// ─── 3. 후보 배정(모집 마감 배치) ──────────────────────────────────────
// 쓰는 곳: 모집 마감 명령. DB 에서 참가 확정자를 모아 Entrant 로 넘기면
// BuildParticipants → CloseRecruit → DisplayOrders 순서로 부른다.

import (
	"fmt"
	"hash/fnv"
	"math/rand/v2"
	"slices"
	"strconv"

	"github.com/shin1244/fair-match-public/matchcore"
)

// 매칭 코어 Conditions 에서 나이와 지역이 쓰는 키. 설문 문항 키로는 쓸 수 없다
// (survey_questions CHECK 와 같음).
const (
	KeyBirthYear matchcore.QuestionID = "birth_year"
	KeyRegion    matchcore.QuestionID = "region"
)

// 나이대의 한쪽이 비었을 때 쓰는 끝값.
const (
	BirthYearFloor = 1900
	BirthYearCeil  = 2100
)

// ConditionAnswer 는 조건 문항 답 하나다(survey_answers 중 question_kind = 'condition').
type ConditionAnswer struct {
	Key    string
	Value  int
	Accept []int // 비었으면 '꼭 맞아야 해요'를 끈 것
}

// Entrant 는 모집 마감 때 참가 확정(ready)된 한 사람의 매칭 입력이다.
// 서비스가 DB 에서 모아 채운다. 전화번호·CI 는 HMAC 값 그대로 비교한다.
type Entrant struct {
	UserID    string
	Gender    Gender
	BirthYear int
	OrgID     int64 // 소속(회사·학교). 0 이면 없음(초대 경로)
	PhoneHMAC []byte
	CIHMAC    []byte
	InvitedBy string // 이 사람을 초대한 사람의 user id. 없으면 ""

	AgeMin, AgeMax *int // 원하는 상대 출생 연도(양 끝 포함). nil 은 그쪽 제한 없음
	RegionCode     string
	DistanceLevel  int      // 1~5
	Reach          []string // DistanceLevel 이 1~4 일 때 region_reach(RegionCode, DistanceLevel) 의 dest. 5 면 쓰지 않음
	ExcludeSameOrg bool

	Conditions     []ConditionAnswer
	ExcludedPhones [][]byte // exclusions.phone_hmac
	CrushPhones    [][]byte // crushes.phone_hmac, position 순
	BlockedCIs     [][]byte // 내가 차단한 사람(blocks.blocked_ci_hmac)
}

// BuildParticipants 는 Entrant 들을 매칭 코어 입력으로 바꾼다. 결과는 입력과 같은 순서다.
//
//   - ID = UserID, Gender: male → matchcore.Male, female → matchcore.Female
//   - Conditions["birth_year"] = {Value: BirthYear, Accept: 나이대}. AgeMin, AgeMax 가 모두 nil 이면
//     Accept 는 비우고, 하나라도 있으면 [{AgeMin 또는 1900, AgeMax 또는 2100}] 하나.
//   - Conditions["region"] = {Value: RegionCode 를 정수로, Accept: 거리}. DistanceLevel 이 5 면
//     Accept 를 비우고, 1~4 면 Reach 의 시군구마다 {code, code} 를 코드 오름차순, 중복 없이.
//   - Conditions[문항 key] = {Value, Accept 의 값마다 {v, v}} (조건 문항 답마다)
//   - Excluded(오름차순, 중복 없이, 자기 자신 빼고) =
//     ① ExcludedPhones 와 같은 PhoneHMAC 을 가진 참가자
//     ② ExcludeSameOrg 이고 OrgID 가 0 이 아니면 같은 OrgID 인 참가자
//     ③ InvitedBy 가 참가자면 그 사람
//     ④ BlockedCIs 와 같은 CIHMAC 을 가진 참가자
//     한쪽에만 넣어도 매칭 코어가 양쪽에 적용하므로 반대쪽에 따로 넣지 않는다.
//   - Crushes = CrushPhones 순서대로 같은 PhoneHMAC 을 가진 참가자. 참가하지 않은 번호,
//     자기 자신, 이미 넣은 사람은 건너뛴다.
//
// 오류(배치를 멈춰야 하는 데이터 문제):
// 비어 있거나 중복된 UserID, 중복 전화번호 또는 CI, 잘못된 성별, RegionCode 가 5자리 숫자가 아님,
// DistanceLevel 이 1~5 가 아님, DistanceLevel 1~4 인데 Reach 가 비었거나 5자리 숫자가 아닌 코드가 있음,
// 조건 문항 key 가 중복되거나 birth_year 나 region 임.
func BuildParticipants(es []Entrant) ([]matchcore.Participant, error) {
	ids := make(map[matchcore.ID]bool, len(es))
	phones := map[string]matchcore.ID{}
	cis := map[string]matchcore.ID{}
	orgs := map[int64][]matchcore.ID{}
	for _, e := range es {
		id := matchcore.ID(e.UserID)
		if id == "" {
			return nil, matchcore.ErrUnknownID
		}
		if ids[id] {
			return nil, matchcore.ErrDuplicateID
		}
		ids[id] = true
		// DB에서 고유한 식별값만 사용한다. 빈 식별값끼리 연결하지 않는다.
		if len(e.PhoneHMAC) > 0 {
			key := string(e.PhoneHMAC)
			if phones[key] != "" {
				return nil, fmt.Errorf("중복 전화번호")
			}
			phones[key] = id
		}
		if len(e.CIHMAC) > 0 {
			key := string(e.CIHMAC)
			if cis[key] != "" {
				return nil, fmt.Errorf("중복 본인 인증 정보")
			}
			cis[key] = id
		}
		if e.OrgID != 0 {
			orgs[e.OrgID] = append(orgs[e.OrgID], id)
		}
	}
	ps := make([]matchcore.Participant, len(es))
	for i, e := range es {
		p := &ps[i]
		p.ID = matchcore.ID(e.UserID)
		switch e.Gender {
		case Male:
			p.Gender = matchcore.Male
		case Female:
			p.Gender = matchcore.Female
		default:
			return nil, matchcore.ErrInvalidGender
		}
		conditions, err := conditionsFor(e)
		if err != nil {
			return nil, fmt.Errorf("참가자 %d행: %w", i+1, err)
		}
		p.Conditions = conditions
		if e.ExcludeSameOrg {
			p.Excluded = append(p.Excluded, orgs[e.OrgID]...)
		}
		if inviter := matchcore.ID(e.InvitedBy); ids[inviter] {
			p.Excluded = append(p.Excluded, inviter)
		}
		for _, key := range e.ExcludedPhones {
			if id := phones[string(key)]; id != "" {
				p.Excluded = append(p.Excluded, id)
			}
		}
		for _, key := range e.BlockedCIs {
			if id := cis[string(key)]; id != "" {
				p.Excluded = append(p.Excluded, id)
			}
		}
		p.Excluded = slices.DeleteFunc(p.Excluded, func(id matchcore.ID) bool { return id == p.ID })
		slices.Sort(p.Excluded)
		p.Excluded = slices.Compact(p.Excluded)
		for _, key := range e.CrushPhones {
			id := phones[string(key)]
			if id != "" && id != p.ID && !slices.Contains(p.Crushes, id) {
				p.Crushes = append(p.Crushes, id)
			}
		}
	}
	return ps, nil
}

func regionNumber(code string) (int, error) {
	n, err := strconv.ParseUint(code, 10, 32)
	if len(code) != 5 || err != nil {
		return 0, fmt.Errorf("잘못된 시군구 코드")
	}
	return int(n), nil
}

func conditionsFor(e Entrant) (map[matchcore.QuestionID]matchcore.Condition, error) {
	birth := matchcore.Condition{Value: e.BirthYear}
	if e.AgeMin != nil || e.AgeMax != nil {
		years := matchcore.Range{Min: BirthYearFloor, Max: BirthYearCeil}
		if e.AgeMin != nil {
			years.Min = *e.AgeMin
		}
		if e.AgeMax != nil {
			years.Max = *e.AgeMax
		}
		birth.Accept = []matchcore.Range{years}
	}
	code, err := regionNumber(e.RegionCode)
	if err != nil {
		return nil, err
	}
	region := matchcore.Condition{Value: code}
	if e.DistanceLevel < 1 || e.DistanceLevel > 5 {
		return nil, fmt.Errorf("잘못된 거리 단계")
	}
	if e.DistanceLevel != 5 {
		if len(e.Reach) == 0 {
			return nil, fmt.Errorf("허용 지역 누락")
		}
		reach := slices.Clone(e.Reach)
		slices.Sort(reach)
		for _, dest := range slices.Compact(reach) {
			v, err := regionNumber(dest)
			if err != nil {
				return nil, err
			}
			region.Accept = append(region.Accept, matchcore.Range{Min: v, Max: v})
		}
	}
	out := map[matchcore.QuestionID]matchcore.Condition{KeyBirthYear: birth, KeyRegion: region}
	for _, a := range e.Conditions {
		key := matchcore.QuestionID(a.Key)
		if _, exists := out[key]; exists {
			return nil, fmt.Errorf("중복 또는 예약된 조건 키 %q", key)
		}
		c := matchcore.Condition{Value: a.Value}
		for _, v := range a.Accept {
			c.Accept = append(c.Accept, matchcore.Range{Min: v, Max: v})
		}
		out[key] = c
	}
	return out, nil
}

// RecruitResult 는 모집 마감 배치의 결과다.
type RecruitResult struct {
	// Mutual 은 상호 호감으로 먼저 확정된 쌍이다(M, W 오름차순). matches(kind=mutual) 로 저장하고
	// 발표 때까지 본인에게도 알리지 않는다.
	Mutual []matchcore.Pair
	// Candidates 는 나머지 사람에게 배정한 후보 쌍이다(M, W 오름차순). candidate_pairs 로 저장한다.
	Candidates []matchcore.Pair
}

// CloseRecruit 은 모집 마감 때 한 번 부른다(match_runs kind crush, candidates).
//
//  1. matchcore.CrushMarket(ps) → matchcore.StableMatch(그 시장, matchcore.Egalitarian, seed).
//     맺어진 쌍이 Mutual 이다.
//  2. Mutual 에 든 사람을 ps 에서 뺀다(상호 호감 확정자는 후보 0명).
//  3. 남은 사람으로 matchcore.EligiblePairs → matchcore.AssignCandidates(그 쌍, k, seed).
//     그 결과가 Candidates 다.
//
// 두 단계 모두 시즌 시드 seed 를 그대로 쓴다. 매칭 코어의 오류는 감싸서 돌려준다
// (errors.Is(err, matchcore.ErrInvalidK) 처럼 알아볼 수 있게). 결과의 두 슬라이스는 nil 이 아니다.
func CloseRecruit(ps []matchcore.Participant, k int, seed uint64) (RecruitResult, error) {
	crushes, err := matchcore.CrushMarket(ps)
	if err != nil {
		return RecruitResult{}, fmt.Errorf("상호 호감 입력: %w", err)
	}
	mutual, err := matchcore.StableMatch(crushes, matchcore.Egalitarian, seed)
	if err != nil {
		return RecruitResult{}, fmt.Errorf("상호 호감 확정: %w", err)
	}
	confirmed := make(map[matchcore.ID]bool, 2*len(mutual.Pairs))
	for _, pair := range mutual.Pairs {
		confirmed[pair.M], confirmed[pair.W] = true, true
	}
	remaining := make([]matchcore.Participant, 0, len(ps)-len(confirmed))
	for _, p := range ps {
		if !confirmed[p.ID] {
			remaining = append(remaining, p)
		}
	}
	eligible, err := matchcore.EligiblePairs(remaining)
	if err != nil {
		return RecruitResult{}, fmt.Errorf("조건 확인: %w", err)
	}
	candidates, err := matchcore.AssignCandidates(eligible, k, seed)
	if err != nil {
		return RecruitResult{}, fmt.Errorf("후보 배정: %w", err)
	}
	return RecruitResult{Mutual: mutual.Pairs, Candidates: candidates}, nil
}

// PairOrder 는 후보 쌍 하나가 양쪽 화면에서 몇 번째로 보이는지다(candidate_pairs.man_order, woman_order).
type PairOrder struct {
	Pair       matchcore.Pair
	ManOrder   int // 남성 화면에서 이 여성의 순서(1부터)
	WomanOrder int // 여성 화면에서 이 남성의 순서(1부터)
}

// DisplayOrders 는 후보 목록을 사람마다 무작위 순서로 섞는다(S08 후보 8명의 순서).
// 결과는 pairs 와 같은 순서, 같은 길이다.
//
//   - 한 사람의 후보가 n 명이면 그 사람 쪽 순서는 1..n 을 한 번씩 쓴다.
//   - seed 와 후보 쌍 집합이 같으면 pairs 의 나열 순서와 관계없이 쌍마다 같은 순서가 나온다
//     (DB 가 행을 돌려주는 순서에 흔들리지 않게).
//   - 사람마다 다르게 섞여야 한다(모두에게 같은 규칙으로 정렬하면 안 됨). seed 가 다르면 대개 다르다.
//
// 방법은 자유다. 예: 사람마다 후보를 ID 순으로 놓고, seed 와 그 사람 ID 로 만든
// math/rand/v2 의 PCG 로 섞는다. 매칭 결과에는 쓰지 않는 값이라 Go 버전에 따라 바뀌어도 된다.
func DisplayOrders(pairs []matchcore.Pair, seed uint64) []PairOrder {
	lists := matchcore.CandidatesOf(pairs)
	for id, list := range lists {
		h := fnv.New64a()
		h.Write([]byte(id))
		rng := rand.New(rand.NewPCG(seed, h.Sum64()))
		rng.Shuffle(len(list), func(i, j int) { list[i], list[j] = list[j], list[i] })
	}
	out := make([]PairOrder, len(pairs))
	for i, p := range pairs {
		out[i] = PairOrder{Pair: p, ManOrder: slices.Index(lists[p.M], p.W) + 1, WomanOrder: slices.Index(lists[p.W], p.M) + 1}
	}
	return out
}
