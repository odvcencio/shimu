package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type ServerSpec struct {
	ID            string
	Label         string
	Kind          string // "binary", "node", "unmeasured"
	ArtifactPath  string // binary or script relative to root
	RuntimeNote   string
	UnmeasuredMsg string
}

type LatencyStats struct {
	Count int     `json:"count"`
	MinUS float64 `json:"min_us"`
	P50US float64 `json:"p50_us"`
	P95US float64 `json:"p95_us"`
	P99US float64 `json:"p99_us"`
	MaxUS float64 `json:"max_us"`
	AvgUS float64 `json:"avg_us"`
}

type EndpointResult struct {
	Path          string       `json:"path"`
	Workers       int          `json:"workers"`
	ReqsPerWorker int          `json:"reqs_per_worker"`
	Requested     int          `json:"requested"`
	Completed     int          `json:"completed"`
	Errors        int          `json:"errors"`
	PayloadMatch  bool         `json:"payload_match"`
	ElapsedMS     float64      `json:"elapsed_ms"`
	ReqPerSec     float64      `json:"req_per_sec"`
	Latency       LatencyStats `json:"latency"`
}

type ColdBurstResult struct {
	Path         string       `json:"path"`
	Connections  int          `json:"connections"`
	Completed    int          `json:"completed"`
	Errors       int          `json:"errors"`
	PayloadMatch bool         `json:"payload_match"`
	ElapsedMS    float64      `json:"elapsed_ms"`
	ReqPerSec    float64      `json:"req_per_sec"`
	Latency      LatencyStats `json:"latency"`
}

type ColdStartResult struct {
	Runs     int     `json:"runs"`
	MinUS    float64 `json:"min_us"`
	MedianUS float64 `json:"median_us"`
	MaxUS    float64 `json:"max_us"`
}

type ServerResult struct {
	ID             string          `json:"id"`
	Label          string          `json:"label"`
	Status         string          `json:"status"` // "ok", "failed", "unmeasured"
	Note           string          `json:"note,omitempty"`
	Error          string          `json:"error,omitempty"`
	ArtifactBytes  int64           `json:"artifact_bytes"`
	RuntimeBytes   int64           `json:"runtime_bytes,omitempty"`
	ColdStart      ColdStartResult `json:"cold_start"`
	RootKeepAlive  EndpointResult  `json:"root_keepalive"`
	JSONKeepAlive  EndpointResult  `json:"json_keepalive"`
	ColdBurst      ColdBurstResult `json:"cold_burst"`
	ByteExactAll   bool            `json:"byte_exact_all"`
	TotalErrorsAll int             `json:"total_errors_all"`
}

type HostInfo struct {
	OS      string `json:"os"`
	Arch    string `json:"arch"`
	NumCPU  int    `json:"num_cpu"`
	GoVer   string `json:"go_version"`
	KudaVer string `json:"kuda_version,omitempty"`
	RustVer string `json:"rust_version,omitempty"`
	NodeVer string `json:"node_version,omitempty"`
}

type Report struct {
	Timestamp     string         `json:"timestamp"`
	Quick         bool           `json:"quick"`
	ColdStartRuns int            `json:"cold_start_runs"`
	Workers       int            `json:"workers"`
	ReqsPerWorker int            `json:"reqs_per_worker"`
	WarmupReqs    int            `json:"warmup_reqs"`
	ColdBurstConn int            `json:"cold_burst_conns"`
	Host          HostInfo       `json:"host"`
	PayloadBytes  map[string]int `json:"payload_bytes"`
	Results       []ServerResult `json:"results"`
}

type Payloads struct {
	IndexHTML []byte
	APIJSON   []byte
	HealthTxt []byte
}

func loadPayloads(root string) (Payloads, error) {
	var p Payloads
	var err error
	if p.IndexHTML, err = os.ReadFile(filepath.Join(root, "payloads", "index.html")); err != nil {
		return p, err
	}
	if p.APIJSON, err = os.ReadFile(filepath.Join(root, "payloads", "api.json")); err != nil {
		return p, err
	}
	if p.HealthTxt, err = os.ReadFile(filepath.Join(root, "payloads", "health.txt")); err != nil {
		return p, err
	}
	return p, nil
}

func pickFreePort() (int, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer ln.Close()
	return ln.Addr().(*net.TCPAddr).Port, nil
}

func computeStats(samples []float64) LatencyStats {
	var st LatencyStats
	n := len(samples)
	if n == 0 {
		return st
	}
	cp := make([]float64, n)
	copy(cp, samples)
	slices.Sort(cp)
	var sum float64
	for _, v := range cp {
		sum += v
	}
	st.Count = n
	st.MinUS = cp[0]
	st.MaxUS = cp[n-1]
	st.AvgUS = sum / float64(n)
	st.P50US = percentile(cp, 50)
	st.P95US = percentile(cp, 95)
	st.P99US = percentile(cp, 99)
	return st
}

func percentile(sorted []float64, p int) float64 {
	if len(sorted) == 0 {
		return 0
	}
	idx := (p*len(sorted) + 99) / 100 - 1
	if idx < 0 {
		idx = 0
	}
	if idx >= len(sorted) {
		idx = len(sorted) - 1
	}
	return sorted[idx]
}

// readHTTPResponse reads one HTTP/1.1 response from br and validates status 200,
// Content-Type prefix, Content-Length, and exact body equality.
func readHTTPResponse(br *bufio.Reader, expectedCT string, expectedBody []byte) error {
	statusLine, err := br.ReadString('\n')
	if err != nil {
		return fmt.Errorf("read status: %w", err)
	}
	if !strings.HasPrefix(statusLine, "HTTP/1.1 200") {
		return fmt.Errorf("bad status: %q", strings.TrimSpace(statusLine))
	}

	contentLen := -1
	contentType := ""
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return fmt.Errorf("read header: %w", err)
		}
		trimmed := strings.TrimRight(line, "\r\n")
		if trimmed == "" {
			break
		}
		colon := strings.IndexByte(trimmed, ':')
		if colon <= 0 {
			continue
		}
		k := strings.ToLower(strings.TrimSpace(trimmed[:colon]))
		v := strings.TrimSpace(trimmed[colon+1:])
		switch k {
		case "content-length":
			n, err := strconv.Atoi(v)
			if err != nil || n < 0 {
				return fmt.Errorf("bad content-length: %q", v)
			}
			contentLen = n
		case "content-type":
			contentType = strings.ToLower(v)
		}
	}

	if contentLen < 0 {
		return fmt.Errorf("missing Content-Length")
	}
	if expectedCT != "" && !strings.HasPrefix(contentType, strings.ToLower(expectedCT)) {
		return fmt.Errorf("bad Content-Type: got %q want prefix %q", contentType, expectedCT)
	}
	body := make([]byte, contentLen)
	if _, err := io.ReadFull(br, body); err != nil {
		return fmt.Errorf("read body: %w", err)
	}
	if !bytes.Equal(body, expectedBody) {
		return fmt.Errorf("body mismatch: got %d bytes, want %d bytes", len(body), len(expectedBody))
	}
	return nil
}

func buildCommand(spec ServerSpec, root string, nodeBin string, port int) (*exec.Cmd, string, error) {
	fullPath := filepath.Join(root, spec.ArtifactPath)
	portStr := strconv.Itoa(port)
	switch spec.Kind {
	case "binary":
		return exec.Command(fullPath, "--port", portStr), fullPath, nil
	case "node":
		return exec.Command(nodeBin, fullPath, "--port", portStr), fullPath, nil
	default:
		return nil, "", fmt.Errorf("unsupported kind %q", spec.Kind)
	}
}

func waitReady(addr string, healthBody []byte, timeout time.Duration) error {
	deadline := time.Now().Add(timeout)
	req := []byte("GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")
	for time.Now().Before(deadline) {
		conn, err := net.DialTimeout("tcp", addr, 250*time.Millisecond)
		if err != nil {
			time.Sleep(150 * time.Microsecond)
			continue
		}
		_ = conn.SetDeadline(time.Now().Add(500 * time.Millisecond))
		if tcp, ok := conn.(*net.TCPConn); ok {
			_ = tcp.SetNoDelay(true)
		}
		if _, err := conn.Write(req); err != nil {
			conn.Close()
			time.Sleep(150 * time.Microsecond)
			continue
		}
		br := bufio.NewReaderSize(conn, 1024)
		err = readHTTPResponse(br, "text/plain", healthBody)
		conn.Close()
		if err == nil {
			return nil
		}
		time.Sleep(150 * time.Microsecond)
	}
	return fmt.Errorf("server did not become ready on %s within %s", addr, timeout)
}

func stopProcess(cmd *exec.Cmd) {
	if cmd == nil || cmd.Process == nil {
		return
	}
	_ = cmd.Process.Kill()
	_ = cmd.Wait()
}

func measureColdStart(spec ServerSpec, root, nodeBin string, healthBody []byte, runs int) (ColdStartResult, error) {
	samples := make([]float64, 0, runs)
	for i := 0; i < runs; i++ {
		port, err := pickFreePort()
		if err != nil {
			return ColdStartResult{}, err
		}
		addr := fmt.Sprintf("127.0.0.1:%d", port)
		cmd, _, err := buildCommand(spec, root, nodeBin, port)
		if err != nil {
			return ColdStartResult{}, err
		}
		cmd.Stdout = io.Discard
		cmd.Stderr = io.Discard

		t0 := time.Now()
		if err := cmd.Start(); err != nil {
			return ColdStartResult{}, fmt.Errorf("start failed: %w", err)
		}
		err = waitReady(addr, healthBody, 5*time.Second)
		elapsedUS := float64(time.Since(t0).Nanoseconds()) / 1000.0
		stopProcess(cmd)
		if err != nil {
			return ColdStartResult{}, err
		}
		samples = append(samples, elapsedUS)
	}
	slices.Sort(samples)
	return ColdStartResult{
		Runs:     len(samples),
		MinUS:    samples[0],
		MedianUS: samples[len(samples)/2],
		MaxUS:    samples[len(samples)-1],
	}, nil
}

func runWarmup(addr string, p Payloads, n int) error {
	if n <= 0 {
		return nil
	}
	conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
	if err != nil {
		return err
	}
	defer conn.Close()
	if tcp, ok := conn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	br := bufio.NewReaderSize(conn, 4096)
	reqRoot := []byte("GET / HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n")
	reqJSON := []byte("GET /api/json HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n")
	for i := 0; i < n; i++ {
		_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
		if _, err := conn.Write(reqRoot); err != nil {
			return fmt.Errorf("warmup /: %w", err)
		}
		if err := readHTTPResponse(br, "text/html", p.IndexHTML); err != nil {
			return fmt.Errorf("warmup /: %w", err)
		}
		if _, err := conn.Write(reqJSON); err != nil {
			return fmt.Errorf("warmup /api/json: %w", err)
		}
		if err := readHTTPResponse(br, "application/json", p.APIJSON); err != nil {
			return fmt.Errorf("warmup /api/json: %w", err)
		}
	}
	return nil
}

func runKeepAliveBench(addr, path, expectedCT string, expectedBody []byte, workers, reqsPerWorker int) EndpointResult {
	res := EndpointResult{
		Path:          path,
		Workers:       workers,
		ReqsPerWorker: reqsPerWorker,
		Requested:     workers * reqsPerWorker,
		PayloadMatch:  true,
	}

	reqKeep := []byte(fmt.Sprintf("GET %s HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n", path))
	reqClose := []byte(fmt.Sprintf("GET %s HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n", path))

	workerSamples := make([][]float64, workers)
	workerErrs := make([]int, workers)
	workerMismatch := make([]bool, workers)

	var wg sync.WaitGroup
	startGate := make(chan struct{})
	var firstErr atomic.Value

	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			samples := make([]float64, 0, reqsPerWorker)
			<-startGate
			conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
			if err != nil {
				workerErrs[id] = reqsPerWorker
				firstErr.CompareAndSwap(nil, fmt.Sprintf("worker %d dial: %v", id, err))
				return
			}
			defer conn.Close()
			if tcp, ok := conn.(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			br := bufio.NewReaderSize(conn, 4096)
			for i := 0; i < reqsPerWorker; i++ {
				req := reqKeep
				if i+1 == reqsPerWorker {
					req = reqClose
				}
				t0 := time.Now()
				_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
				if _, err := conn.Write(req); err != nil {
					workerErrs[id] = reqsPerWorker - len(samples)
					firstErr.CompareAndSwap(nil, fmt.Sprintf("worker %d write req %d: %v", id, i, err))
					break
				}
				if err := readHTTPResponse(br, expectedCT, expectedBody); err != nil {
					workerErrs[id] = reqsPerWorker - len(samples)
					if strings.Contains(err.Error(), "body mismatch") {
						workerMismatch[id] = true
					}
					firstErr.CompareAndSwap(nil, fmt.Sprintf("worker %d read req %d: %v", id, i, err))
					break
				}
				samples = append(samples, float64(time.Since(t0).Nanoseconds())/1000.0)
			}
			workerSamples[id] = samples
		}(w)
	}

	tStart := time.Now()
	close(startGate)
	wg.Wait()
	elapsed := time.Since(tStart)

	allSamples := make([]float64, 0, res.Requested)
	for w := 0; w < workers; w++ {
		allSamples = append(allSamples, workerSamples[w]...)
		res.Errors += workerErrs[w]
		if workerMismatch[w] {
			res.PayloadMatch = false
		}
	}
	res.Completed = len(allSamples)
	res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
	if elapsed > 0 {
		res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
	}
	res.Latency = computeStats(allSamples)
	if v := firstErr.Load(); v != nil {
		fmt.Fprintf(os.Stderr, "  [%s] error: %s\n", path, v.(string))
	}
	return res
}

func runColdBurst(addr string, healthBody []byte, conns int) ColdBurstResult {
	res := ColdBurstResult{
		Path:         "/health",
		Connections:  conns,
		PayloadMatch: true,
	}
	req := []byte("GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")

	samples := make([]float64, conns)
	errs := make([]int, conns)
	mismatches := make([]bool, conns)
	var firstErr atomic.Value

	var wg sync.WaitGroup
	startGate := make(chan struct{})
	for i := 0; i < conns; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			<-startGate
			t0 := time.Now()
			conn, err := net.DialTimeout("tcp", addr, 5*time.Second)
			if err != nil {
				errs[id] = 1
				firstErr.CompareAndSwap(nil, fmt.Sprintf("cold %d dial: %v", id, err))
				return
			}
			defer conn.Close()
			if tcp, ok := conn.(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
			if _, err := conn.Write(req); err != nil {
				errs[id] = 1
				firstErr.CompareAndSwap(nil, fmt.Sprintf("cold %d write: %v", id, err))
				return
			}
			br := bufio.NewReaderSize(conn, 1024)
			if err := readHTTPResponse(br, "text/plain", healthBody); err != nil {
				errs[id] = 1
				if strings.Contains(err.Error(), "body mismatch") {
					mismatches[id] = true
				}
				firstErr.CompareAndSwap(nil, fmt.Sprintf("cold %d read: %v", id, err))
				return
			}
			samples[id] = float64(time.Since(t0).Nanoseconds()) / 1000.0
		}(i)
	}

	tStart := time.Now()
	close(startGate)
	wg.Wait()
	elapsed := time.Since(tStart)

	okSamples := make([]float64, 0, conns)
	for i := 0; i < conns; i++ {
		if errs[i] > 0 {
			res.Errors += errs[i]
			if mismatches[i] {
				res.PayloadMatch = false
			}
		} else {
			okSamples = append(okSamples, samples[i])
		}
	}
	res.Completed = len(okSamples)
	res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
	if elapsed > 0 {
		res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
	}
	res.Latency = computeStats(okSamples)
	if v := firstErr.Load(); v != nil {
		fmt.Fprintf(os.Stderr, "  [cold /health] error: %s\n", v.(string))
	}
	return res
}

func runServerBench(spec ServerSpec, root, nodeBin string, p Payloads, coldRuns, workers, reqsPerWorker, warmupReqs, coldBurst int) ServerResult {
	sr := ServerResult{
		ID:    spec.ID,
		Label: spec.Label,
		Note:  spec.RuntimeNote,
	}
	if spec.Kind == "unmeasured" {
		sr.Status = "unmeasured"
		sr.Note = spec.UnmeasuredMsg
		return sr
	}

	fullPath := filepath.Join(root, spec.ArtifactPath)
	fi, err := os.Stat(fullPath)
	if err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("artifact missing: %s (%v)", fullPath, err)
		return sr
	}
	sr.ArtifactBytes = fi.Size()

	if spec.Kind == "node" {
		if nodeBin == "" {
			sr.Status = "unmeasured"
			sr.Note = "node not installed on host (unmeasured)"
			return sr
		}
		if nfi, err := os.Stat(nodeBin); err == nil {
			sr.RuntimeBytes = nfi.Size()
		}
	}

	cs, err := measureColdStart(spec, root, nodeBin, p.HealthTxt, coldRuns)
	if err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("cold start: %v", err)
		return sr
	}
	sr.ColdStart = cs

	port, err := pickFreePort()
	if err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("pick port: %v", err)
		return sr
	}
	addr := fmt.Sprintf("127.0.0.1:%d", port)
	cmd, _, err := buildCommand(spec, root, nodeBin, port)
	if err != nil {
		sr.Status = "failed"
		sr.Error = err.Error()
		return sr
	}
	cmd.Stdout = io.Discard
	cmd.Stderr = io.Discard
	if err := cmd.Start(); err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("start: %v", err)
		return sr
	}
	defer stopProcess(cmd)

	if err := waitReady(addr, p.HealthTxt, 5*time.Second); err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("ready: %v", err)
		return sr
	}
	if err := runWarmup(addr, p, warmupReqs); err != nil {
		sr.Status = "failed"
		sr.Error = err.Error()
		return sr
	}

	sr.RootKeepAlive = runKeepAliveBench(addr, "/", "text/html", p.IndexHTML, workers, reqsPerWorker)
	sr.JSONKeepAlive = runKeepAliveBench(addr, "/api/json", "application/json", p.APIJSON, workers, reqsPerWorker)
	sr.ColdBurst = runColdBurst(addr, p.HealthTxt, coldBurst)

	sr.TotalErrorsAll = sr.RootKeepAlive.Errors + sr.JSONKeepAlive.Errors + sr.ColdBurst.Errors
	sr.ByteExactAll = sr.RootKeepAlive.PayloadMatch && sr.JSONKeepAlive.PayloadMatch && sr.ColdBurst.PayloadMatch && sr.TotalErrorsAll == 0
	if sr.TotalErrorsAll == 0 && sr.ByteExactAll {
		sr.Status = "ok"
	} else {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("errors=%d byte_exact=%v", sr.TotalErrorsAll, sr.ByteExactAll)
	}
	return sr
}

func cmdOutput(name string, args ...string) string {
	out, err := exec.Command(name, args...).Output()
	if err != nil {
		return ""
	}
	return strings.TrimSpace(strings.Split(string(out), "\n")[0])
}

func fmtBytes(n int64) string {
	if n >= 1024*1024 {
		return fmt.Sprintf("%.2f MiB", float64(n)/(1024*1024))
	}
	if n >= 1024 {
		return fmt.Sprintf("%.1f KiB", float64(n)/1024)
	}
	return fmt.Sprintf("%d B", n)
}

func formatMarkdown(rep Report) string {
	var b strings.Builder
	mode := "full"
	if rep.Quick {
		mode = "quick"
	}
	fmt.Fprintf(&b, "### Cross-Framework HTTP/1.1 Loopback Scoreboard (%s)\n\n", mode)
	fmt.Fprintf(&b, "- **Host**: %s/%s, %d CPUs\n", rep.Host.OS, rep.Host.Arch, rep.Host.NumCPU)
	fmt.Fprintf(&b, "- **Toolchains**: %s", rep.Host.GoVer)
	if rep.Host.KudaVer != "" {
		fmt.Fprintf(&b, " | %s", rep.Host.KudaVer)
	}
	if rep.Host.RustVer != "" {
		fmt.Fprintf(&b, " | %s", rep.Host.RustVer)
	}
	if rep.Host.NodeVer != "" {
		fmt.Fprintf(&b, " | Node %s", rep.Host.NodeVer)
	}
	b.WriteString("\n")
	fmt.Fprintf(&b, "- **Payloads**: `/` = %d B (`text/html`), `/api/json` = %d B (`application/json`), `/health` = %d B (`text/plain`)\n",
		rep.PayloadBytes["/"], rep.PayloadBytes["/api/json"], rep.PayloadBytes["/health"])
	fmt.Fprintf(&b, "- **Workload**: %d cold starts (median) | keep-alive %dw x %d reqs (%d total/endpoint) | cold burst %d conns\n\n",
		rep.ColdStartRuns, rep.Workers, rep.ReqsPerWorker, rep.Workers*rep.ReqsPerWorker, rep.ColdBurstConn)

	fmt.Fprintf(&b, "| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50 / p95 / p99 µs) | `/api/json` req/s (p50 / p95 / p99 µs) | Cold %d req/s (p99 µs) | Errors | Exact |\n", rep.ColdBurstConn)
	b.WriteString("| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |\n")
	for _, r := range rep.Results {
		if r.Status == "unmeasured" {
			fmt.Fprintf(&b, "| %s | — | — | %s | — | — | — | — |\n", r.Label, r.Note)
			continue
		}
		if r.Status != "ok" && r.RootKeepAlive.Completed == 0 {
			fmt.Fprintf(&b, "| %s | %s | — | failed: %s | — | — | %d | no |\n", r.Label, fmtBytes(r.ArtifactBytes), r.Error, r.TotalErrorsAll)
			continue
		}
		disk := fmtBytes(r.ArtifactBytes)
		if r.RuntimeBytes > 0 {
			disk = fmt.Sprintf("%s (+%s runtime)", fmtBytes(r.ArtifactBytes), fmtBytes(r.RuntimeBytes))
		}
		exact := "yes"
		if !r.ByteExactAll {
			exact = "no"
		}
		fmt.Fprintf(&b, "| %s | %s | %.0f µs | %.0f (%.0f / %.0f / %.0f) | %.0f (%.0f / %.0f / %.0f) | %.0f (%.0f) | %d | %s |\n",
			r.Label,
			disk,
			r.ColdStart.MedianUS,
			r.RootKeepAlive.ReqPerSec, r.RootKeepAlive.Latency.P50US, r.RootKeepAlive.Latency.P95US, r.RootKeepAlive.Latency.P99US,
			r.JSONKeepAlive.ReqPerSec, r.JSONKeepAlive.Latency.P50US, r.JSONKeepAlive.Latency.P95US, r.JSONKeepAlive.Latency.P99US,
			r.ColdBurst.ReqPerSec, r.ColdBurst.Latency.P99US,
			r.TotalErrorsAll,
			exact,
		)
	}
	return b.String()
}

func main() {
	rootFlag := flag.String("root", ".", "path to bench/compete/cross directory")
	quickFlag := flag.Bool("quick", false, "run quick smoke benchmark")
	jsonFlag := flag.Bool("json", false, "emit JSON report")
	flag.Parse()

	root, err := filepath.Abs(*rootFlag)
	if err != nil {
		fmt.Fprintf(os.Stderr, "crossbench: bad root: %v\n", err)
		os.Exit(2)
	}
	payloads, err := loadPayloads(root)
	if err != nil {
		fmt.Fprintf(os.Stderr, "crossbench: load payloads: %v\n", err)
		os.Exit(2)
	}

	coldRuns := 5
	workers := 8
	reqsPerWorker := 2000
	warmupReqs := 200
	coldBurst := 128
	if *quickFlag {
		coldRuns = 2
		workers = 4
		reqsPerWorker = 100
		warmupReqs = 32
		coldBurst = 32
	}

	nodeBin, _ := exec.LookPath("node")
	kudaBin := os.Getenv("KUDA_BIN")
	if kudaBin == "" {
		kudaBin, _ = exec.LookPath("kuda")
	}
	kudaVer := ""
	if kudaBin != "" {
		kudaVer = cmdOutput(kudaBin, "version")
	}

	specs := []ServerSpec{
		{
			ID:           "shimu",
			Label:        "Shimu (`shimu.net.server` + `std.http`)",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "shimu_srv"),
		},
		{
			ID:           "rust_axum",
			Label:        "Rust Axum (`axum 0.8` + `tokio`)",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "rust_axum"),
		},
		{
			ID:           "go_http",
			Label:        "Go `net/http`",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "go_http"),
		},
		{
			ID:           "node_http",
			Label:        "Node v26 `node:http`",
			Kind:         "node",
			ArtifactPath: filepath.Join("servers", "node_ssr", "server.mjs"),
		},
		{
			ID:            "phoenix_liveview",
			Label:         "Phoenix LiveView",
			Kind:          "unmeasured",
			UnmeasuredMsg: "not installed on host (unmeasured)",
		},
	}

	rep := Report{
		Timestamp:     time.Now().UTC().Format(time.RFC3339),
		Quick:         *quickFlag,
		ColdStartRuns: coldRuns,
		Workers:       workers,
		ReqsPerWorker: reqsPerWorker,
		WarmupReqs:    warmupReqs,
		ColdBurstConn: coldBurst,
		Host: HostInfo{
			OS:      runtime.GOOS,
			Arch:    runtime.GOARCH,
			NumCPU:  runtime.NumCPU(),
			GoVer:   runtime.Version(),
			KudaVer: kudaVer,
			RustVer: cmdOutput("rustc", "--version"),
			NodeVer: cmdOutput("node", "--version"),
		},
		PayloadBytes: map[string]int{
			"/":         len(payloads.IndexHTML),
			"/api/json": len(payloads.APIJSON),
			"/health":   len(payloads.HealthTxt),
		},
	}

	anyFailed := false
	for _, spec := range specs {
		if !*jsonFlag && spec.Kind != "unmeasured" {
			fmt.Fprintf(os.Stderr, "benchmarking %s...\n", spec.ID)
		}
		res := runServerBench(spec, root, nodeBin, payloads, coldRuns, workers, reqsPerWorker, warmupReqs, coldBurst)
		if res.Status == "failed" {
			anyFailed = true
		}
		rep.Results = append(rep.Results, res)
	}

	if *jsonFlag {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		if err := enc.Encode(rep); err != nil {
			fmt.Fprintf(os.Stderr, "crossbench: encode json: %v\n", err)
			os.Exit(2)
		}
	} else {
		fmt.Print(formatMarkdown(rep))
	}
	if anyFailed {
		os.Exit(1)
	}
}
