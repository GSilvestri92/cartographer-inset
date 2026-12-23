// The dev server frames plugin/page as the Atlas does (same sandbox, same
// messages) and answers its calls with plugin/server.star, reading the KB
// through "cartographer call". Local use only: go run . [-provider claude | -demo]
package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"flag"
	"io"
	"log"
	"net"
	"net/http"
	"os/exec"
	"strings"
	"sync"
	"time"
)

// pageCSP is the header Cartographer 0.33.0 sends with a plugin's page.
const pageCSP = "sandbox allow-scripts; default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
	"img-src 'self' data:; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'"

// bridge keeps one "cartographer call --batch" open.
type bridge struct {
	in  io.Writer
	out *bufio.Reader
}

func openBridge(provider string) (*bridge, error) {
	cmd := exec.Command("cartographer", "call", "--provider", provider, "--batch", "-")
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	return &bridge{in, bufio.NewReader(out)}, cmd.Start()
}

func (b *bridge) call(tool, args string) (string, error) {
	line, _ := json.Marshal(map[string]any{"tool": tool, "arguments": json.RawMessage(args)})
	if _, err := b.in.Write(append(line, '\n')); err != nil {
		return "", err
	}
	raw, err := b.out.ReadBytes('\n')
	if err != nil {
		return "", err
	}
	var a struct {
		OK    bool
		Text  string
		Error struct{ Message string }
	}
	if err := json.Unmarshal(raw, &a); err != nil {
		return "", err
	}
	if !a.OK {
		return "", errors.New(a.Error.Message)
	}
	return a.Text, nil
}

// localHost tells whether a Host header names this machine by address. A name
// other than localhost could be a foreign page's, pointed here by its DNS.
func localHost(host string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return host == "localhost" || net.ParseIP(strings.Trim(host, "[]")) != nil
}

func main() {
	addr := flag.String("addr", "127.0.0.1:8733", "listen address")
	provider := flag.String("provider", "claude", "provider of cartographer call")
	hub := flag.Int("hub", 8, "hub_degree")
	max := flag.Int("max", 100, "max_nodes")
	demo := flag.Bool("demo", false, "serve the made-up KB in demo.json instead of the real one")
	flag.Parse()

	var kb kbCall
	var err error
	if *demo {
		kb, err = demoKB("demo.json")
	} else {
		var b *bridge
		if b, err = openBridge(*provider); err == nil {
			kb = b.call
		}
	}
	if err != nil {
		log.Fatal(err)
	}
	var slot sync.Mutex // one plugin call at a time, as in Meridian

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, "host.html") })
	files := http.StripPrefix("/page/", http.FileServer(http.Dir("../plugin/page")))
	http.HandleFunc("/page/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Security-Policy", pageCSP)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		files.ServeHTTP(w, r)
	})
	http.HandleFunc("/call", func(w http.ResponseWriter, r *http.Request) {
		if !localHost(r.Host) {
			http.Error(w, "unknown host", http.StatusForbidden)
			return
		}
		// Only the host page may call: it sends JSON, which a foreign page cannot do unasked.
		if r.Method != http.MethodPost || r.Header.Get("Content-Type") != "application/json" {
			http.Error(w, "POST JSON only", http.StatusBadRequest)
			return
		}
		var in struct {
			Tool string
			Args json.RawMessage
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
			http.Error(w, err.Error(), http.StatusBadRequest)
			return
		}
		if len(in.Args) == 0 {
			in.Args = json.RawMessage("{}")
		}
		slot.Lock()
		defer slot.Unlock()
		start := time.Now()
		// Loaded at each call, so an edit of server.star needs no restart.
		p, err := loadPlugin("../plugin/server.star", map[string]int{"hub_degree": *hub, "max_nodes": *max}, kb)
		out := ""
		if err == nil {
			out, err = p.call(in.Tool, string(in.Args))
		}
		log.Printf("%s %s %v err=%v", in.Tool, in.Args, time.Since(start).Round(time.Millisecond), err)
		answer := map[string]any{"result": out}
		if err != nil {
			answer = map[string]any{"error": map[string]string{"message": err.Error()}}
		}
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(answer)
	})
	log.Printf("http://%s", *addr)
	log.Fatal(http.ListenAndServe(*addr, nil))
}
