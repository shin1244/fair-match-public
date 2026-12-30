package rules_test

import (
	"slices"
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/rules"
)

func TestFeedbackOpensAt(t *testing.T) {
	const day = 24 * time.Hour
	announce := time.Date(2027, 1, 16, 20, 0, 0, 0, rules.Seoul)
	rematch := time.Date(2027, 1, 21, 20, 0, 0, 0, rules.Seoul)
	cases := []struct {
		name     string
		revealed *time.Time
		want     time.Time
	}{
		{"연락처가 열렸으면 그로부터 2주 뒤", &announce, time.Date(2027, 1, 30, 20, 0, 0, 0, rules.Seoul)},
		{"이어지지 않았으면 재매칭의 수락 마감", nil, time.Date(2027, 1, 23, 20, 0, 0, 0, rules.Seoul)},
	}
	for _, c := range cases {
		if got := rules.FeedbackOpensAt(c.revealed, 14*day, rematch, 2*day); !got.Equal(c.want) {
			t.Errorf("%s: %v, 기대 %v", c.name, got, c.want)
		}
	}
}

func TestFeedbackKeys(t *testing.T) {
	cases := []struct {
		name          string
		revealed, met bool
		want          []string
	}{
		{"만난 사람에게는 또 만나고 싶은지도 묻는다", true, true, []string{"contacted", "met", "meet_again", "rejoin", "comment"}},
		{"아직 만나지 않았으면 묻지 않는다", true, false, []string{"contacted", "met", "rejoin", "comment"}},
		{"짝을 찾지 못한 사람에게도 재참여 의향을 묻는다", false, false, []string{"rejoin", "comment"}},
		{"연락처가 열리지 않았으면 만났다는 답은 보지 않는다", false, true, []string{"rejoin", "comment"}},
	}
	for _, c := range cases {
		if got := rules.FeedbackKeys(c.revealed, c.met); !slices.Equal(got, c.want) {
			t.Errorf("%s: %v, 기대 %v", c.name, got, c.want)
		}
	}
}
