package api_test

import (
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode"

	"github.com/shin1244/fair-match-public/server/api"
	"github.com/shin1244/fair-match-public/server/internal/spec"
)

// 명세의 작업마다 Service 메서드가 있고, 그 메서드의 본문·응답 타입이 명세의 스키마와
// 같은 모양인지 확인한다. 웹(web/src/api/schema.d.ts)과 목 서버도 같은 명세에서 나오므로,
// 이 테스트가 통과하면 서버 응답이 웹이 기대하는 모양과 어긋나지 않는다.
func TestServiceMatchesOpenAPI(t *testing.T) {
	doc := spec.Load(t)
	svc := reflect.TypeFor[api.Service]()

	seen := map[string]bool{"Authenticate": true}
	for _, op := range doc.Operations() {
		name := upperFirst(op.OperationID)
		seen[name] = true
		m, ok := svc.MethodByName(name)
		if !ok {
			t.Errorf("%s %s: Service 에 %s 메서드가 없습니다", op.Method, op.Path, name)
			continue
		}
		t.Run(op.OperationID, func(t *testing.T) {
			checkMethod(t, doc, op, m.Type)
		})
	}
	for i := 0; i < svc.NumMethod(); i++ {
		if n := svc.Method(i).Name; !seen[n] {
			t.Errorf("Service.%s 에 해당하는 작업이 명세에 없습니다", n)
		}
	}
}

func checkMethod(t *testing.T, doc *spec.Doc, op spec.Operation, mt reflect.Type) {
	ctxType := reflect.TypeFor[context.Context]()
	callerType := reflect.TypeFor[api.Caller]()
	errType := reflect.TypeFor[error]()

	// 인자: ctx, (Caller), 경로 값들, (본문)
	if mt.NumIn() == 0 || mt.In(0) != ctxType {
		t.Fatalf("첫 인자는 context.Context 여야 합니다")
	}
	hasCaller := mt.NumIn() > 1 && mt.In(1) == callerType
	if hasCaller == op.Public {
		t.Errorf("공개 작업이면 Caller 가 없고, 로그인 작업이면 있어야 합니다(public=%v)", op.Public)
	}
	var body reflect.Type
	for i := 1; i < mt.NumIn(); i++ {
		in := mt.In(i)
		if in == callerType {
			continue
		}
		if in.Kind() == reflect.Struct {
			body = in
		}
	}
	jsonBody, _ := spec.Get(op.Node, "requestBody", "content", "application/json", "schema").(spec.Node)
	multipart := spec.Get(op.Node, "requestBody", "content", "multipart/form-data") != nil
	switch {
	case jsonBody != nil:
		if body == nil {
			t.Errorf("명세에 JSON 본문이 있는데 메서드에 본문 인자가 없습니다")
		} else {
			checkSchema(t, doc, "본문", jsonBody, body)
		}
	case multipart:
		if body != reflect.TypeFor[api.PhotoUpload]() {
			t.Errorf("multipart 본문은 api.PhotoUpload 로 받아야 합니다")
		}
	default:
		if body != nil {
			t.Errorf("명세에 본문이 없는데 메서드가 %s 를 받습니다", body)
		}
	}

	// 반환: (응답, [created bool], error) 또는 error
	if mt.NumOut() == 0 || mt.Out(mt.NumOut()-1) != errType {
		t.Fatalf("마지막 반환값은 error 여야 합니다")
	}
	var schema spec.Node
	for _, code := range op.Success {
		s, _ := spec.Get(op.Node, "responses", fmt.Sprint(code), "content", "application/json", "schema").(spec.Node)
		if s != nil {
			schema = s
		}
	}
	if schema == nil {
		if mt.NumOut() != 1 {
			t.Errorf("본문 없는 응답(%v)인데 메서드가 값을 돌려줍니다", op.Success)
		}
		return
	}
	if mt.NumOut() < 2 {
		t.Fatalf("응답 본문이 있는데 메서드가 값을 돌려주지 않습니다")
	}
	checkSchema(t, doc, "응답", schema, mt.Out(0))
	if len(op.Success) > 1 && !(mt.NumOut() == 3 && mt.Out(1).Kind() == reflect.Bool) {
		t.Errorf("성공 코드가 %v 로 둘이면 (값, created bool, error) 를 돌려줘야 합니다", op.Success)
	}
}

// checkSchema 는 Go 타입 typ 이 스키마 s 와 같은 모양인지 본다.
func checkSchema(t *testing.T, doc *spec.Doc, path string, s spec.Node, typ reflect.Type) {
	t.Helper()
	s = flatten(doc, s)
	if inner, ok := nonNull(doc, s); ok {
		s = inner
	}
	for typ.Kind() == reflect.Pointer {
		typ = typ.Elem()
	}
	if isNullable(typ) {
		typ = typ.Field(2).Type // Nullable[T].Value
	}

	props, isObject := s["properties"].(spec.Node)
	switch {
	case isObject:
		if typ.Kind() != reflect.Struct {
			t.Errorf("%s: 객체인데 Go 타입이 %s", path, typ)
			return
		}
		fields := jsonFields(typ)
		required := toSet(s["required"])
		for name, raw := range props {
			ps := flatten(doc, raw.(spec.Node))
			f, ok := fields[name]
			if !ok {
				t.Errorf("%s.%s: Go 구조체(%s)에 필드가 없습니다", path, name, typ.Name())
				continue
			}
			nullable := schemaNullable(doc, ps)
			if required[name] && f.omit {
				t.Errorf("%s.%s: required 인데 omitempty/omitzero 입니다", path, name)
			}
			if !required[name] && !f.omit {
				t.Errorf("%s.%s: required 가 아닌데 항상 나갑니다(omitempty 필요)", path, name)
			}
			if nullable && !canBeNull(f.typ) {
				t.Errorf("%s.%s: null 이 될 수 있는데 Go 타입 %s 는 null 을 못 담습니다", path, name, f.typ)
			}
			if !nullable && required[name] && f.typ.Kind() == reflect.Pointer {
				t.Errorf("%s.%s: null 이 될 수 없는데 포인터라 null 로 나갈 수 있습니다", path, name)
			}
			checkSchema(t, doc, path+"."+name, ps, f.typ)
		}
		for name := range fields {
			if _, ok := props[name]; !ok {
				t.Errorf("%s.%s: 명세에 없는 필드입니다(%s)", path, name, typ.Name())
			}
		}
	case hasType(s, "array"):
		if typ.Kind() != reflect.Slice {
			t.Errorf("%s: 배열인데 Go 타입이 %s", path, typ)
			return
		}
		if items, ok := s["items"].(spec.Node); ok {
			checkSchema(t, doc, path+"[]", items, typ.Elem())
		}
	case hasType(s, "object"):
		if typ.Kind() != reflect.Map {
			t.Errorf("%s: 자유 객체인데 Go 타입이 %s", path, typ)
		}
	case hasType(s, "string"):
		want := reflect.String
		if s["format"] == "date-time" {
			if typ != reflect.TypeFor[time.Time]() {
				t.Errorf("%s: date-time 인데 Go 타입이 %s", path, typ)
			}
			return
		}
		if typ.Kind() != want {
			t.Errorf("%s: 문자열인데 Go 타입이 %s", path, typ)
		}
	case hasType(s, "integer"):
		switch typ.Kind() {
		case reflect.Int, reflect.Int32, reflect.Int64:
		default:
			t.Errorf("%s: 정수인데 Go 타입이 %s", path, typ)
		}
	case hasType(s, "number"):
		if typ.Kind() != reflect.Float64 {
			t.Errorf("%s: 수인데 Go 타입이 %s", path, typ)
		}
	case hasType(s, "boolean"):
		if typ.Kind() != reflect.Bool {
			t.Errorf("%s: 참거짓인데 Go 타입이 %s", path, typ)
		}
	}
}

// flatten 은 $ref 를 풀고 allOf 를 하나로 합친다.
func flatten(doc *spec.Doc, s spec.Node) spec.Node {
	s = doc.Resolve(s)
	all, ok := s["allOf"].([]any)
	if !ok {
		return s
	}
	out := spec.Node{"type": "object"}
	props := spec.Node{}
	var req []any
	for _, part := range all {
		p := flatten(doc, part.(spec.Node))
		for k, v := range p["properties"].(spec.Node) {
			props[k] = v
		}
		if r, ok := p["required"].([]any); ok {
			req = append(req, r...)
		}
	}
	out["properties"], out["required"] = props, req
	return out
}

// nonNull 은 oneOf: [X, {type: null}] 에서 X 를 꺼낸다.
func nonNull(doc *spec.Doc, s spec.Node) (spec.Node, bool) {
	one, ok := s["oneOf"].([]any)
	if !ok {
		return nil, false
	}
	for _, o := range one {
		n := doc.Resolve(o.(spec.Node))
		if !hasType(n, "null") || len(typeList(n)) > 1 {
			return flatten(doc, n), true
		}
	}
	return nil, false
}

func schemaNullable(doc *spec.Doc, s spec.Node) bool {
	if hasType(s, "null") {
		return true
	}
	if one, ok := s["oneOf"].([]any); ok {
		for _, o := range one {
			if hasType(doc.Resolve(o.(spec.Node)), "null") {
				return true
			}
		}
	}
	if enum, ok := s["enum"].([]any); ok && slices.Contains(enum, nil) {
		return true
	}
	return false
}

func typeList(s spec.Node) []string {
	switch v := s["type"].(type) {
	case string:
		return []string{v}
	case []any:
		var out []string
		for _, x := range v {
			out = append(out, fmt.Sprint(x))
		}
		return out
	}
	return nil
}

func hasType(s spec.Node, want string) bool { return slices.Contains(typeList(s), want) }

func toSet(v any) map[string]bool {
	out := map[string]bool{}
	if list, ok := v.([]any); ok {
		for _, x := range list {
			out[fmt.Sprint(x)] = true
		}
	}
	return out
}

type field struct {
	typ  reflect.Type
	omit bool
}

// jsonFields 는 encoding/json 이 내보내는 필드 이름이다(내장 구조체는 펼친다).
func jsonFields(typ reflect.Type) map[string]field {
	out := map[string]field{}
	for i := 0; i < typ.NumField(); i++ {
		f := typ.Field(i)
		tag := f.Tag.Get("json")
		if tag == "-" || !f.IsExported() {
			continue
		}
		if f.Anonymous && tag == "" {
			for k, v := range jsonFields(f.Type) {
				out[k] = v
			}
			continue
		}
		name, opts, _ := strings.Cut(tag, ",")
		if name == "" {
			name = f.Name
		}
		out[name] = field{typ: f.Type, omit: strings.Contains(opts, "omitempty") || strings.Contains(opts, "omitzero")}
	}
	return out
}

func canBeNull(t reflect.Type) bool {
	switch t.Kind() {
	case reflect.Pointer, reflect.Slice, reflect.Map, reflect.Interface:
		return true
	}
	return isNullable(t)
}

func isNullable(t reflect.Type) bool {
	return t.Kind() == reflect.Struct && strings.HasPrefix(t.Name(), "Nullable[")
}

func upperFirst(s string) string {
	r := []rune(s)
	r[0] = unicode.ToUpper(r[0])
	return string(r)
}
