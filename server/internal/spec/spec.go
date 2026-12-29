// Package spec 는 테스트에서 api/openapi.yaml 을 읽는 도구다.
// 서버 코드가 명세와 어긋나지 않는지(경로, 응답 모양, 오류 코드) 확인하는 데만 쓴다.
package spec

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"testing"

	"go.yaml.in/yaml/v3"
)

// Node 는 YAML 을 map/slice 로 푼 값이다.
type Node = map[string]any

// Doc 은 읽어 들인 명세다.
type Doc struct {
	Root Node
}

// Load 는 저장소 루트의 api/openapi.yaml 을 읽는다.
func Load(t testing.TB) *Doc {
	t.Helper()
	root, err := moduleRoot()
	if err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(root, "api", "openapi.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	var n Node
	if err := yaml.Unmarshal(b, &n); err != nil {
		t.Fatalf("openapi.yaml 을 읽지 못했어요: %v", err)
	}
	return &Doc{Root: n}
}

func moduleRoot() (string, error) {
	dir, err := os.Getwd()
	if err != nil {
		return "", err
	}
	for {
		if _, err := os.Stat(filepath.Join(dir, "go.mod")); err == nil {
			return dir, nil
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			return "", fmt.Errorf("go.mod 를 찾지 못했어요")
		}
		dir = parent
	}
}

// Get 은 키 경로를 따라 내려간다. 없으면 nil.
func Get(n any, keys ...string) any {
	cur := n
	for _, k := range keys {
		m, ok := cur.(Node)
		if !ok {
			return nil
		}
		cur = m[k]
	}
	return cur
}

// Resolve 는 $ref 를 따라간다(#/components/... 만).
func (d *Doc) Resolve(n Node) Node {
	for n != nil {
		ref, ok := n["$ref"].(string)
		if !ok {
			return n
		}
		parts := strings.Split(strings.TrimPrefix(ref, "#/"), "/")
		next, _ := Get(d.Root, parts...).(Node)
		n = next
	}
	return n
}

// Schema 는 components.schemas 의 이름 붙은 스키마다.
func (d *Doc) Schema(name string) Node {
	n, _ := Get(d.Root, "components", "schemas", name).(Node)
	return n
}

// Operation 은 경로와 메서드 하나다.
type Operation struct {
	Method      string // GET, POST, ...
	Path        string // /seasons/{season_id}/entry (servers 의 /api/v1 은 빼고)
	OperationID string
	Public      bool  // security: [] 이면 true
	Success     []int // 2xx 응답 코드
	Node        Node
}

// Operations 는 명세의 모든 작업을 경로, 메서드 순으로 돌려준다.
func (d *Doc) Operations() []Operation {
	paths, _ := d.Root["paths"].(Node)
	var out []Operation
	for path, v := range paths {
		item, _ := v.(Node)
		for _, m := range []string{"get", "post", "put", "patch", "delete"} {
			op, ok := item[m].(Node)
			if !ok {
				continue
			}
			o := Operation{Method: strings.ToUpper(m), Path: path, Node: op}
			o.OperationID, _ = op["operationId"].(string)
			if sec, ok := op["security"].([]any); ok && len(sec) == 0 {
				o.Public = true
			}
			resps, _ := op["responses"].(Node)
			for code := range resps {
				if c, err := strconv.Atoi(code); err == nil && c >= 200 && c < 300 {
					o.Success = append(o.Success, c)
				}
			}
			sort.Ints(o.Success)
			out = append(out, o)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Path != out[j].Path {
			return out[i].Path < out[j].Path
		}
		return out[i].Method < out[j].Method
	})
	return out
}

// Op 는 operationId 로 작업을 찾는다.
func (d *Doc) Op(id string) (Operation, bool) {
	for _, o := range d.Operations() {
		if o.OperationID == id {
			return o, true
		}
	}
	return Operation{}, false
}

// ErrorTable 은 ErrorCode 설명의 표(| code | HTTP | 뜻 |)를 code → HTTP 상태로 읽는다.
func (d *Doc) ErrorTable() map[string]int {
	desc, _ := d.Schema("ErrorCode")["description"].(string)
	row := regexp.MustCompile(`^\|\s*([a-z_]+)\s*\|\s*([0-9]{3})\s*\|`)
	out := map[string]int{}
	for _, line := range strings.Split(desc, "\n") {
		if m := row.FindStringSubmatch(strings.TrimSpace(line)); m != nil {
			s, _ := strconv.Atoi(m[2])
			out[m[1]] = s
		}
	}
	return out
}

// Enum 은 이름 붙은 스키마의 enum 값이다.
func (d *Doc) Enum(name string) []string {
	var out []string
	for _, v := range d.Schema(name)["enum"].([]any) {
		out = append(out, fmt.Sprint(v))
	}
	return out
}
