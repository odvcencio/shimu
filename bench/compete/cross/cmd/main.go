package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

const (
	maxStderrBytes = 4096
	readyTimeout   = 5 * time.Second
)

type ServerSpec struct {
	ID           string
	Label        string
	Kind         string // "binary", "node", "unmeasured"
	ArtifactPath string // binary or script relative to root
	Note         string
}

type BuildManifest struct {
	BuiltAt         string `json:"built_at"`
	KudaBin         string `json:"kuda_bin"`
	KudaVersion     string `json:"kuda_version"`
	ShimuIOMode     string `json:"shimu_io_mode,omitempty"`
	ShimuBuildFlags string `json:"shimu_build_flags,omitempty"`
	GoBin           string `json:"go_bin"`
	GoVersion       string `json:"go_version"`
	RustcVersion    string `json:"rustc_version"`
	NodeBin         string `json:"node_bin"`
	NodeVersion     string `json:"node_version"`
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
	Attempted     int          `json:"attempted"`
	Completed     int          `json:"completed"`
	Failed        int          `json:"failed"`
	Skipped       int          `json:"skipped"`
	HeaderBytes   int          `json:"header_bytes"`
	CloseHdrBytes int          `json:"close_header_bytes,omitempty"`
	PayloadMatch  bool         `json:"payload_match"`
	Complete      bool         `json:"complete"`
	ElapsedMS     float64      `json:"elapsed_ms"`
	ReqPerSec     float64      `json:"req_per_sec"`
	Latency       LatencyStats `json:"latency"`
	FirstError    string       `json:"first_error,omitempty"`
	ChildError    string       `json:"child_error,omitempty"`
}

type ColdBurstResult struct {
	Path            string       `json:"path"`
	Connections     int          `json:"connections"`
	Rounds          int          `json:"rounds"`
	Attempted       int          `json:"attempted"`
	Completed       int          `json:"completed"`
	Failed          int          `json:"failed"`
	Skipped         int          `json:"skipped"`
	HeaderBytes     int          `json:"header_bytes"`
	LaunchSkewMaxUS float64      `json:"launch_skew_max_us"`
	MedianSkewUS    float64      `json:"median_skew_us"`
	MedianP99US     float64      `json:"median_p99_us"`
	MinReqPerSec    float64      `json:"min_req_per_sec"`
	MaxReqPerSec    float64      `json:"max_req_per_sec"`
	PayloadMatch    bool         `json:"payload_match"`
	Complete        bool         `json:"complete"`
	ElapsedMS       float64      `json:"elapsed_ms"`
	ReqPerSec       float64      `json:"req_per_sec"`
	Latency         LatencyStats `json:"latency"`
	FirstError      string       `json:"first_error,omitempty"`
	ChildError      string       `json:"child_error,omitempty"`
}

type ColdStartResult struct {
	Runs     int     `json:"runs"`
	MinUS    float64 `json:"min_us"`
	MedianUS float64 `json:"median_us"`
	MaxUS    float64 `json:"max_us"`
}

type ServerResult struct {
	ID              string          `json:"id"`
	Label           string          `json:"label"`
	Status          string          `json:"status"` // "ok", "failed", "unmeasured"
	Note            string          `json:"note,omitempty"`
	Error           string          `json:"error,omitempty"`
	ArtifactBytes   int64           `json:"artifact_bytes"`
	RuntimeBytes    int64           `json:"runtime_bytes,omitempty"`
	CloseProbeOK    bool            `json:"close_probe_ok"`
	ColdStart       ColdStartResult `json:"cold_start"`
	RootKeepAlive   EndpointResult  `json:"root_keepalive"`
	JSONKeepAlive   EndpointResult  `json:"json_keepalive"`
	ColdBurst       ColdBurstResult `json:"cold_burst"`
	ByteExactAll    bool            `json:"byte_exact_all"`
	TotalAttempted  int             `json:"total_attempted"`
	TotalCompleted  int             `json:"total_completed"`
	TotalFailed     int             `json:"total_failed"`
	TotalSkipped    int             `json:"total_skipped"`
	ChildError      string          `json:"child_error,omitempty"`
	MeasurementsOK  bool            `json:"measurements_ok"`
}

type HostInfo struct {
	OS              string `json:"os"`
	Arch            string `json:"arch"`
	NumCPU          int    `json:"num_cpu"`
	GoVer           string `json:"go_version"`
	KudaVer         string `json:"kuda_version,omitempty"`
	ShimuIOMode     string `json:"shimu_io_mode,omitempty"`
	ShimuBuildFlags string `json:"shimu_build_flags,omitempty"`
	RustVer         string `json:"rust_version,omitempty"`
	NodeVer         string `json:"node_version,omitempty"`
	ManifestFound   bool   `json:"manifest_found"`
}

type Report struct {
	Timestamp      string         `json:"timestamp"`
	Quick          bool           `json:"quick"`
	MinimalHeaders bool           `json:"minimal_headers,omitempty"`
	ShimuWorkers   int            `json:"shimu_workers,omitempty"`
	ColdStartRuns  int            `json:"cold_start_runs"`
	Workers        int            `json:"workers"`
	ReqsPerWorker  int            `json:"reqs_per_worker"`
	WarmupReqs     int            `json:"warmup_reqs"`
	ColdBurstConn  int            `json:"cold_burst_conns"`
	ColdBurstRuns  int            `json:"cold_burst_runs"`
	Host           HostInfo       `json:"host"`
	PayloadBytes   map[string]int `json:"payload_bytes"`
	Results        []ServerResult `json:"results"`
}

type CombinedReport struct {
	HTTP     Report         `json:"http"`
	WsFanout WsFanoutReport `json:"ws_fanout"`
	TLS      TlsReport      `json:"tls"`
}

type Payloads struct {
	IndexHTML []byte
	APIJSON   []byte
	HealthTxt []byte
}

type limitedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
	max int
}

func (l *limitedBuffer) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	rem := l.max - l.buf.Len()
	if rem > 0 {
		if len(p) > rem {
			l.buf.Write(p[:rem])
		} else {
			l.buf.Write(p)
		}
	}
	return len(p), nil
}

func (l *limitedBuffer) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return strings.TrimSpace(l.buf.String())
}

type runningServer struct {
	cmd      *exec.Cmd
	port     int
	addr     string
	stderr   *limitedBuffer
	exitCh   chan error
	exitMu   sync.Mutex
	exitErr  error
	exited   atomic.Bool
	stopOnce sync.Once
}

func (rs *runningServer) Stop() {
	rs.stopOnce.Do(func() {
		if rs.cmd != nil && rs.cmd.Process != nil {
			_ = rs.cmd.Process.Kill()
		}
		<-rs.exitCh
	})
}

func (rs *runningServer) CheckAlive() error {
	if !rs.exited.Load() {
		return nil
	}
	rs.exitMu.Lock()
	cause := rs.exitErr
	rs.exitMu.Unlock()
	msg := rs.stderr.String()
	if cause != nil && msg != "" {
		return fmt.Errorf("server exited unexpectedly (%v; stderr: %s)", cause, msg)
	}
	if cause != nil {
		return fmt.Errorf("server exited unexpectedly (%v)", cause)
	}
	if msg != "" {
		return fmt.Errorf("server exited unexpectedly (stderr: %s)", msg)
	}
	return fmt.Errorf("server exited unexpectedly")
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

func loadBuildManifest(root string) (BuildManifest, bool) {
	var m BuildManifest
	data, err := os.ReadFile(filepath.Join(root, "bin", "build-manifest.json"))
	if err != nil {
		return m, false
	}
	if err := json.Unmarshal(data, &m); err != nil {
		return m, false
	}
	return m, true
}

func median(sorted []float64) float64 {
	n := len(sorted)
	if n == 0 {
		return 0
	}
	if n%2 == 1 {
		return sorted[n/2]
	}
	return (sorted[n/2-1] + sorted[n/2]) / 2.0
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

func parseMediaType(raw string) (string, map[string]string, error) {
	parts := strings.Split(raw, ";")
	media := strings.ToLower(strings.TrimSpace(parts[0]))
	if media == "" || !strings.Contains(media, "/") {
		return "", nil, fmt.Errorf("invalid media type %q", raw)
	}
	params := make(map[string]string, len(parts)-1)
	for _, p := range parts[1:] {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		eq := strings.IndexByte(p, '=')
		if eq <= 0 {
			return "", nil, fmt.Errorf("invalid media parameter %q in %q", p, raw)
		}
		k := strings.ToLower(strings.TrimSpace(p[:eq]))
		vRaw := strings.TrimSpace(p[eq+1:])
		if strings.HasPrefix(vRaw, `"`) {
			if len(vRaw) < 2 || !strings.HasSuffix(vRaw, `"`) {
				return "", nil, fmt.Errorf("unterminated quoted media parameter %q in %q", p, raw)
			}
			vRaw = vRaw[1 : len(vRaw)-1]
		} else if strings.Contains(vRaw, `"`) {
			return "", nil, fmt.Errorf("invalid quote in media parameter %q in %q", p, raw)
		}
		v := strings.ToLower(vRaw)
		if _, dup := params[k]; dup {
			return "", nil, fmt.Errorf("duplicate media parameter %q in %q", k, raw)
		}
		params[k] = v
	}
	return media, params, nil
}

func validateContentType(gotRaw, wantRaw string) error {
	wantMedia, wantParams, err := parseMediaType(wantRaw)
	if err != nil {
		return err
	}
	gotMedia, gotParams, err := parseMediaType(gotRaw)
	if err != nil {
		return fmt.Errorf("bad Content-Type: %w", err)
	}
	if gotMedia != wantMedia {
		return fmt.Errorf("bad Content-Type media: got %q want %q", gotMedia, wantMedia)
	}
	for k, wv := range wantParams {
		gv, ok := gotParams[k]
		if !ok || gv != wv {
			return fmt.Errorf("bad Content-Type %s: got %q want %q", k, gv, wv)
		}
	}
	for k, gv := range gotParams {
		if _, ok := wantParams[k]; !ok {
			// Allow charset=utf-8 only when not explicitly forbidden; reject other mismatches.
			if k == "charset" && gv != "utf-8" {
				return fmt.Errorf("bad Content-Type charset: got %q", gv)
			}
		}
	}
	return nil
}

// readHTTPResponse strictly parses one HTTP/1.1 200 response with exact framing,
// rejects Transfer-Encoding and duplicate Content-Length / Content-Type headers,
// checks expected length before allocating the body buffer, and returns the exact
// header byte count (including status line and terminating CRLF).
func readHTTPResponse(br *bufio.Reader, expectedCT string, expectedBody []byte) (int, error) {
	statusLine, err := br.ReadString('\n')
	if err != nil {
		return 0, fmt.Errorf("read status: %w", err)
	}
	if !strings.HasSuffix(statusLine, "\r\n") {
		return 0, fmt.Errorf("status line missing CRLF: %q", statusLine)
	}
	hdrBytes := len(statusLine)
	trimmedStatus := strings.TrimSuffix(statusLine, "\r\n")
	if trimmedStatus != "HTTP/1.1 200" && !strings.HasPrefix(trimmedStatus, "HTTP/1.1 200 ") {
		return 0, fmt.Errorf("bad status: %q", trimmedStatus)
	}

	seenCL := false
	seenCT := false
	contentLen := -1
	contentType := ""

	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return 0, fmt.Errorf("read header: %w", err)
		}
		if !strings.HasSuffix(line, "\r\n") {
			return 0, fmt.Errorf("header line missing CRLF: %q", line)
		}
		hdrBytes += len(line)
		trimmed := strings.TrimSuffix(line, "\r\n")
		if trimmed == "" {
			break
		}
		colon := strings.IndexByte(trimmed, ':')
		if colon <= 0 {
			return 0, fmt.Errorf("malformed header line: %q", trimmed)
		}
		rawName := trimmed[:colon]
		if strings.ContainsAny(rawName, " \t") {
			return 0, fmt.Errorf("whitespace in header name: %q", rawName)
		}
		k := strings.ToLower(rawName)
		v := strings.Trim(trimmed[colon+1:], " \t")
		switch k {
		case "transfer-encoding":
			return 0, fmt.Errorf("unexpected Transfer-Encoding: %q", v)
		case "content-length":
			if seenCL {
				return 0, fmt.Errorf("duplicate Content-Length header")
			}
			seenCL = true
			if v == "" {
				return 0, fmt.Errorf("empty Content-Length")
			}
			for i := 0; i < len(v); i++ {
				if v[i] < '0' || v[i] > '9' {
					return 0, fmt.Errorf("bad Content-Length: %q", v)
				}
			}
			n, err := strconv.Atoi(v)
			if err != nil || n < 0 {
				return 0, fmt.Errorf("bad Content-Length: %q", v)
			}
			contentLen = n
		case "content-type":
			if seenCT {
				return 0, fmt.Errorf("duplicate Content-Type header")
			}
			seenCT = true
			contentType = v
		}
	}

	if !seenCL {
		return 0, fmt.Errorf("missing Content-Length")
	}
	if expectedCT != "" {
		if !seenCT {
			return 0, fmt.Errorf("missing Content-Type")
		}
		if err := validateContentType(contentType, expectedCT); err != nil {
			return 0, err
		}
	}
	if contentLen != len(expectedBody) {
		return 0, fmt.Errorf("body length mismatch: got %d bytes, want %d bytes", contentLen, len(expectedBody))
	}
	body := make([]byte, len(expectedBody))
	if _, err := io.ReadFull(br, body); err != nil {
		return 0, fmt.Errorf("read body: %w", err)
	}
	if !bytes.Equal(body, expectedBody) {
		return 0, fmt.Errorf("body mismatch: content differs from canonical %d-byte payload", len(expectedBody))
	}
	return hdrBytes, nil
}

func parseReadyLine(line string) (int, error) {
	trimmed := strings.TrimSpace(line)
	if !strings.HasPrefix(trimmed, "READY ") {
		return 0, fmt.Errorf("unexpected startup line: %q", trimmed)
	}
	portStr := strings.TrimSpace(strings.TrimPrefix(trimmed, "READY "))
	p, err := strconv.Atoi(portStr)
	if err != nil || p < 1 || p > 65535 {
		return 0, fmt.Errorf("invalid READY port %q", portStr)
	}
	return p, nil
}

func stdoutErrWriter() io.Writer {
	return os.Stderr
}

func buildCommand(ctx context.Context, spec ServerSpec, root, nodeBin string, extraArgs ...string) (*exec.Cmd, error) {
	fullPath := filepath.Join(root, spec.ArtifactPath)
	args := make([]string, 0, 2+len(extraArgs))
	args = append(args, "--port", "0")
	args = append(args, extraArgs...)
	switch spec.Kind {
	case "binary":
		return exec.CommandContext(ctx, fullPath, args...), nil
	case "node":
		nodeArgs := make([]string, 0, 1+len(args))
		nodeArgs = append(nodeArgs, fullPath)
		nodeArgs = append(nodeArgs, args...)
		return exec.CommandContext(ctx, nodeBin, nodeArgs...), nil
	default:
		return nil, fmt.Errorf("unsupported kind %q", spec.Kind)
	}
}

func startServer(ctx context.Context, spec ServerSpec, root, nodeBin string, deadline time.Time, extraArgs ...string) (*runningServer, error) {
	cmd, err := buildCommand(ctx, spec, root, nodeBin, extraArgs...)
	if err != nil {
		return nil, err
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("stdout pipe: %w", err)
	}
	stderrBuf := &limitedBuffer{max: maxStderrBytes}
	cmd.Stderr = stderrBuf

	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("start failed: %w", err)
	}

	rs := &runningServer{
		cmd:    cmd,
		stderr: stderrBuf,
		exitCh: make(chan error, 1),
	}
	go func() {
		err := cmd.Wait()
		rs.exitMu.Lock()
		rs.exitErr = err
		rs.exitMu.Unlock()
		rs.exited.Store(true)
		rs.exitCh <- err
	}()

	type readyRes struct {
		port int
		err  error
	}
	readyCh := make(chan readyRes, 1)
	go func() {
		br := bufio.NewReaderSize(stdout, 256)
		line, err := br.ReadString('\n')
		if err != nil {
			readyCh <- readyRes{err: fmt.Errorf("read READY: %w", err)}
			return
		}
		p, err := parseReadyLine(line)
		readyCh <- readyRes{port: p, err: err}
	}()

	waitDur := time.Until(deadline)
	if waitDur <= 0 {
		rs.Stop()
		return nil, fmt.Errorf("deadline exceeded before READY")
	}
	timer := time.NewTimer(waitDur)
	defer timer.Stop()

	select {
	case rr := <-readyCh:
		if rr.err != nil {
			rs.Stop()
			rs.exitMu.Lock()
			cause := rs.exitErr
			rs.exitMu.Unlock()
			s := rs.stderr.String()
			switch {
			case cause != nil && s != "":
				return nil, fmt.Errorf("%w (%v; stderr: %s)", rr.err, cause, s)
			case cause != nil:
				return nil, fmt.Errorf("%w (%v)", rr.err, cause)
			case s != "":
				return nil, fmt.Errorf("%w (stderr: %s)", rr.err, s)
			default:
				return nil, rr.err
			}
		}
		rs.port = rr.port
		rs.addr = fmt.Sprintf("127.0.0.1:%d", rr.port)
		return rs, nil
	case err := <-rs.exitCh:
		rs.exited.Store(true)
		if s := rs.stderr.String(); s != "" {
			return nil, fmt.Errorf("server exited before READY: %v (stderr: %s)", err, s)
		}
		return nil, fmt.Errorf("server exited before READY: %v", err)
	case <-ctx.Done():
		rs.Stop()
		return nil, ctx.Err()
	case <-timer.C:
		rs.Stop()
		if s := rs.stderr.String(); s != "" {
			return nil, fmt.Errorf("timed out waiting for READY (stderr: %s)", s)
		}
		return nil, fmt.Errorf("timed out waiting for READY")
	}
}

func checkHealthOnce(rs *runningServer, healthBody []byte, deadline time.Time) (int, error) {
	if err := rs.CheckAlive(); err != nil {
		return 0, err
	}
	rem := time.Until(deadline)
	if rem <= 0 {
		return 0, fmt.Errorf("deadline exceeded before /health check")
	}
	conn, err := net.DialTimeout("tcp", rs.addr, rem)
	if err != nil {
		return 0, fmt.Errorf("dial %s: %w", rs.addr, err)
	}
	defer conn.Close()
	if tcp, ok := conn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	_ = conn.SetDeadline(deadline)
	req := []byte("GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")
	if _, err := conn.Write(req); err != nil {
		return 0, fmt.Errorf("write /health: %w", err)
	}
	br := bufio.NewReaderSize(conn, 1024)
	hdrBytes, err := readHTTPResponse(br, "text/plain; charset=utf-8", healthBody)
	if err != nil {
		return 0, err
	}
	if err := rs.CheckAlive(); err != nil {
		return 0, err
	}
	return hdrBytes, nil
}

func verifyConnectionClose(rs *runningServer, healthBody []byte) error {
	deadline := time.Now().Add(3 * time.Second)
	conn, err := net.DialTimeout("tcp", rs.addr, time.Until(deadline))
	if err != nil {
		return fmt.Errorf("close probe dial: %w", err)
	}
	defer conn.Close()
	_ = conn.SetDeadline(deadline)
	req := []byte("GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")
	if _, err := conn.Write(req); err != nil {
		return fmt.Errorf("close probe write: %w", err)
	}
	br := bufio.NewReaderSize(conn, 1024)
	if _, err := readHTTPResponse(br, "text/plain; charset=utf-8", healthBody); err != nil {
		return fmt.Errorf("close probe response: %w", err)
	}
	var extra [1]byte
	n, err := br.Read(extra[:])
	if n > 0 {
		return fmt.Errorf("close probe: server sent %d extra bytes after Connection: close response", n)
	}
	if !errors.Is(err, io.EOF) {
		return fmt.Errorf("close probe: expected EOF after Connection: close, got %v", err)
	}
	return nil
}

func measureColdStart(ctx context.Context, spec ServerSpec, root, nodeBin string, healthBody []byte, runs int, extraArgs ...string) (ColdStartResult, error) {
	samples := make([]float64, 0, runs)
	for i := 0; i < runs; i++ {
		if err := ctx.Err(); err != nil {
			return ColdStartResult{}, err
		}
		deadline := time.Now().Add(readyTimeout)
		t0 := time.Now()
		rs, err := startServer(ctx, spec, root, nodeBin, deadline, extraArgs...)
		if err != nil {
			return ColdStartResult{}, err
		}
		_, hErr := checkHealthOnce(rs, healthBody, deadline)
		elapsedUS := float64(time.Since(t0).Nanoseconds()) / 1000.0
		rs.Stop()
		if hErr != nil {
			return ColdStartResult{}, hErr
		}
		samples = append(samples, elapsedUS)
	}
	slices.Sort(samples)
	return ColdStartResult{
		Runs:     len(samples),
		MinUS:    samples[0],
		MedianUS: median(samples),
		MaxUS:    samples[len(samples)-1],
	}, nil
}

func runKeepAliveBench(rs *runningServer, path, expectedCT string, expectedBody []byte, workers, reqsPerWorker, warmupPerConn int) EndpointResult {
	res := EndpointResult{
		Path:          path,
		Workers:       workers,
		ReqsPerWorker: reqsPerWorker,
		Requested:     workers * reqsPerWorker,
		PayloadMatch:  true,
	}

	reqKeep := []byte(fmt.Sprintf("GET %s HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n", path))
	reqClose := []byte(fmt.Sprintf("GET %s HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n", path))

	type workerOut struct {
		samples       []float64
		attempted     int
		failed        int
		skipped       int
		mismatch      bool
		keepHdrBytes  int
		closeHdrBytes int
	}
	outs := make([]workerOut, workers)

	var readyWG sync.WaitGroup
	var doneWG sync.WaitGroup
	startGate := make(chan struct{})
	var firstErr atomic.Value
	setErr := func(msg string) {
		firstErr.CompareAndSwap(nil, msg)
	}

	readyWG.Add(workers)
	for w := 0; w < workers; w++ {
		doneWG.Add(1)
		go func(id int) {
			defer doneWG.Done()
			var o workerOut
			defer func() { outs[id] = o }()

			conn, err := net.DialTimeout("tcp", rs.addr, 2*time.Second)
			if err != nil {
				o.skipped = reqsPerWorker
				setErr(fmt.Sprintf("worker %d dial: %v", id, err))
				readyWG.Done()
				<-startGate
				return
			}
			defer conn.Close()
			if tcp, ok := conn.(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			br := bufio.NewReaderSize(conn, 4096)

			// Warm up this exact measured keep-alive connection before the timing barrier.
			for i := 0; i < warmupPerConn; i++ {
				_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
				if _, err := conn.Write(reqKeep); err != nil {
					o.skipped = reqsPerWorker
					setErr(fmt.Sprintf("worker %d warmup write: %v", id, err))
					readyWG.Done()
					<-startGate
					return
				}
				hb, err := readHTTPResponse(br, expectedCT, expectedBody)
				if err != nil {
					if strings.Contains(err.Error(), "mismatch") {
						o.mismatch = true
					}
					o.skipped = reqsPerWorker
					setErr(fmt.Sprintf("worker %d warmup read: %v", id, err))
					readyWG.Done()
					<-startGate
					return
				}
				o.keepHdrBytes = hb
			}

			readyWG.Done()
			<-startGate

			o.samples = make([]float64, 0, reqsPerWorker)
			for i := 0; i < reqsPerWorker; i++ {
				isClose := i+1 == reqsPerWorker
				req := reqKeep
				if isClose {
					req = reqClose
				}
				o.attempted++
				t0 := time.Now()
				_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
				if _, err := conn.Write(req); err != nil {
					o.failed++
					o.skipped = reqsPerWorker - i - 1
					setErr(fmt.Sprintf("worker %d write req %d: %v", id, i, err))
					break
				}
				hb, err := readHTTPResponse(br, expectedCT, expectedBody)
				if err != nil {
					o.failed++
					o.skipped = reqsPerWorker - i - 1
					if strings.Contains(err.Error(), "mismatch") {
						o.mismatch = true
					}
					setErr(fmt.Sprintf("worker %d read req %d: %v", id, i, err))
					break
				}
				if isClose {
					o.closeHdrBytes = hb
				} else {
					o.keepHdrBytes = hb
				}
				o.samples = append(o.samples, float64(time.Since(t0).Nanoseconds())/1000.0)
			}
		}(w)
	}

	readyWG.Wait()
	tStart := time.Now()
	close(startGate)
	doneWG.Wait()
	elapsed := time.Since(tStart)

	allSamples := make([]float64, 0, res.Requested)
	for _, o := range outs {
		allSamples = append(allSamples, o.samples...)
		res.Attempted += o.attempted
		res.Failed += o.failed
		res.Skipped += o.skipped
		if o.mismatch {
			res.PayloadMatch = false
		}
		if o.keepHdrBytes > 0 && res.HeaderBytes == 0 {
			res.HeaderBytes = o.keepHdrBytes
		}
		if o.closeHdrBytes > 0 && res.CloseHdrBytes == 0 {
			res.CloseHdrBytes = o.closeHdrBytes
		}
	}
	res.Completed = len(allSamples)
	if err := rs.CheckAlive(); err != nil {
		res.ChildError = err.Error()
		setErr(err.Error())
	}
	if v := firstErr.Load(); v != nil {
		res.FirstError = v.(string)
	}
	res.Complete = res.Completed == res.Requested && res.Failed == 0 && res.Skipped == 0 && res.PayloadMatch && res.ChildError == "" && res.FirstError == ""
	if res.Complete {
		res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
		if elapsed > 0 {
			res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
		}
		res.Latency = computeStats(allSamples)
	}
	return res
}

func runColdBurstOnce(rs *runningServer, healthBody []byte, conns int) ColdBurstResult {
	res := ColdBurstResult{
		Path:         "/health",
		Connections:  conns,
		Rounds:       1,
		PayloadMatch: true,
	}
	req := []byte("GET /health HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")

	samples := make([]float64, conns)
	skewNS := make([]int64, conns)
	failed := make([]bool, conns)
	mismatches := make([]bool, conns)
	hdrBytes := make([]int, conns)
	var firstErr atomic.Value
	setErr := func(msg string) {
		firstErr.CompareAndSwap(nil, msg)
	}

	var readyWG sync.WaitGroup
	var doneWG sync.WaitGroup
	startGate := make(chan struct{})
	var tRelease time.Time

	readyWG.Add(conns)
	for i := 0; i < conns; i++ {
		doneWG.Add(1)
		go func(id int) {
			defer doneWG.Done()
			readyWG.Done()
			<-startGate

			skewNS[id] = time.Since(tRelease).Nanoseconds()
			conn, err := net.DialTimeout("tcp", rs.addr, 5*time.Second)
			if err != nil {
				failed[id] = true
				setErr(fmt.Sprintf("cold %d dial: %v", id, err))
				return
			}
			defer conn.Close()
			if tcp, ok := conn.(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			_ = conn.SetDeadline(time.Now().Add(5 * time.Second))
			if _, err := conn.Write(req); err != nil {
				failed[id] = true
				setErr(fmt.Sprintf("cold %d write: %v", id, err))
				return
			}
			br := bufio.NewReaderSize(conn, 1024)
			hb, err := readHTTPResponse(br, "text/plain; charset=utf-8", healthBody)
			if err != nil {
				failed[id] = true
				if strings.Contains(err.Error(), "mismatch") {
					mismatches[id] = true
				}
				setErr(fmt.Sprintf("cold %d read: %v", id, err))
				return
			}
			hdrBytes[id] = hb
			// Measure completion against common release timestamp so tail includes scheduling skew.
			samples[id] = float64(time.Since(tRelease).Nanoseconds()) / 1000.0
		}(i)
	}

	readyWG.Wait()
	tRelease = time.Now()
	close(startGate)
	doneWG.Wait()
	elapsed := time.Since(tRelease)

	okSamples := make([]float64, 0, conns)
	var maxSkew int64
	for i := 0; i < conns; i++ {
		res.Attempted++
		if skewNS[i] > maxSkew {
			maxSkew = skewNS[i]
		}
		if failed[i] {
			res.Failed++
			if mismatches[i] {
				res.PayloadMatch = false
			}
		} else {
			okSamples = append(okSamples, samples[i])
			if hdrBytes[i] > 0 && res.HeaderBytes == 0 {
				res.HeaderBytes = hdrBytes[i]
			}
		}
	}
	res.Completed = len(okSamples)
	res.LaunchSkewMaxUS = float64(maxSkew) / 1000.0
	if err := rs.CheckAlive(); err != nil {
		res.ChildError = err.Error()
		setErr(err.Error())
	}
	if v := firstErr.Load(); v != nil {
		res.FirstError = v.(string)
	}
	res.Complete = res.Completed == res.Connections && res.Failed == 0 && res.PayloadMatch && res.ChildError == "" && res.FirstError == ""
	if res.Complete {
		res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
		if elapsed > 0 {
			res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
		}
		res.Latency = computeStats(okSamples)
		res.MedianP99US = res.Latency.P99US
		res.MedianSkewUS = res.LaunchSkewMaxUS
		res.MinReqPerSec = res.ReqPerSec
		res.MaxReqPerSec = res.ReqPerSec
	}
	return res
}

func aggregateColdBursts(rounds []ColdBurstResult) ColdBurstResult {
	if len(rounds) == 0 {
		return ColdBurstResult{}
	}
	if len(rounds) == 1 {
		return rounds[0]
	}
	agg := ColdBurstResult{
		Path:         rounds[0].Path,
		Connections:  rounds[0].Connections,
		Rounds:       len(rounds),
		PayloadMatch: true,
		Complete:     true,
	}
	rpsVals := make([]float64, 0, len(rounds))
	p99Vals := make([]float64, 0, len(rounds))
	skewVals := make([]float64, 0, len(rounds))
	elapsedVals := make([]float64, 0, len(rounds))
	for _, r := range rounds {
		agg.Attempted += r.Attempted
		agg.Completed += r.Completed
		agg.Failed += r.Failed
		agg.Skipped += r.Skipped
		if r.HeaderBytes > 0 && agg.HeaderBytes == 0 {
			agg.HeaderBytes = r.HeaderBytes
		}
		if !r.PayloadMatch {
			agg.PayloadMatch = false
		}
		if !r.Complete {
			agg.Complete = false
		}
		if r.FirstError != "" && agg.FirstError == "" {
			agg.FirstError = r.FirstError
		}
		if r.ChildError != "" && agg.ChildError == "" {
			agg.ChildError = r.ChildError
		}
		if r.Complete {
			rpsVals = append(rpsVals, r.ReqPerSec)
			p99Vals = append(p99Vals, r.Latency.P99US)
			skewVals = append(skewVals, r.LaunchSkewMaxUS)
			elapsedVals = append(elapsedVals, r.ElapsedMS)
		}
	}
	if agg.Complete && len(rpsVals) == len(rounds) {
		order := make([]int, len(rounds))
		for i := range rounds {
			order[i] = i
		}
		slices.SortFunc(order, func(a, b int) int {
			if rounds[a].ReqPerSec < rounds[b].ReqPerSec {
				return -1
			}
			if rounds[a].ReqPerSec > rounds[b].ReqPerSec {
				return 1
			}
			return 0
		})
		medRound := rounds[order[len(order)/2]]
		slices.Sort(rpsVals)
		slices.Sort(p99Vals)
		slices.Sort(skewVals)
		slices.Sort(elapsedVals)
		agg.ReqPerSec = medRound.ReqPerSec
		agg.MinReqPerSec = rpsVals[0]
		agg.MaxReqPerSec = rpsVals[len(rpsVals)-1]
		agg.MedianP99US = medRound.Latency.P99US
		agg.MedianSkewUS = medRound.LaunchSkewMaxUS
		agg.LaunchSkewMaxUS = medRound.LaunchSkewMaxUS
		agg.ElapsedMS = medRound.ElapsedMS
		agg.Latency = medRound.Latency
	}
	return agg
}

func runColdBurst(rs *runningServer, healthBody []byte, conns, runs int) ColdBurstResult {
	if runs < 1 {
		runs = 1
	}
	results := make([]ColdBurstResult, 0, runs)
	for i := 0; i < runs; i++ {
		results = append(results, runColdBurstOnce(rs, healthBody, conns))
	}
	return aggregateColdBursts(results)
}

func runServerBench(ctx context.Context, spec ServerSpec, root, nodeBin string, p Payloads, coldRuns, workers, reqsPerWorker, warmupReqs, coldBurst, coldBurstRuns int, extraArgs ...string) ServerResult {
	sr := ServerResult{
		ID:    spec.ID,
		Label: spec.Label,
		Note:  spec.Note,
	}
	if spec.Kind == "unmeasured" {
		sr.Status = "unmeasured"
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
			sr.Note = "node not found on host"
			return sr
		}
		if nfi, err := os.Stat(nodeBin); err == nil {
			sr.RuntimeBytes = nfi.Size()
		}
	}

	cs, err := measureColdStart(ctx, spec, root, nodeBin, p.HealthTxt, coldRuns, extraArgs...)
	if err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("cold start: %v", err)
		return sr
	}
	sr.ColdStart = cs

	rs, err := startServer(ctx, spec, root, nodeBin, time.Now().Add(readyTimeout), extraArgs...)
	if err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("start: %v", err)
		return sr
	}
	defer rs.Stop()

	if _, err := checkHealthOnce(rs, p.HealthTxt, time.Now().Add(readyTimeout)); err != nil {
		sr.Status = "failed"
		sr.Error = fmt.Sprintf("health: %v", err)
		return sr
	}
	if err := verifyConnectionClose(rs, p.HealthTxt); err != nil {
		sr.Status = "failed"
		sr.Error = err.Error()
		return sr
	}
	sr.CloseProbeOK = true

	sr.RootKeepAlive = runKeepAliveBench(rs, "/", "text/html; charset=utf-8", p.IndexHTML, workers, reqsPerWorker, warmupReqs)
	sr.JSONKeepAlive = runKeepAliveBench(rs, "/api/json", "application/json", p.APIJSON, workers, reqsPerWorker, warmupReqs)
	sr.ColdBurst = runColdBurst(rs, p.HealthTxt, coldBurst, coldBurstRuns)

	sr.TotalAttempted = sr.RootKeepAlive.Attempted + sr.JSONKeepAlive.Attempted + sr.ColdBurst.Attempted
	sr.TotalCompleted = sr.RootKeepAlive.Completed + sr.JSONKeepAlive.Completed + sr.ColdBurst.Completed
	sr.TotalFailed = sr.RootKeepAlive.Failed + sr.JSONKeepAlive.Failed + sr.ColdBurst.Failed
	sr.TotalSkipped = sr.RootKeepAlive.Skipped + sr.JSONKeepAlive.Skipped + sr.ColdBurst.Skipped
	for _, ce := range []string{sr.RootKeepAlive.ChildError, sr.JSONKeepAlive.ChildError, sr.ColdBurst.ChildError} {
		if ce != "" {
			sr.ChildError = ce
			break
		}
	}
	sr.ByteExactAll = sr.RootKeepAlive.PayloadMatch && sr.JSONKeepAlive.PayloadMatch && sr.ColdBurst.PayloadMatch && sr.RootKeepAlive.Complete && sr.JSONKeepAlive.Complete && sr.ColdBurst.Complete
	sr.MeasurementsOK = sr.CloseProbeOK && sr.RootKeepAlive.Complete && sr.JSONKeepAlive.Complete && sr.ColdBurst.Complete && sr.TotalFailed == 0 && sr.TotalSkipped == 0 && sr.ChildError == ""

	if sr.MeasurementsOK {
		sr.Status = "ok"
	} else {
		sr.Status = "failed"
		detail := ""
		for _, msg := range []string{sr.RootKeepAlive.FirstError, sr.JSONKeepAlive.FirstError, sr.ColdBurst.FirstError} {
			if msg != "" {
				detail = msg
				break
			}
		}
		if sr.ChildError != "" {
			if detail != "" && detail != sr.ChildError {
				detail = detail + "; " + sr.ChildError
			} else {
				detail = sr.ChildError
			}
		}
		if detail != "" {
			sr.Error = fmt.Sprintf("attempted=%d ok=%d failed=%d skipped=%d exact=%v (%s)", sr.TotalAttempted, sr.TotalCompleted, sr.TotalFailed, sr.TotalSkipped, sr.ByteExactAll, detail)
		} else {
			sr.Error = fmt.Sprintf("attempted=%d ok=%d failed=%d skipped=%d exact=%v", sr.TotalAttempted, sr.TotalCompleted, sr.TotalFailed, sr.TotalSkipped, sr.ByteExactAll)
		}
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

func resolveNodeBin() string {
	if env := os.Getenv("NODE_BIN"); env != "" {
		if p, err := exec.LookPath(env); err == nil {
			return p
		}
		return env
	}
	p, _ := exec.LookPath("node")
	return p
}

func formatNodeLabel(nodeVer string) string {
	v := strings.TrimSpace(nodeVer)
	if v == "" {
		return "Node `node:http`"
	}
	return fmt.Sprintf("Node %s `node:http`", v)
}

func phoenixStatusNote() string {
	_, hasElixir := exec.LookPath("elixir")
	_, hasMix := exec.LookPath("mix")
	if hasElixir == nil && hasMix == nil {
		return "unmeasured (no harness implementation in repo; elixir/mix found on PATH)"
	}
	return "unmeasured (no harness implementation in repo; elixir/mix not on PATH)"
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
	if rep.Host.ShimuBuildFlags != "" {
		fmt.Fprintf(&b, " [shimu compiled: %s; runtime ring backend not probed by driver]", rep.Host.ShimuBuildFlags)
	} else if rep.Host.ShimuIOMode != "" {
		fmt.Fprintf(&b, " [shimu compiled: --io=%s; runtime ring backend not probed by driver]", rep.Host.ShimuIOMode)
	}
	if rep.Host.RustVer != "" {
		fmt.Fprintf(&b, " | %s", rep.Host.RustVer)
	}
	if rep.Host.NodeVer != "" {
		fmt.Fprintf(&b, " | Node %s", rep.Host.NodeVer)
	}
	if rep.Host.ManifestFound {
		b.WriteString(" (compiled versions from `bin/build-manifest.json`)")
	}
	b.WriteString("\n")
	fmt.Fprintf(&b, "- **Payloads**: `/` = %d B (`text/html; charset=utf-8`), `/api/json` = %d B (`application/json`), `/health` = %d B (`text/plain; charset=utf-8`)\n",
		rep.PayloadBytes["/"], rep.PayloadBytes["/api/json"], rep.PayloadBytes["/health"])
	if rep.MinimalHeaders {
		fmt.Fprintf(&b, "- **Mode**: equal-body benchmark in minimal-header mode (`shimu_srv --minimal-headers`: 104B/96B vs Axum/Go 117B/109B default; exact header byte counts shown per endpoint)\n")
	} else {
		fmt.Fprintf(&b, "- **Mode**: equal-body verification with framework-default headers (exact response header byte counts shown per endpoint)\n")
	}
	if rep.ShimuWorkers > 0 {
		fmt.Fprintf(&b, "- **Shimu Workers**: %d\n", rep.ShimuWorkers)
	}
	fmt.Fprintf(&b, "- **Workload**: %d cold starts (READY handshake + 1 `/health`, median) | keep-alive %dw x %d reqs (%d total/endpoint, per-conn warmed %d reqs) | cold burst %d conns (median of %d bursts, barrier release)\n\n",
		rep.ColdStartRuns, rep.Workers, rep.ReqsPerWorker, rep.Workers*rep.ReqsPerWorker, rep.WarmupReqs, rep.ColdBurstConn, rep.ColdBurstRuns)

	fmt.Fprintf(&b, "| Framework | Disk Size | Cold Start (p50) | `/` req/s (p50/p95/p99 µs, hdr) | `/api/json` req/s (p50/p95/p99 µs, hdr) | Cold %d req/s (p99 µs, skew µs) | Ok / Fail / Skip | Exact |\n", rep.ColdBurstConn)
	b.WriteString("| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |\n")
	for _, r := range rep.Results {
		if r.Status == "unmeasured" {
			fmt.Fprintf(&b, "| %s | — | — | %s | — | — | — | — |\n", r.Label, r.Note)
			continue
		}
		disk := fmtBytes(r.ArtifactBytes)
		if r.RuntimeBytes > 0 {
			disk = fmt.Sprintf("%s (+%s runtime)", fmtBytes(r.ArtifactBytes), fmtBytes(r.RuntimeBytes))
		}
		if r.Status != "ok" || !r.MeasurementsOK {
			fmt.Fprintf(&b, "| %s | %s | — | invalid: %s | — | — | %d / %d / %d | no |\n",
				r.Label, disk, r.Error, r.TotalCompleted, r.TotalFailed, r.TotalSkipped)
			continue
		}
		fmt.Fprintf(&b, "| %s | %s | %.0f µs | %.0f (%.0f/%.0f/%.0f, %dB) | %.0f (%.0f/%.0f/%.0f, %dB) | %.0f (%.0f, %.0f) | %d / %d / %d | yes |\n",
			r.Label,
			disk,
			r.ColdStart.MedianUS,
			r.RootKeepAlive.ReqPerSec, r.RootKeepAlive.Latency.P50US, r.RootKeepAlive.Latency.P95US, r.RootKeepAlive.Latency.P99US, r.RootKeepAlive.HeaderBytes,
			r.JSONKeepAlive.ReqPerSec, r.JSONKeepAlive.Latency.P50US, r.JSONKeepAlive.Latency.P95US, r.JSONKeepAlive.Latency.P99US, r.JSONKeepAlive.HeaderBytes,
			r.ColdBurst.ReqPerSec, r.ColdBurst.Latency.P99US, r.ColdBurst.LaunchSkewMaxUS,
			r.TotalCompleted, r.TotalFailed, r.TotalSkipped,
		)
	}
	return b.String()
}

func main() {
	rootFlag := flag.String("root", ".", "path to bench/compete/cross directory")
	quickFlag := flag.Bool("quick", false, "run quick smoke benchmark")
	jsonFlag := flag.Bool("json", false, "emit JSON report")
	modeFlag := flag.String("mode", "http", "benchmark mode: http | ws-fanout | tls | all")
	minimalHeadersFlag := flag.Bool("minimal-headers", false, "pass --minimal-headers to shimu_srv for minimal-header comparison")
	shimuWorkersFlag := flag.Int("shimu-workers", 0, "shimu_srv worker count (64, 128, or 256; 0 = auto from build manifest)")
	wsClientsFlag := flag.String("ws-clients", "64,256,1024", "comma-separated concurrent WS client tiers")
	wsRoundsFlag := flag.Int("ws-rounds", 0, "broadcast rounds per WS tier (0 = default 20 full / 5 quick)")
	flag.Parse()

	ctx, stopSignals := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stopSignals()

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
	warmupReqs := 20
	coldBurst := 128
	coldBurstRuns := 5
	wsRounds := 20
	if *quickFlag {
		coldRuns = 2
		workers = 4
		reqsPerWorker = 100
		warmupReqs = 5
		coldBurst = 32
		coldBurstRuns = 3
		wsRounds = 5
	}
	if *wsRoundsFlag != 0 {
		if *wsRoundsFlag < 1 || *wsRoundsFlag > maxWsRounds {
			fmt.Fprintf(os.Stderr, "crossbench: invalid --ws-rounds %d (must be 1..%d)\n", *wsRoundsFlag, maxWsRounds)
			os.Exit(2)
		}
		wsRounds = *wsRoundsFlag
	}

	manifest, manifestOK := loadBuildManifest(root)
	nodeBin := resolveNodeBin()
	nodeVer := ""
	if nodeBin != "" {
		nodeVer = cmdOutput(nodeBin, "--version")
	}

	goVer := runtime.Version()
	kudaVer := ""
	shimuIOMode := ""
	shimuBuildFlags := ""
	rustVer := ""
	if manifestOK {
		if manifest.GoVersion != "" {
			goVer = manifest.GoVersion
		}
		kudaVer = manifest.KudaVersion
		shimuIOMode = manifest.ShimuIOMode
		shimuBuildFlags = manifest.ShimuBuildFlags
		rustVer = manifest.RustcVersion
	} else {
		kudaBin := os.Getenv("KUDA_BIN")
		if kudaBin == "" {
			kudaBin, _ = exec.LookPath("kuda")
		}
		if kudaBin != "" {
			kudaVer = cmdOutput(kudaBin, "version")
		}
		rustVer = cmdOutput("rustc", "--version")
	}

	hostInfo := HostInfo{
		OS:              runtime.GOOS,
		Arch:            runtime.GOARCH,
		NumCPU:          runtime.NumCPU(),
		GoVer:           goVer,
		KudaVer:         kudaVer,
		ShimuIOMode:     shimuIOMode,
		ShimuBuildFlags: shimuBuildFlags,
		RustVer:         rustVer,
		NodeVer:         nodeVer,
		ManifestFound:   manifestOK,
	}

	mode := strings.ToLower(strings.TrimSpace(*modeFlag))
	if mode != "http" && mode != "ws-fanout" && mode != "tls" && mode != "all" {
		fmt.Fprintf(os.Stderr, "crossbench: invalid --mode %q (want http|ws-fanout|tls|all)\n", *modeFlag)
		os.Exit(2)
	}

	if mode == "tls" {
		tlsRep, tlsFailed := runTlsSuite(ctx, root, nodeBin, payloads, hostInfo, *quickFlag)
		if *jsonFlag {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			if err := enc.Encode(tlsRep); err != nil {
				fmt.Fprintf(os.Stderr, "crossbench: encode json: %v\n", err)
				os.Exit(2)
			}
		} else {
			fmt.Print(formatTlsMarkdown(tlsRep))
		}
		if tlsFailed {
			os.Exit(1)
		}
		return
	}

	if mode == "ws-fanout" {
		tiers, err := parseClientTiers(*wsClientsFlag)
		if err != nil {
			fmt.Fprintf(os.Stderr, "crossbench: %v\n", err)
			os.Exit(2)
		}
		wsRep, wsFailed := runWsFanoutSuite(ctx, root, nodeBin, hostInfo, *quickFlag, tiers, wsRounds)
		if *jsonFlag {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			if err := enc.Encode(wsRep); err != nil {
				fmt.Fprintf(os.Stderr, "crossbench: encode json: %v\n", err)
				os.Exit(2)
			}
		} else {
			fmt.Print(formatWsFanoutMarkdown(wsRep))
		}
		if wsFailed {
			os.Exit(1)
		}
		return
	}

	shimuWorkers := *shimuWorkersFlag
	if shimuWorkers == 0 {
		if shimuIOMode == "uring" {
			shimuWorkers = 128
		} else {
			shimuWorkers = 64
		}
	}
	if shimuWorkers != 64 && shimuWorkers != 128 && shimuWorkers != 256 {
		fmt.Fprintf(os.Stderr, "crossbench: invalid --shimu-workers %d (must be 64, 128, or 256)\n", shimuWorkers)
		os.Exit(2)
	}
	if manifestOK && shimuIOMode == "poll" && shimuWorkers > 64 {
		fmt.Fprintf(os.Stderr, "crossbench: shimu_srv built with --io=poll supports max 64 workers (got %d)\n", shimuWorkers)
		os.Exit(2)
	}
	shimuArgs := []string{"--workers", strconv.Itoa(shimuWorkers)}
	if *minimalHeadersFlag {
		shimuArgs = append(shimuArgs, "--minimal-headers")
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
			Label:        formatNodeLabel(nodeVer),
			Kind:         "node",
			ArtifactPath: filepath.Join("servers", "node_ssr", "server.mjs"),
		},
		{
			ID:    "phoenix_liveview",
			Label: "Phoenix LiveView",
			Kind:  "unmeasured",
			Note:  phoenixStatusNote(),
		},
	}

	rep := Report{
		Timestamp:      time.Now().UTC().Format(time.RFC3339),
		Quick:          *quickFlag,
		MinimalHeaders: *minimalHeadersFlag,
		ShimuWorkers:   shimuWorkers,
		ColdStartRuns:  coldRuns,
		Workers:        workers,
		ReqsPerWorker:  reqsPerWorker,
		WarmupReqs:     warmupReqs,
		ColdBurstConn:  coldBurst,
		ColdBurstRuns:  coldBurstRuns,
		Host:           hostInfo,
		PayloadBytes: map[string]int{
			"/":         len(payloads.IndexHTML),
			"/api/json": len(payloads.APIJSON),
			"/health":   len(payloads.HealthTxt),
		},
	}

	anyFailed := false
	for _, spec := range specs {
		if ctx.Err() != nil {
			anyFailed = true
			break
		}
		if !*jsonFlag && spec.Kind != "unmeasured" {
			fmt.Fprintf(os.Stderr, "benchmarking %s...\n", spec.ID)
		}
		var extra []string
		if spec.ID == "shimu" {
			extra = shimuArgs
		}
		res := runServerBench(ctx, spec, root, nodeBin, payloads, coldRuns, workers, reqsPerWorker, warmupReqs, coldBurst, coldBurstRuns, extra...)
		if res.Status == "failed" {
			anyFailed = true
		}
		rep.Results = append(rep.Results, res)
	}

	if mode == "all" {
		tiers, err := parseClientTiers(*wsClientsFlag)
		if err != nil {
			fmt.Fprintf(os.Stderr, "crossbench: %v\n", err)
			os.Exit(2)
		}
		wsRep, wsFailed := runWsFanoutSuite(ctx, root, nodeBin, hostInfo, *quickFlag, tiers, wsRounds)
		if wsFailed {
			anyFailed = true
		}
		tlsRep, tlsFailed := runTlsSuite(ctx, root, nodeBin, payloads, hostInfo, *quickFlag)
		if tlsFailed {
			anyFailed = true
		}
		if *jsonFlag {
			enc := json.NewEncoder(os.Stdout)
			enc.SetIndent("", "  ")
			if err := enc.Encode(CombinedReport{HTTP: rep, WsFanout: wsRep, TLS: tlsRep}); err != nil {
				fmt.Fprintf(os.Stderr, "crossbench: encode json: %v\n", err)
				os.Exit(2)
			}
		} else {
			fmt.Print(formatMarkdown(rep))
			fmt.Println()
			fmt.Print(formatWsFanoutMarkdown(wsRep))
			fmt.Println()
			fmt.Print(formatTlsMarkdown(tlsRep))
		}
	} else if *jsonFlag {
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
