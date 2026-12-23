package main

import (
	"encoding/json"
	"fmt"
	"os"
	"regexp"
	"sort"
	"strings"
)

type demoConcept struct{ ID, Title, Type, Status, Body string }

var wikiLink = regexp.MustCompile(`\[\[([^\]|#]+)`)

// demoKB serves the made-up KB in a JSON file. Its links are the [[wiki links]] of the bodies.
func demoKB(path string) (kbCall, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var concepts []demoConcept
	if err := json.Unmarshal(raw, &concepts); err != nil {
		return nil, err
	}
	byID := map[string]demoConcept{}
	near := map[string]map[string]bool{}
	for _, c := range concepts {
		byID[c.ID] = c
		near[c.ID] = map[string]bool{}
	}
	for _, c := range concepts {
		for _, m := range wikiLink.FindAllStringSubmatch(c.Body, -1) {
			if near[m[1]] == nil {
				return nil, fmt.Errorf("%s: %s links to %s, which does not exist", path, c.ID, m[1])
			}
			near[c.ID][m[1]] = true
			near[m[1]][c.ID] = true
		}
	}
	about := func(c demoConcept) map[string]any {
		return map[string]any{"id": c.ID, "title": c.Title, "type": c.Type, "status": c.Status}
	}
	return func(tool, args string) (string, error) {
		var in struct{ ID, Query string }
		if err := json.Unmarshal([]byte(args), &in); err != nil {
			return "", err
		}
		out := map[string]any{}
		list := []map[string]any{}
		switch tool {
		case "concept_list":
			for _, c := range concepts {
				list = append(list, about(c))
			}
			out["results"] = list
		case "search": // titles first, then bodies
			query := strings.ToLower(in.Query)
			inTitle := func(c demoConcept) bool { return strings.Contains(strings.ToLower(c.Title), query) }
			for _, c := range concepts {
				if inTitle(c) {
					list = append(list, about(c))
				}
			}
			for _, c := range concepts {
				if !inTitle(c) && strings.Contains(strings.ToLower(c.Body), query) {
					list = append(list, about(c))
				}
			}
			out["results"] = list
		case "graph_neighbors":
			for id := range near[in.ID] {
				list = append(list, map[string]any{"id": id, "distance": 1})
			}
			sort.Slice(list, func(i, j int) bool { return list[i]["id"].(string) < list[j]["id"].(string) })
			out["neighbors"] = list
		case "concept_read":
			c, ok := byID[in.ID]
			if !ok {
				return "", fmt.Errorf("concept not found: %s", in.ID)
			}
			out = map[string]any{"id": c.ID, "frontmatter": about(c), "body": c.Body}
		default:
			return "", fmt.Errorf("unexpected tool %s", tool)
		}
		b, err := json.Marshal(out)
		return string(b), err
	}, nil
}
