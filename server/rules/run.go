package rules

// ─── 5. 매칭 실행(순위 마감·수락 마감 배치) ───────────────────────────
// 쓰는 곳: 순위 마감 명령(RunMain), 수락 마감 명령(Outcomes → RunRematch),
// 그리고 모든 배치가 match_runs.input 과 input_sha256 을 남길 때(RecruitInput, MarketInput).

import (
	"bytes"
	"cmp"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"slices"

	"github.com/shin1244/fair-match-public/matchcore"
)

// RunMain 은 순위 마감 때 순위 시장을 만들고 평등 안정 매칭을 돌린다.
// candidates 는 candidate_pairs 전부, rankings 는 ranking_lists 를 사람마다 position 순으로 모은 것,
// leave 는 그사이 시장에서 빠진 사람(참가 취소, 탈퇴, 이용 정지)이다.
//
//  1. leave 가 들어 있는 후보 쌍을 뺀다.
//  2. leave 인 사람의 순위를 빼고, 남은 순위 목록에서도 leave 를 뺀다(남은 순서는 그대로).
//  3. 1번 때문에 후보가 모두 사라진 사람의 순위도 뺀다. 처음부터 candidates 에 없던 사람의
//     순위는 빼지 않는다(데이터 오류이므로 NewMarket 이 알려 주게 둔다).
//  4. matchcore.NewMarket → matchcore.StableMatch(Egalitarian, seed).
//
// 돌려주는 Market 은 4번에 넣은 것이다. MarketInput 으로 match_runs.input 에 남기고,
// 수락 마감 때 RunRematch 의 prev 로 다시 쓴다. leave 에 시장에 없는 사람이 있어도 된다.
// 입력(candidates, rankings 와 그 목록, leave)은 바꾸지 않는다.
//
// 오류: NewMarket, StableMatch 의 오류를 감싸서 돌려준다(errors.Is 로 matchcore.ErrNotCandidate 등).
func RunMain(candidates []matchcore.Pair, rankings map[matchcore.ID][]matchcore.ID, leave []matchcore.ID, seed uint64) (matchcore.Market, matchcore.Matching, error) {
	left := leavers(leave)
	kept := make([]matchcore.Pair, 0, len(candidates))
	lost := map[matchcore.ID]bool{}
	for _, pair := range candidates {
		if left[pair.M] || left[pair.W] {
			lost[pair.M], lost[pair.W] = true, true
		} else {
			kept = append(kept, pair)
		}
	}
	for _, pair := range kept {
		delete(lost, pair.M)
		delete(lost, pair.W)
	}
	active := make(map[matchcore.ID][]matchcore.ID, len(rankings))
	for id, list := range rankings {
		if !left[id] && !lost[id] {
			active[id] = slices.DeleteFunc(slices.Clone(list), func(x matchcore.ID) bool { return left[x] })
		}
	}
	mk, err := matchcore.NewMarket(kept, active)
	if err != nil {
		return matchcore.Market{}, matchcore.Matching{}, fmt.Errorf("순위 시장: %w", err)
	}
	return runEgalitarian(mk, seed)
}

// RunRematch 는 수락 마감 때 재매칭 시장을 만들고 평등 안정 매칭을 돌린다.
// prev 는 직전 실행의 시장(ParseMarketInput 으로 match_runs.input 을 읽은 것), outcomes 는
// 그 실행에서 맺어진 쌍의 응답(Outcomes), leave 는 재매칭에 넣지 않을 사람
// (rematch_opt_in = false, 참가 취소, 탈퇴, 이용 정지)이다.
//
//  1. matchcore.RematchMarket(prev, outcomes) 로 확정된 쌍, 무응답자, 깨진 쌍을 반영한다.
//  2. 그 결과에서 leave 를 뺀다: Men, Women, 순위의 키, 남은 순위 목록에서(남은 순서는 그대로).
//  3. matchcore.StableMatch(Egalitarian, seed).
//
// leave 를 1번보다 먼저 빼면 안 된다. 수락·거절한 뒤 재매칭에서 빠지겠다고 한 사람이
// outcomes 에 있으면 RematchMarket 이 ErrUnknownID 를 내기 때문이다. 빼는 것끼리는 순서를
// 바꿔도 결과 시장이 같으므로 2번에서 뺀다.
//
// 돌려주는 Market 은 3번에 넣은 것이다. leave 에 시장에 없는 사람이 있어도 된다.
// prev, outcomes, leave 는 바꾸지 않는다.
//
// 오류: RematchMarket, StableMatch 의 오류를 감싸서 돌려준다.
func RunRematch(prev matchcore.Market, outcomes []matchcore.Outcome, leave []matchcore.ID, seed uint64) (matchcore.Market, matchcore.Matching, error) {
	mk, err := matchcore.RematchMarket(prev, outcomes)
	if err != nil {
		return matchcore.Market{}, matchcore.Matching{}, fmt.Errorf("재매칭 시장: %w", err)
	}
	// RematchMarket 이 순위와 참가자 목록을 복사했으므로 prev 는 바뀌지 않는다.
	left := leavers(leave)
	removed := func(id matchcore.ID) bool { return left[id] }
	mk.Men = slices.DeleteFunc(mk.Men, removed)
	mk.Women = slices.DeleteFunc(mk.Women, removed)
	for id, list := range mk.Rankings {
		if left[id] {
			delete(mk.Rankings, id)
			continue
		}
		mk.Rankings[id] = slices.DeleteFunc(list, removed)
	}
	return runEgalitarian(mk, seed)
}

func leavers(ids []matchcore.ID) map[matchcore.ID]bool {
	left := make(map[matchcore.ID]bool, len(ids))
	for _, id := range ids {
		left[id] = true
	}
	return left
}

func runEgalitarian(mk matchcore.Market, seed uint64) (matchcore.Market, matchcore.Matching, error) {
	result, err := matchcore.StableMatch(mk, matchcore.Egalitarian, seed)
	if err != nil {
		return matchcore.Market{}, matchcore.Matching{}, fmt.Errorf("평등 안정 매칭: %w", err)
	}
	return mk, result, nil
}

// OutcomeRow 는 발표된 순위 쌍(matches.kind = 'ranked') 한 행이다.
type OutcomeRow struct {
	Man, Woman                 string
	ManResponse, WomanResponse Response
}

// Outcomes 는 수락 마감 뒤의 matches 행을 matchcore.Outcome 으로 바꾼다. 순서는 그대로다.
//
//   - accepted → matchcore.Accepted, declined → matchcore.Declined
//   - no_response 와 ""(아직 NULL) → matchcore.NoResponse. 배치가 no_response 를 적기 전에 불러도 같다.
//   - 그 밖의 값은 오류다.
//
// 빈 입력이면 nil 이 아닌 빈 슬라이스를 돌려준다.
func Outcomes(rows []OutcomeRow) ([]matchcore.Outcome, error) {
	responses := map[Response]matchcore.Response{
		Accepted: matchcore.Accepted, Declined: matchcore.Declined,
		NoResponse: matchcore.NoResponse, "": matchcore.NoResponse,
	}
	out := make([]matchcore.Outcome, len(rows))
	for i, row := range rows {
		m, mOK := responses[row.ManResponse]
		w, wOK := responses[row.WomanResponse]
		if !mOK || !wOK {
			return nil, fmt.Errorf("매칭 응답 %d행: 알 수 없는 응답", i+1)
		}
		out[i] = matchcore.Outcome{Pair: matchcore.Pair{M: matchcore.ID(row.Man), W: matchcore.ID(row.Woman)}, M: m, W: w}
	}
	return out, nil
}

// RecruitInput 은 모집 마감 실행(kind crush, candidates)의 match_runs.input 과 input_sha256 이다.
// 두 실행은 같은 CloseRecruit 호출에서 나오므로 같은 값을 넣는다.
//
// data 는 아래 Go 값을 encoding/json 으로 Marshal 한 바이트다(들여쓰기 없음).
//
//	struct {
//		K            int                     `json:"k"`
//		Participants []matchcore.Participant `json:"participants"`
//	}
//
// 같은 내용이면 입력 순서와 상관없이 같은 바이트가 나오도록 정규화한다.
//   - Participants 는 ID 오름차순.
//   - Excluded 는 오름차순, 중복 없이. Crushes 는 선호 순서라 그대로 둔다.
//   - 각 Condition 의 Accept 는 (Min, Max) 오름차순.
//   - nil 과 빈 값은 같게: 슬라이스는 [], Conditions 는 {} 로 쓴다(null 을 쓰지 않음).
//   - 맵의 키 순서는 encoding/json 이 정렬해 준다. Gender 는 숫자(1 남성, 2 여성)로 나온다.
//
// sum 은 data 의 SHA-256(32바이트)이다. ps 는 바꾸지 않는다.
func RecruitInput(ps []matchcore.Participant, k int) (data, sum []byte, err error) {
	people := append([]matchcore.Participant{}, ps...)
	slices.SortFunc(people, func(a, b matchcore.Participant) int { return cmp.Compare(a.ID, b.ID) })
	for i, p := range people {
		p.Excluded = append([]matchcore.ID{}, p.Excluded...)
		slices.Sort(p.Excluded)
		p.Excluded = slices.Compact(p.Excluded)
		if p.Crushes == nil {
			p.Crushes = []matchcore.ID{}
		}
		conditions := make(map[matchcore.QuestionID]matchcore.Condition, len(p.Conditions))
		for key, c := range p.Conditions {
			c.Accept = append([]matchcore.Range{}, c.Accept...)
			slices.SortFunc(c.Accept, func(a, b matchcore.Range) int {
				return cmp.Or(cmp.Compare(a.Min, b.Min), cmp.Compare(a.Max, b.Max))
			})
			conditions[key] = c
		}
		p.Conditions = conditions
		people[i] = p
	}
	return snapshot(struct {
		K            int                     `json:"k"`
		Participants []matchcore.Participant `json:"participants"`
	}{k, people})
}

// MarketInput 은 순위·재매칭 실행(kind main, rematch)의 match_runs.input 과 input_sha256 이다.
// RunMain, RunRematch 가 돌려준 Market 을 넣는다.
//
// data 는 matchcore.Market 을 encoding/json 으로 Marshal 한 바이트다(필드 이름 Men, Women, Rankings).
//   - Men, Women 은 오름차순. nil 이면 [].
//   - Rankings 는 목록 순서를 그대로 두고, 빈 목록인 키는 뺀다(코어에서 키가 없는 것과 같은 뜻).
//     nil 이면 {}.
//
// sum 은 data 의 SHA-256 이다. mk 는 바꾸지 않는다.
func MarketInput(mk matchcore.Market) (data, sum []byte, err error) {
	out := matchcore.Market{
		Men:      append([]matchcore.ID{}, mk.Men...),
		Women:    append([]matchcore.ID{}, mk.Women...),
		Rankings: make(map[matchcore.ID][]matchcore.ID, len(mk.Rankings)),
	}
	slices.Sort(out.Men)
	slices.Sort(out.Women)
	for id, list := range mk.Rankings {
		if len(list) > 0 {
			out.Rankings[id] = list
		}
	}
	return snapshot(out)
}

func snapshot(v any) ([]byte, []byte, error) {
	data, err := json.Marshal(v)
	if err != nil {
		return nil, nil, err
	}
	sum := sha256.Sum256(data)
	return data, sum[:], nil
}

// ParseMarketInput 은 MarketInput 이 만든 바이트를 다시 Market 으로 읽는다.
// 수락 마감 배치가 직전 실행의 시장을 되살릴 때 쓴다.
//
//   - 돌려주는 Market 의 Rankings 는 nil 이 아니다.
//   - MarketInput(ParseMarketInput(data)) 는 data 와 같은 바이트다.
//
// 오류: JSON 이 아님, 모르는 필드가 있음, 값 뒤에 다른 내용이 더 있음.
func ParseMarketInput(data []byte) (matchcore.Market, error) {
	d := json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields()
	var mk *matchcore.Market
	if err := d.Decode(&mk); err != nil {
		return matchcore.Market{}, err
	}
	if mk == nil || d.Decode(new(any)) != io.EOF {
		return matchcore.Market{}, matchcore.ErrInvalidMarket
	}
	if mk.Rankings == nil {
		mk.Rankings = map[matchcore.ID][]matchcore.ID{}
	}
	return *mk, nil
}
