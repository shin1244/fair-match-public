package app

// 로그인 없이 보는 시즌과 가입 링크.

import (
	"context"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/apierr"
)

// recruitArea 는 시즌 1 의 모집 지역이다. 웹의 모의 API(web/src/mocks/fixtures.ts)와 같은 값이다.
// 반지름은 확인한 값이 아니라 가설이다. 위치는 클라이언트가 기기 안에서 비교한다.
var recruitArea = api.RecruitArea{
	Name: "구디·가디",
	Zones: []api.AreaZone{
		{Name: "구로디지털단지역", Latitude: 37.4853, Longitude: 126.9016, RadiusM: 1500},
		{Name: "가산디지털단지역", Latitude: 37.4817, Longitude: 126.8825, RadiusM: 1500},
		{Name: "독산역", Latitude: 37.4656, Longitude: 126.8897, RadiusM: 1000},
	},
}

// GetCurrentSeason 은 진행 중인 시즌이다. 하나뿐이다(db 의 seasons_one_open). 없으면 NotFound.
func (s *Service) GetCurrentSeason(ctx context.Context) (*api.Season, error) {
	out := api.Season{RecruitArea: recruitArea}
	d, st := &out.Schedule, &out.Stats
	err := s.DB.QueryRow(ctx, `
		SELECT s.id, s.name, s.phase, s.candidates_k,
		       s.recruit_ends_at, s.interest_ends_at, s.rank_ends_at, s.announce_at,
		       s.announce_at + s.accept_window, s.rematch_at, s.purge_at,
		       s.expected_match_pct::float8, e.total, e.women, e.men
		  FROM seasons s,
		       LATERAL (SELECT count(*) AS total,
		                       count(*) FILTER (WHERE gender = 'female') AS women,
		                       count(*) FILTER (WHERE gender = 'male') AS men
		                  FROM entries WHERE season_id = s.id AND status = 'ready') e
		 WHERE s.phase NOT IN ('draft', 'closed')`).
		Scan(&out.ID, &out.Name, &out.Phase, &out.CandidatesK,
			&d.RecruitEndsAt, &d.InterestEndsAt, &d.RankEndsAt, &d.AnnounceAt,
			&d.AcceptEndsAt, &d.RematchAt, &d.PurgeAt,
			&st.ExpectedMatchPct, &st.Participants, &st.Women, &st.Men)
	if isNoRows(err) {
		return nil, apierr.New(apierr.NotFound)
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// GetInvite 는 가입 링크의 코드로 시즌을 찾는다. 모집 중일 때만 Valid 다. 없는 코드면 NotFound.
func (s *Service) GetInvite(ctx context.Context, code string) (*api.InvitePublic, error) {
	var out api.InvitePublic
	err := s.DB.QueryRow(ctx, `
		SELECT phase = 'recruiting' AND recruit_ends_at > $2, id, name, recruit_ends_at
		  FROM seasons WHERE invite_code = $1 AND phase <> 'draft'`, code, s.Now()).
		Scan(&out.Valid, &out.Season.ID, &out.Season.Name, &out.Season.RecruitEndsAt)
	if isNoRows(err) {
		return nil, apierr.New(apierr.NotFound)
	}
	if err != nil {
		return nil, err
	}
	return &out, nil
}
