package apierr_test

import (
	"errors"
	"fmt"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/shin1244/fair-match-public/server/apierr"
	"github.com/shin1244/fair-match-public/server/internal/spec"
)

// 명세의 ErrorCode enum 과 표, 이 패키지의 코드와 상태가 같아야 한다.
func TestCodesMatchOpenAPI(t *testing.T) {
	doc := spec.Load(t)
	enum := doc.Enum("ErrorCode")
	statuses := doc.ErrorTable()
	if len(enum) != len(statuses) {
		t.Fatalf("명세 안에서 enum(%d개)과 표(%d줄)가 다릅니다", len(enum), len(statuses))
	}

	extra := map[apierr.Code]bool{apierr.Internal: true, apierr.NotImplemented: true}
	var ours []string
	for _, c := range apierr.Codes() {
		if !extra[c] {
			ours = append(ours, string(c))
		}
	}
	slices.Sort(ours)
	slices.Sort(enum)
	if !slices.Equal(ours, enum) {
		t.Fatalf("코드 목록이 명세와 다릅니다\n서버: %v\n명세: %v", ours, enum)
	}
	for code, want := range statuses {
		if got := apierr.StatusOf(apierr.Code(code)); got != want {
			t.Errorf("%s: 상태 %d, 명세는 %d", code, got, want)
		}
	}
}

func TestEveryCodeHasMessage(t *testing.T) {
	for _, c := range apierr.Codes() {
		if apierr.New(c).Message == "" {
			t.Errorf("%s 의 기본 문장이 비었습니다", c)
		}
	}
}

func TestUnknownCodeBecomesInternal(t *testing.T) {
	e := apierr.New("no_such_code")
	if e.Code != apierr.Internal || e.Status() != http.StatusInternalServerError {
		t.Fatalf("got %s %d", e.Code, e.Status())
	}
}

func TestWithDoesNotMutate(t *testing.T) {
	base := apierr.New(apierr.InvalidAnswer)
	a := base.WithField("value", "")
	b := a.WithField("accept", "x").WithMessage("다른 문장").WithRetryAfter(time.Second)
	if len(base.Fields) != 0 || len(a.Fields) != 1 || len(b.Fields) != 2 {
		t.Fatalf("복사본이 아닙니다: %v %v %v", base.Fields, a.Fields, b.Fields)
	}
	if a.Fields[0].Code != "invalid_answer" {
		t.Fatalf("빈 code 는 오류 코드로 채워야 합니다: %v", a.Fields[0])
	}
	if base.Message == b.Message || base.RetryAfter != 0 {
		t.Fatal("원본이 바뀌었습니다")
	}
}

func TestCodeOfWrapped(t *testing.T) {
	err := fmt.Errorf("감쌈: %w", apierr.New(apierr.NotCandidate))
	if apierr.CodeOf(err) != apierr.NotCandidate {
		t.Fatalf("got %q", apierr.CodeOf(err))
	}
	if apierr.CodeOf(errors.New("그냥 오류")) != "" || apierr.CodeOf(nil) != "" {
		t.Fatal("*Error 가 아니면 빈 코드여야 합니다")
	}
}
