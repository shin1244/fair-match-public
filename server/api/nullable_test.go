package api_test

import (
	"encoding/json"
	"testing"

	"github.com/shin1244/fair-match-public/server/api"
)

func TestEntryPatchDistinguishesNullFromMissing(t *testing.T) {
	cases := []struct {
		body      string
		set, null bool
		value     int
		orgSent   bool
	}{
		{`{"exclude_same_org":false}`, false, false, 0, true},
		{`{"birth_year_min":null}`, true, true, 0, false},
		{`{"birth_year_min":1995}`, true, false, 1995, false},
	}
	for _, c := range cases {
		var p api.EntryPatch
		if err := json.Unmarshal([]byte(c.body), &p); err != nil {
			t.Fatalf("%s: %v", c.body, err)
		}
		got := p.BirthYearMin
		if got.Set != c.set || got.Null != c.null || got.Value != c.value {
			t.Errorf("%s: got %+v", c.body, got)
		}
		if (p.ExcludeSameOrg != nil) != c.orgSent {
			t.Errorf("%s: exclude_same_org %v", c.body, p.ExcludeSameOrg)
		}
	}
}

func TestNullableRoundTrip(t *testing.T) {
	p := api.EntryPatch{BirthYearMin: api.Null[int](), BirthYearMax: api.Some(1999)}
	b, err := json.Marshal(p)
	if err != nil {
		t.Fatal(err)
	}
	if string(b) != `{"birth_year_min":null,"birth_year_max":1999}` {
		t.Fatalf("got %s", b)
	}
	if v := api.Some(3).Ptr(); v == nil || *v != 3 {
		t.Fatal("Some.Ptr")
	}
	if api.Null[int]().Ptr() != nil || (api.Nullable[int]{}).Ptr() != nil {
		t.Fatal("Null/빈 값의 Ptr 은 nil")
	}
	if err := json.Unmarshal([]byte(`{"birth_year_min":"x"}`), &p); err == nil {
		t.Fatal("정수가 아니면 오류여야 합니다")
	}
}
