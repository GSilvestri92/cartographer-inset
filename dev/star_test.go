package main

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"testing"
)

type node struct {
	ID       string
	Title    string
	Type     string
	Distance int
	Degree   int
	Group    int
	Seed     bool
	Hub      bool
	Expanded bool
}

type answer struct {
	Nodes     []node
	Edges     []struct{ Source, Target string }
	Groups    int
	Truncated bool
}

// fakeKB serves a graph written as "a-b" links. An id starting with ! is missing.
func fakeKB(links ...string) kbCall {
	near := map[string]map[string]bool{}
	add := func(a, b string) {
		if near[a] == nil {
			near[a] = map[string]bool{}
		}
		near[a][b] = true
	}
	for _, l := range links {
		a, b, _ := strings.Cut(l, "-")
		add(a, b)
		add(b, a)
	}
	return func(tool, args string) (string, error) {
		var in struct{ ID string }
		json.Unmarshal([]byte(args), &in)
		out := []map[string]any{}
		switch tool {
		case "concept_list":
			for id := range near {
				if id[0] != '!' {
					out = append(out, map[string]any{"id": id, "title": id, "type": "T"})
				}
			}
			b, _ := json.Marshal(map[string]any{"results": out})
			return string(b), nil
		case "graph_neighbors":
			for id := range near[in.ID] {
				out = append(out, map[string]any{"id": id, "distance": 1, "missing": id[0] == '!'})
			}
			b, _ := json.Marshal(map[string]any{"neighbors": out})
			return string(b), nil
		}
		return "", fmt.Errorf("unexpected tool %s", tool)
	}
}

func run(t *testing.T, kb kbCall, hub, max int, args string) (answer, error) {
	t.Helper()
	p, err := loadPlugin("../plugin/server.star", map[string]int{"hub_degree": hub, "max_nodes": max}, kb)
	if err != nil {
		t.Fatal(err)
	}
	out, err := p.call("subgraph", args)
	var a answer
	if err == nil {
		err = json.Unmarshal([]byte(out), &a)
		t.Logf("%d steps", p.steps)
	}
	return a, err
}

func mustRun(t *testing.T, kb kbCall, hub, max int, args string) answer {
	t.Helper()
	a, err := run(t, kb, hub, max, args)
	if err != nil {
		t.Fatal(err)
	}
	return a
}

func ids(a answer) string {
	var out []string
	for _, n := range a.Nodes {
		out = append(out, fmt.Sprintf("%s%d", n.ID, n.Distance))
	}
	sort.Strings(out)
	return strings.Join(out, " ")
}

func check(t *testing.T, a answer, nodes string, edges, groups int, truncated bool) {
	t.Helper()
	if ids(a) != nodes || len(a.Edges) != edges || a.Groups != groups || a.Truncated != truncated {
		t.Errorf("got %s, %d edges, %d groups, truncated %v; want %s, %d, %d, %v",
			ids(a), len(a.Edges), a.Groups, a.Truncated, nodes, edges, groups, truncated)
	}
}

func TestDepthAndGroups(t *testing.T) {
	kb := fakeKB("a-b", "b-c", "c-d", "x-y")
	check(t, mustRun(t, kb, 8, 200, `{"seeds":["a"]}`), "a0 b1", 1, 1, false)
	check(t, mustRun(t, kb, 8, 200, `{"seeds":["a"],"depth":3}`), "a0 b1 c2 d3", 3, 1, false)
	check(t, mustRun(t, kb, 8, 200, `{"seeds":["a","x","a"]}`), "a0 b1 x0 y1", 2, 2, false)
}

// ADR 0002: a link between two nodes at the edge is drawn and joins the groups.
func TestEdgeBetweenOuterNodes(t *testing.T) {
	check(t, mustRun(t, fakeKB("a-x", "b-y", "x-y"), 8, 200, `{"seeds":["a","b"]}`), "a0 b0 x1 y1", 3, 1, false)
}

func TestHub(t *testing.T) {
	kb := fakeKB("a-h", "h-p", "h-q", "p-r", "q-h2", "h2-s", "h2-t")
	check(t, mustRun(t, kb, 3, 200, `{"seeds":["a"],"depth":3}`), "a0 h1", 1, 1, false)
	// Expanded past the depth, and not walked on from.
	a := mustRun(t, kb, 3, 200, `{"seeds":["a"],"expand":["h"]}`)
	check(t, a, "a0 h1 p2 q2", 3, 1, false)
	if !a.Nodes[1].Hub || !a.Nodes[1].Expanded || a.Nodes[1].Degree != 3 {
		t.Errorf("hub node: %+v", a.Nodes[1])
	}
	check(t, mustRun(t, kb, 3, 200, `{"seeds":["a"],"depth":3,"expand":["h"]}`), "a0 h1 p2 q2", 3, 1, false)
	// A seed hub is walked; expand on a page that is no hub does nothing.
	check(t, mustRun(t, kb, 3, 200, `{"seeds":["h"],"depth":2}`), "a1 h0 h22 p1 q1 r2", 5, 1, false)
	notHub := mustRun(t, kb, 8, 200, `{"seeds":["a"],"expand":["h"]}`)
	check(t, notHub, "a0 h1", 1, 1, false)
	if notHub.Nodes[1].Hub || notHub.Nodes[1].Expanded {
		t.Errorf("non-hub in expand: %+v", notHub.Nodes[1])
	}
}

func TestNodeFields(t *testing.T) {
	kb := scripted(map[string]func(map[string]any) string{
		"concept_list": func(map[string]any) string {
			return `{"results":[{"id":"a","title":"Alpha","type":"System"},{"id":"b"}]}`
		},
		"graph_neighbors": func(in map[string]any) string {
			if in["id"] == "a" {
				return `{"neighbors":[{"id":"b"}]}`
			}
			return `{"neighbors":[{"id":"a"}]}`
		},
	})
	a := mustRun(t, kb, 8, 100, `{"seeds":["a"]}`)
	byID := map[string]node{}
	for _, n := range a.Nodes {
		byID[n.ID] = n
	}
	if n := byID["a"]; n.Title != "Alpha" || n.Type != "System" || !n.Seed {
		t.Errorf("seed node: %+v", n)
	}
	if n := byID["b"]; n.Title != "b" || n.Type != "" || n.Seed {
		t.Errorf("fallback node: %+v", n)
	}
}

func TestSelfLink(t *testing.T) {
	a := mustRun(t, fakeKB("a-a", "a-b"), 8, 100, `{"seeds":["a"]}`)
	check(t, a, "a0 b1", 1, 1, false)
	if a.Nodes[0].Degree != 1 {
		t.Errorf("self link counts in degree: %+v", a.Nodes[0])
	}
	if a.Edges[0].Source != "a" || a.Edges[0].Target != "b" {
		t.Errorf("unexpected edge: %+v", a.Edges[0])
	}
}

func TestExpandWithCut(t *testing.T) {
	kb := fakeKB("a-h", "h-p", "h-q", "h-r", "h-s")
	check(t, mustRun(t, kb, 4, 4, `{"seeds":["a"],"expand":["h"]}`), "a0 h1 p2 q2", 3, 1, true)
	// Expanded hub neighbours take turns with another seed's walk up to max_nodes.
	kb2 := fakeKB("a-h", "h-p", "h-q", "h-r", "b-b1", "b1-x", "b1-y")
	check(t, mustRun(t, kb2, 4, 6, `{"seeds":["a","b"],"depth":2,"expand":["h"]}`), "a0 b0 b11 h1 p2 x2", 4, 2, true)
}

// A node an expanded hub adds is still walked from when the walk reaches it too.
func TestExpandDoesNotStopTheWalk(t *testing.T) {
	kb := fakeKB("a-h", "h-p", "h-q", "h-s", "a-b", "b-p", "p-r")
	check(t, mustRun(t, kb, 4, 200, `{"seeds":["a"],"depth":3,"expand":["h"]}`), "a0 b1 h1 p2 q2 r3 s2", 7, 1, false)
}

func TestCutTakesTurns(t *testing.T) {
	kb := fakeKB("a-a1", "a-a2", "a-a3", "a-a4", "b-b1", "b-b2")
	check(t, mustRun(t, kb, 9, 6, `{"seeds":["a","b"]}`), "a0 a11 a21 b0 b11 b21", 4, 2, true)
	check(t, mustRun(t, kb, 9, 7, `{"seeds":["a","b"]}`), "a0 a11 a21 a31 b0 b11 b21", 5, 2, true)
	check(t, mustRun(t, kb, 9, 8, `{"seeds":["a","b"]}`), "a0 a11 a21 a31 a41 b0 b11 b21", 6, 2, false)
}

// A seed whose next neighbour is already taken takes the one after, in the same turn.
func TestCutKeepsTheTurn(t *testing.T) {
	kb := fakeKB("a-m", "a-y", "b-m", "b-z")
	check(t, mustRun(t, kb, 9, 4, `{"seeds":["a","b"]}`), "a0 b0 m1 z1", 3, 1, true)
}

func TestMissingLinks(t *testing.T) {
	a := mustRun(t, fakeKB("a-!gone", "a-b"), 2, 200, `{"seeds":["b"],"depth":2}`)
	check(t, a, "a1 b0", 1, 1, false)
	if a.Nodes[1].Degree != 1 {
		t.Errorf("a missing page counts in the degree: %+v", a.Nodes[1])
	}
}

func TestErrors(t *testing.T) {
	kb := fakeKB("a-b", "a-!gone")
	for args, want := range map[string]string{
		`{}`:                          "seeds must be a list",
		`{"seeds":"a"}`:               "seeds must be a list",
		`{"seeds":[""]}`:              "seeds must be a list",
		`{"seeds":["a",1]}`:           "seeds must be a list",
		`{"seeds":[]}`:                "seeds is empty",
		`{"seeds":["zz"]}`:            "seed not found: zz",
		`{"seeds":["!gone"]}`:         "seed not found: !gone",
		`{"seeds":["a"],"depth":0}`:   "depth must be",
		`{"seeds":["a"],"depth":-1}`:  "depth must be",
		`{"seeds":["a"],"depth":4}`:   "depth must be",
		`{"seeds":["a"],"depth":"2"}`: "depth must be",
		`{"seeds":["a"],"depth":1.5}`: "depth must be",
		`{"seeds":["a","b"]}`:         "more than max_nodes",
	} {
		if _, err := run(t, kb, 8, 1, args); err == nil || !strings.Contains(err.Error(), want) {
			t.Errorf("%s: got %v, want %q", args, err, want)
		}
	}
}

// A dense KB of 2000 pages must stay far from Meridian's step limit.
func TestLargeKB(t *testing.T) {
	var links []string
	for i := 0; i < 2000; i++ {
		for _, step := range []int{1, 7, 31, 101, 499} {
			links = append(links, fmt.Sprintf("n%d-n%d", i, (i+step)%2000))
		}
	}
	a := mustRun(t, fakeKB(links...), 50, 200, `{"seeds":["n0","n1000"],"depth":3}`)
	if len(a.Nodes) != 200 || !a.Truncated {
		t.Errorf("%d nodes, truncated %v", len(a.Nodes), a.Truncated)
	}
}

// The demo in the README: two groups, joined at depth 2 by a hub that opens.
func TestDemoKB(t *testing.T) {
	kb, err := demoKB("demo.json")
	if err != nil {
		t.Fatal(err)
	}
	for args, want := range map[string][2]int{ // nodes, groups
		`{"seeds":["systems/checkout","systems/catalog-search"]}`:                                         {8, 2},
		`{"seeds":["systems/checkout","systems/catalog-search"],"depth":2}`:                               {12, 1},
		`{"seeds":["systems/checkout","systems/catalog-search"],"depth":3}`:                               {13, 1},
		`{"seeds":["systems/checkout","systems/payments-api"]}`:                                           {6, 1},
		`{"seeds":["systems/checkout","systems/catalog-search"],"depth":2,"expand":["systems/platform"]}`: {17, 1},
	} {
		a := mustRun(t, kb, 8, 200, args)
		if got := [2]int{len(a.Nodes), a.Groups}; got != want {
			t.Errorf("%s: got %v, want %v", args, got, want)
		}
	}
}

// Distance follows the walk: the shorter way through a closed hub does not count.
func TestDistanceAvoidsClosedHubs(t *testing.T) {
	kb := fakeKB("a-h", "h-p", "h-q", "h-r", "a-b", "b-c", "c-p")
	check(t, mustRun(t, kb, 4, 200, `{"seeds":["a"],"depth":3}`), "a0 b1 c2 h1 p3", 5, 1, false)
}

// scripted answers each tool with a function of its arguments.
func scripted(answers map[string]func(in map[string]any) string) kbCall {
	return func(tool, args string) (string, error) {
		var in map[string]any
		if err := json.Unmarshal([]byte(args), &in); err != nil {
			return "", err
		}
		if answers[tool] == nil {
			return "", fmt.Errorf("unexpected tool %s", tool)
		}
		return answers[tool](in), nil
	}
}

func TestPagesAndCutNeighbours(t *testing.T) {
	kb := scripted(map[string]func(map[string]any) string{
		"concept_list": func(in map[string]any) string {
			if in["offset"].(float64) == 0 {
				return `{"results":[{"id":"a"}],"truncated":true,"next_offset":1}`
			}
			return `{"results":[{"id":"b"}]}`
		},
		"graph_neighbors": func(in map[string]any) string {
			if in["id"] == "a" {
				return `{"neighbors":[{"id":"b"}],"truncated":true,"total":1500}`
			}
			return `{"neighbors":[{"id":"a"}]}`
		},
	})
	a := mustRun(t, kb, 8, 200, `{"seeds":["a"]}`)
	check(t, a, "a0 b1", 1, 1, true)
	if a.Nodes[0].Degree != 1500 {
		t.Errorf("degree of a cut list: %+v", a.Nodes[0])
	}
}

func TestFindAndRead(t *testing.T) {
	kb := scripted(map[string]func(map[string]any) string{
		"search": func(in map[string]any) string {
			if in["query"] != "x" || in["limit"] != float64(20) || in["record_miss"] != false {
				t.Errorf("search arguments: %v", in)
			}
			return `{"results":[{"id":"m/x"}]}`
		},
		"concept_read": func(in map[string]any) string {
			if in["id"] != "m/x" || in["full"] != true {
				t.Errorf("concept_read arguments: %v", in)
			}
			return `{"id":"m/x","frontmatter":{"title":"X","type":"T"},"body":"text"}`
		},
		"graph_neighbors": func(in map[string]any) string {
			if in["direction"] != "out" {
				t.Errorf("graph_neighbors arguments: %v", in)
			}
			return `{"neighbors":[{"id":"m/y"},{"id":"m/gone","missing":true}]}`
		},
	})
	p, err := loadPlugin("../plugin/server.star", map[string]int{"hub_degree": 8, "max_nodes": 100}, kb)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ tool, args, want string }{
		{"find", `{"query":" x "}`, `{"results":[{"id":"m/x","status":"","title":"m/x","type":""}]}`},
		{"read", `{"id":"m/x"}`, `{"body":"text","id":"m/x","links":["m/y"],"status":"","title":"X","type":"T"}`},
	} {
		if got, err := p.call(c.tool, c.args); err != nil || got != c.want {
			t.Errorf("%s: got %s, %v; want %s", c.tool, got, err, c.want)
		}
	}
	if _, err := p.call("find", `{"query":" "}`); err == nil {
		t.Error("an empty query must fail")
	}
}

func TestToolsAndExports(t *testing.T) {
	p, err := loadPlugin("../plugin/server.star", map[string]int{"hub_degree": 8, "max_nodes": 100}, fakeKB("a-b", "b-c"))
	if err != nil {
		t.Fatal(err)
	}
	keys := func(m map[string]registered) string {
		var out []string
		for k := range m {
			out = append(out, k)
		}
		sort.Strings(out)
		return strings.Join(out, ",")
	}
	if got := keys(p.tools); got != "find,read,subgraph" {
		t.Fatalf("tools = %q, want find,read,subgraph", got)
	}
	for name, r := range p.tools {
		if !r.atlas || r.writes {
			t.Errorf("tool %s: atlas=%v writes=%v, want true false", name, r.atlas, r.writes)
		}
	}
	if got := keys(p.exports); got != "subgraph" {
		t.Fatalf("exports = %q, want subgraph", got)
	}
	args := `{"seeds":["a"],"depth":2}`
	fromTool, err := p.call("subgraph", args)
	if err != nil {
		t.Fatal(err)
	}
	fromExport, err := p.callExport("subgraph", args)
	if err != nil {
		t.Fatal(err)
	}
	if fromExport != fromTool {
		t.Errorf("export = %s, tool = %s", fromExport, fromTool)
	}
}

func TestLocalHost(t *testing.T) {
	for host, want := range map[string]bool{
		"127.0.0.1:8733": true, "localhost:8733": true, "[::1]:8733": true, "[::1]": true,
		"evil.example:8733": false, "127.0.0.1.evil.example": false, "": false,
	} {
		if localHost(host) != want {
			t.Errorf("localHost(%q) is not %v", host, want)
		}
	}
}
