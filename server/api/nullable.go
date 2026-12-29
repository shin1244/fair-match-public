package api

import (
	"bytes"
	"encoding/json"
)

// Nullable 은 PATCH 본문에서 "안 보냄", "null 을 보냄", "값을 보냄"을 구분한다.
//
//	{}                        → Set false
//	{"birth_year_min": null}  → Set true, Null true
//	{"birth_year_min": 1995}  → Set true, Null false, Value 1995
type Nullable[T any] struct {
	Set   bool
	Null  bool
	Value T
}

// Some 은 값을 보낸 Nullable 이다.
func Some[T any](v T) Nullable[T] { return Nullable[T]{Set: true, Value: v} }

// Null 은 null 을 보낸 Nullable 이다.
func Null[T any]() Nullable[T] { return Nullable[T]{Set: true, Null: true} }

// Ptr 은 보낸 값을 포인터로 돌려준다. 안 보냈거나 null 이면 nil.
func (n Nullable[T]) Ptr() *T {
	if !n.Set || n.Null {
		return nil
	}
	v := n.Value
	return &v
}

// IsZero 는 json 의 omitzero 가 쓴다. 안 보냈으면 필드를 빼고 내보낸다.
func (n Nullable[T]) IsZero() bool { return !n.Set }

func (n *Nullable[T]) UnmarshalJSON(b []byte) error {
	n.Set = true
	if bytes.Equal(bytes.TrimSpace(b), []byte("null")) {
		n.Null = true
		var zero T
		n.Value = zero
		return nil
	}
	n.Null = false
	return json.Unmarshal(b, &n.Value)
}

func (n Nullable[T]) MarshalJSON() ([]byte, error) {
	if !n.Set || n.Null {
		return []byte("null"), nil
	}
	return json.Marshal(n.Value)
}
