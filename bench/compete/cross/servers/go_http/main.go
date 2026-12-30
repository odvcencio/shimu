package main

import (
	"fmt"
	"net"
	"net/http"
	"os"
	"strconv"
)

var (
	indexHTML = []byte("<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>Shimu Cross-Framework Loopback Benchmark</title>\n</head>\n<body>\n<header><h1>Cross-Framework Benchmark</h1></header>\n<main>\n<p>Identical HTTP/1.1 loopback payload served byte-for-byte across native runtimes.</p>\n<ul>\n<li>Item 1: alpha (active)</li>\n<li>Item 2: beta (active)</li>\n<li>Item 3: gamma (idle)</li>\n</ul>\n</main>\n<footer><span>v1.0</span></footer>\n</body>\n</html>\n")
	apiJSON   = []byte(`{"service":"shimu-cross-bench","status":"ok","items":[{"id":1,"name":"alpha","active":true},{"id":2,"name":"beta","active":true},{"id":3,"name":"gamma","active":false}],"version":"1.0"}`)
	healthTxt = []byte("ok\n")

	indexLen  = strconv.Itoa(len(indexHTML))
	apiLen    = strconv.Itoa(len(apiJSON))
	healthLen = strconv.Itoa(len(healthTxt))
)

func resolvePort() string {
	for i := 1; i < len(os.Args); i++ {
		if os.Args[i] == "--port" && i+1 < len(os.Args) {
			return os.Args[i+1]
		}
		if len(os.Args[i]) > 0 && os.Args[i][0] >= '0' && os.Args[i][0] <= '9' {
			return os.Args[i]
		}
	}
	if p := os.Getenv("PORT"); p != "" {
		return p
	}
	return "8080"
}

func main() {
	port := resolvePort()
	mux := http.NewServeMux()
	mux.HandleFunc("GET /", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Content-Length", indexLen)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(indexHTML)
	})
	mux.HandleFunc("GET /api/json", func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Type", "application/json")
		h.Set("Content-Length", apiLen)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(apiJSON)
	})
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Type", "text/plain; charset=utf-8")
		h.Set("Content-Length", healthLen)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(healthTxt)
	})

	ln, err := net.Listen("tcp", "127.0.0.1:"+port)
	if err != nil {
		fmt.Fprintf(os.Stderr, "go_http: %v\n", err)
		os.Exit(1)
	}
	fmt.Printf("READY %d\n", ln.Addr().(*net.TCPAddr).Port)
	srv := &http.Server{
		Handler: mux,
	}
	if err := srv.Serve(ln); err != nil {
		fmt.Fprintf(os.Stderr, "go_http: %v\n", err)
		os.Exit(1)
	}
}
