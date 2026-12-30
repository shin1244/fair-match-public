package rules_test

import (
	"slices"
	"testing"

	"github.com/shin1244/fair-match-public/server/rules"
)

func TestTopPhotos(t *testing.T) {
	type v = rules.PhotoVotes
	cases := []struct {
		name  string
		votes []v
		want  []string
	}{
		{"가장 많은 한 장", []v{{"a", 1}, {"b", 3}, {"c", 2}}, []string{"b"}},
		{"똑같이 많으면 모두, 받은 순서대로", []v{{"c", 2}, {"a", 1}, {"b", 2}}, []string{"c", "b"}},
		{"두 표부터 알린다", []v{{"a", 2}}, []string{"a"}},
		{"한 표씩이면 알리지 않는다", []v{{"a", 1}, {"b", 1}, {"c", 1}}, []string{}},
		{"표가 없으면 빈 목록", nil, []string{}},
	}
	for _, c := range cases {
		got := rules.TopPhotos(c.votes)
		if got == nil || !slices.Equal(got, c.want) {
			t.Errorf("%s: %#v, 기대 %#v", c.name, got, c.want)
		}
	}
}
