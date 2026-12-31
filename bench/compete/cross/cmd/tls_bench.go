package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

type TlsEndpointResult struct {
	Path          string       `json:"path"`
	Protocol      string       `json:"protocol"`
	Workers       int          `json:"workers"`
	ReqsPerWorker int          `json:"reqs_per_worker"`
	Requested     int          `json:"requested"`
	Completed     int          `json:"completed"`
	Failed        int          `json:"failed"`
	TLS13Verified bool         `json:"tls13_verified"`
	PayloadMatch  bool         `json:"payload_match"`
	Complete      bool         `json:"complete"`
	ElapsedMS     float64      `json:"elapsed_ms"`
	ReqPerSec     float64      `json:"req_per_sec"`
	Latency       LatencyStats `json:"latency"`
	Error         string       `json:"error,omitempty"`
}

type TlsServerResult struct {
	ID             string            `json:"id"`
	Label          string            `json:"label"`
	Status         string            `json:"status"`
	Error          string            `json:"error,omitempty"`
	ArtifactBytes  int64             `json:"artifact_bytes"`
	RuntimeBytes   int64             `json:"runtime_bytes,omitempty"`
	ColdStart      ColdStartResult   `json:"cold_start"`
	TLS13Version   string            `json:"tls_version"`
	CipherSuite    string            `json:"cipher_suite,omitempty"`
	H1ALPN         string            `json:"h1_alpn,omitempty"`
	H2ALPN         string            `json:"h2_alpn,omitempty"`
	H2Supported    bool              `json:"h2_supported"`
	RootH1Close    TlsEndpointResult `json:"root_h1_close"`
	JSONH1Close    TlsEndpointResult `json:"json_h1_close"`
	RootH2Persist  TlsEndpointResult `json:"root_h2_persist,omitempty"`
	ExactAll       bool              `json:"exact_all"`
	MeasurementsOK bool              `json:"measurements_ok"`
}

type TlsReport struct {
	Timestamp     string            `json:"timestamp"`
	Quick         bool              `json:"quick"`
	ColdStartRuns int               `json:"cold_start_runs"`
	H1Workers     int               `json:"h1_workers"`
	H1ReqsPerW    int               `json:"h1_reqs_per_worker"`
	H2Reqs        int               `json:"h2_reqs"`
	Host          HostInfo          `json:"host"`
	Results       []TlsServerResult `json:"results"`
}

func generateTempP256CertPEM(dir string) (certPath, keyPath string, pool *x509.CertPool, err error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return "", "", nil, err
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 127))
	if err != nil {
		return "", "", nil, err
	}
	now := time.Now()
	tmpl := x509.Certificate{
		SerialNumber:          serial,
		Subject:               pkix.Name{CommonName: "localhost"},
		NotBefore:             now.Add(-1 * time.Hour),
		NotAfter:              now.Add(7 * 24 * time.Hour),
		KeyUsage:              x509.KeyUsageDigitalSignature | x509.KeyUsageCertSign,
		ExtKeyUsage:           []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		BasicConstraintsValid: true,
		IsCA:                  true,
		DNSNames:              []string{"localhost"},
		IPAddresses:           []net.IP{net.ParseIP("127.0.0.1")},
	}
	der, err := x509.CreateCertificate(rand.Reader, &tmpl, &tmpl, &priv.PublicKey, priv)
	if err != nil {
		return "", "", nil, err
	}
	keyDER, err := x509.MarshalECPrivateKey(priv)
	if err != nil {
		return "", "", nil, err
	}
	certPEM := pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der})
	keyPEM := pem.EncodeToMemory(&pem.Block{Type: "EC PRIVATE KEY", Bytes: keyDER})

	certPath = filepath.Join(dir, "cert.pem")
	keyPath = filepath.Join(dir, "key.pem")
	if err := os.WriteFile(certPath, certPEM, 0600); err != nil {
		return "", "", nil, err
	}
	if err := os.WriteFile(keyPath, keyPEM, 0600); err != nil {
		return "", "", nil, err
	}
	pool = x509.NewCertPool()
	if !pool.AppendCertsFromPEM(certPEM) {
		return "", "", nil, fmt.Errorf("failed to parse generated P-256 cert")
	}
	return certPath, keyPath, pool, nil
}

func verifyTLS13P256State(cs tls.ConnectionState) error {
	if cs.Version != tls.VersionTLS13 {
		return fmt.Errorf("expected TLS 1.3 (0x%x), got 0x%x", tls.VersionTLS13, cs.Version)
	}
	if len(cs.PeerCertificates) == 0 {
		return fmt.Errorf("missing peer certificate")
	}
	pub, ok := cs.PeerCertificates[0].PublicKey.(*ecdsa.PublicKey)
	if !ok || pub.Curve != elliptic.P256() {
		return fmt.Errorf("expected ephemeral P-256 ECDSA certificate")
	}
	return nil
}

func makeBenchTLSConfig(nextProtos []string, rootCAs *x509.CertPool) *tls.Config {
	cfg := &tls.Config{
		MinVersion: tls.VersionTLS13,
		MaxVersion: tls.VersionTLS13,
		ServerName: "localhost",
		NextProtos: nextProtos,
	}
	if rootCAs != nil {
		cfg.RootCAs = rootCAs
		cfg.VerifyConnection = verifyTLS13P256State
	} else {
		// Server generated its own ephemeral self-signed P-256 cert in memory.
		cfg.InsecureSkipVerify = true
		cfg.VerifyConnection = verifyTLS13P256State
	}
	return cfg
}

func dialTLS13Once(addr string, path, expectedCT string, expectedBody []byte, rootCAs *x509.CertPool, deadline time.Time) (tls.ConnectionState, error) {
	dialer := &net.Dialer{Timeout: time.Until(deadline)}
	tlsCfg := makeBenchTLSConfig([]string{"http/1.1"}, rootCAs)
	conn, err := tls.DialWithDialer(dialer, "tcp", addr, tlsCfg)
	if err != nil {
		return tls.ConnectionState{}, err
	}
	defer conn.Close()
	if tcp, ok := conn.NetConn().(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	_ = conn.SetDeadline(deadline)
	cs := conn.ConnectionState()
	if err := verifyTLS13P256State(cs); err != nil {
		return cs, err
	}
	req := fmt.Sprintf("GET %s HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n", path)
	if _, err := conn.Write([]byte(req)); err != nil {
		return cs, err
	}
	br := bufio.NewReaderSize(conn, 4096)
	if _, err := readHTTPResponse(br, expectedCT, expectedBody); err != nil {
		return cs, err
	}
	return cs, nil
}

func measureTlsColdStart(ctx context.Context, spec ServerSpec, root, nodeBin string, healthBody []byte, rootCAs *x509.CertPool, runs int, extraArgs ...string) (ColdStartResult, tls.ConnectionState, error) {
	samples := make([]float64, 0, runs)
	var lastCS tls.ConnectionState
	for i := 0; i < runs; i++ {
		if err := ctx.Err(); err != nil {
			return ColdStartResult{}, lastCS, err
		}
		deadline := time.Now().Add(readyTimeout)
		t0 := time.Now()
		rs, err := startServer(ctx, spec, root, nodeBin, deadline, extraArgs...)
		if err != nil {
			return ColdStartResult{}, lastCS, err
		}
		cs, hErr := dialTLS13Once(rs.addr, "/health", "text/plain; charset=utf-8", healthBody, rootCAs, deadline)
		elapsedUS := float64(time.Since(t0).Nanoseconds()) / 1000.0
		rs.Stop()
		if hErr != nil {
			return ColdStartResult{}, cs, hErr
		}
		lastCS = cs
		samples = append(samples, elapsedUS)
	}
	slices.Sort(samples)
	return ColdStartResult{
		Runs:     len(samples),
		MinUS:    samples[0],
		MedianUS: median(samples),
		MaxUS:    samples[len(samples)-1],
	}, lastCS, nil
}

func runTlsH1CloseBench(rs *runningServer, path, expectedCT string, expectedBody []byte, rootCAs *x509.CertPool, workers, reqsPerWorker int) TlsEndpointResult {
	res := TlsEndpointResult{
		Path:          path,
		Protocol:      "h1-tls13-close",
		Workers:       workers,
		ReqsPerWorker: reqsPerWorker,
		Requested:     workers * reqsPerWorker,
		TLS13Verified: true,
		PayloadMatch:  true,
	}

	type workerOut struct {
		samples  []float64
		failed   int
		mismatch bool
		tlsFail  bool
	}
	outs := make([]workerOut, workers)
	var wg sync.WaitGroup
	var firstErr atomic.Value
	setErr := func(msg string) {
		firstErr.CompareAndSwap(nil, msg)
	}

	tStart := time.Now()
	wg.Add(workers)
	for w := 0; w < workers; w++ {
		go func(id int) {
			defer wg.Done()
			var o workerOut
			o.samples = make([]float64, 0, reqsPerWorker)
			for i := 0; i < reqsPerWorker; i++ {
				t0 := time.Now()
				_, err := dialTLS13Once(rs.addr, path, expectedCT, expectedBody, rootCAs, time.Now().Add(5*time.Second))
				if err != nil {
					o.failed++
					if strings.Contains(err.Error(), "mismatch") {
						o.mismatch = true
					}
					if strings.Contains(err.Error(), "TLS 1.3") || strings.Contains(err.Error(), "P-256") {
						o.tlsFail = true
					}
					setErr(fmt.Sprintf("worker %d req %d: %v", id, i, err))
					continue
				}
				o.samples = append(o.samples, float64(time.Since(t0).Nanoseconds())/1000.0)
			}
			outs[id] = o
		}(w)
	}
	wg.Wait()
	elapsed := time.Since(tStart)

	allSamples := make([]float64, 0, res.Requested)
	for _, o := range outs {
		allSamples = append(allSamples, o.samples...)
		res.Failed += o.failed
		if o.mismatch {
			res.PayloadMatch = false
		}
		if o.tlsFail {
			res.TLS13Verified = false
		}
	}
	res.Completed = len(allSamples)
	if v := firstErr.Load(); v != nil {
		res.Error = v.(string)
	}
	res.Complete = res.Completed == res.Requested && res.Failed == 0 && res.PayloadMatch && res.TLS13Verified && res.Error == ""
	if res.Complete {
		res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
		if elapsed > 0 {
			res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
		}
		res.Latency = computeStats(allSamples)
	}
	return res
}

func runTlsH2PersistBench(rs *runningServer, path, expectedCT string, expectedBody []byte, rootCAs *x509.CertPool, reqs int) (string, TlsEndpointResult) {
	res := TlsEndpointResult{
		Path:          path,
		Protocol:      "h2-tls13-persist",
		Workers:       1,
		ReqsPerWorker: reqs,
		Requested:     reqs,
		TLS13Verified: true,
		PayloadMatch:  true,
	}

	var dialCount atomic.Int64
	tlsCfg := makeBenchTLSConfig([]string{"h2"}, rootCAs)
	tr := &http.Transport{
		ForceAttemptHTTP2: true,
		TLSClientConfig:   tlsCfg,
		MaxIdleConns:      1,
		MaxIdleConnsPerHost: 1,
		IdleConnTimeout:   30 * time.Second,
		DialTLSContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
			dialCount.Add(1)
			d := &net.Dialer{Timeout: 5 * time.Second}
			c, err := tls.DialWithDialer(d, network, addr, tlsCfg)
			if err != nil {
				return nil, err
			}
			if tcp, ok := c.NetConn().(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			return c, nil
		},
	}
	defer tr.CloseIdleConnections()
	client := &http.Client{
		Transport: tr,
		Timeout:   10 * time.Second,
	}

	url := fmt.Sprintf("https://%s%s", rs.addr, path)
	alpn := ""
	// Warmup 3 requests to establish the single persistent TLS 1.3 h2 connection.
	for i := 0; i < 3; i++ {
		resp, err := client.Get(url)
		if err != nil {
			res.Error = fmt.Sprintf("h2 warmup %d: %v", i, err)
			return alpn, res
		}
		body, rErr := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if rErr != nil {
			res.Error = fmt.Sprintf("h2 warmup read %d: %v", i, rErr)
			return alpn, res
		}
		if resp.TLS == nil || verifyTLS13P256State(*resp.TLS) != nil {
			res.TLS13Verified = false
			res.Error = "h2 warmup: TLS 1.3 / P-256 verification failed"
			return alpn, res
		}
		alpn = resp.TLS.NegotiatedProtocol
		if resp.ProtoMajor != 2 || alpn != "h2" {
			res.Error = fmt.Sprintf("h2 warmup: expected HTTP/2 ALPN h2, got proto=%s alpn=%q", resp.Proto, alpn)
			return alpn, res
		}
		if resp.StatusCode != 200 {
			res.Error = fmt.Sprintf("h2 warmup: status %d", resp.StatusCode)
			return alpn, res
		}
		if err := validateContentType(resp.Header.Get("Content-Type"), expectedCT); err != nil {
			res.Error = fmt.Sprintf("h2 warmup: %v", err)
			return alpn, res
		}
		if !bytes.Equal(body, expectedBody) {
			res.PayloadMatch = false
			res.Error = "h2 warmup: body mismatch"
			return alpn, res
		}
	}

	if dialCount.Load() != 1 {
		res.Error = fmt.Sprintf("h2 warmup: expected 1 TLS connection, got %d", dialCount.Load())
		return alpn, res
	}
	samples := make([]float64, 0, reqs)
	tStart := time.Now()
	for i := 0; i < reqs; i++ {
		t0 := time.Now()
		resp, err := client.Get(url)
		if err != nil {
			res.Failed++
			if res.Error == "" {
				res.Error = fmt.Sprintf("h2 req %d: %v", i, err)
			}
			continue
		}
		body, rErr := io.ReadAll(resp.Body)
		_ = resp.Body.Close()
		if rErr != nil || resp.StatusCode != 200 || resp.ProtoMajor != 2 {
			res.Failed++
			if res.Error == "" {
				res.Error = fmt.Sprintf("h2 req %d: proto=%s status=%d err=%v", i, resp.Proto, resp.StatusCode, rErr)
			}
			continue
		}
		if resp.TLS == nil || verifyTLS13P256State(*resp.TLS) != nil || resp.TLS.NegotiatedProtocol != "h2" {
			res.TLS13Verified = false
			res.Failed++
			if res.Error == "" {
				res.Error = fmt.Sprintf("h2 req %d: TLS 1.3 / ALPN h2 verification failed", i)
			}
			continue
		}
		if dialCount.Load() != 1 {
			res.Failed++
			if res.Error == "" {
				res.Error = fmt.Sprintf("h2 req %d: unexpected reconnect (dials=%d)", i, dialCount.Load())
			}
			continue
		}
		if err := validateContentType(resp.Header.Get("Content-Type"), expectedCT); err != nil {
			res.Failed++
			if res.Error == "" {
				res.Error = err.Error()
			}
			continue
		}
		if !bytes.Equal(body, expectedBody) {
			res.PayloadMatch = false
			res.Failed++
			if res.Error == "" {
				res.Error = "h2 req: body mismatch"
			}
			continue
		}
		samples = append(samples, float64(time.Since(t0).Nanoseconds())/1000.0)
	}
	elapsed := time.Since(tStart)
	res.Completed = len(samples)
	res.Complete = res.Completed == res.Requested && res.Failed == 0 && res.PayloadMatch && res.TLS13Verified && res.Error == ""
	if res.Complete {
		res.ElapsedMS = float64(elapsed.Nanoseconds()) / 1e6
		if elapsed > 0 {
			res.ReqPerSec = float64(res.Completed) / elapsed.Seconds()
		}
		res.Latency = computeStats(samples)
	}
	return alpn, res
}

func runTlsSuite(ctx context.Context, root, nodeBin string, p Payloads, host HostInfo, quick bool) (TlsReport, bool) {
	coldRuns := 5
	h1Workers := 4
	h1ReqsPerW := 50
	h2Reqs := 200
	if quick {
		coldRuns = 2
		h1Workers = 2
		h1ReqsPerW = 15
		h2Reqs = 40
	}

	rep := TlsReport{
		Timestamp:     time.Now().UTC().Format(time.RFC3339),
		Quick:         quick,
		ColdStartRuns: coldRuns,
		H1Workers:     h1Workers,
		H1ReqsPerW:    h1ReqsPerW,
		H2Reqs:        h2Reqs,
		Host:          host,
	}

	tmpDir, err := os.MkdirTemp("", "shimu-crossbench-tls-*")
	if err != nil {
		rep.Results = append(rep.Results, TlsServerResult{ID: "tls_setup", Status: "failed", Error: err.Error()})
		return rep, true
	}
	defer os.RemoveAll(tmpDir)

	nodeCertPath, nodeKeyPath, _, certErr := generateTempP256CertPEM(tmpDir)
	if certErr != nil {
		rep.Results = append(rep.Results, TlsServerResult{ID: "tls_setup", Status: "failed", Error: certErr.Error()})
		return rep, true
	}

	type tlsSpec struct {
		ServerSpec
		h2        bool
		rootCAs   *x509.CertPool
		extraArgs []string
	}
	specs := []tlsSpec{
		{
			ServerSpec: ServerSpec{
				ID:           "shimu_tls",
				Label:        "Shimu (`shimu.net.tls_server`, P-256 TLS 1.3)",
				Kind:         "binary",
				ArtifactPath: filepath.Join("bin", "shimu_tls"),
			},
			h2: true,
		},
		{
			ServerSpec: ServerSpec{
				ID:           "go_tls",
				Label:        "Go (`crypto/tls` + `net/http`, P-256 TLS 1.3)",
				Kind:         "binary",
				ArtifactPath: filepath.Join("bin", "go_tls"),
			},
			h2: true,
		},
		{
			ServerSpec: ServerSpec{
				ID:           "node_tls",
				Label:        fmt.Sprintf("Node %s (`node:https`, P-256 TLS 1.3)", strings.TrimSpace(host.NodeVer)),
				Kind:         "node",
				ArtifactPath: filepath.Join("servers", "node_tls", "server.mjs"),
			},
			h2:        false,
			rootCAs:   nil, // equal TLS 1.3 + P-256 VerifyConnection policy across all 3 servers
			extraArgs: []string{"--cert", nodeCertPath, "--key", nodeKeyPath},
		},
	}

	anyFailed := false
	for _, ts := range specs {
		sr := TlsServerResult{
			ID:          ts.ID,
			Label:       ts.Label,
			H2Supported: ts.h2,
		}
		if ts.Kind == "node" && nodeBin == "" {
			sr.Status = "unmeasured"
			sr.Error = "node not found"
			rep.Results = append(rep.Results, sr)
			continue
		}
		fullPath := filepath.Join(root, ts.ArtifactPath)
		fi, err := os.Stat(fullPath)
		if err != nil {
			sr.Status = "failed"
			sr.Error = fmt.Sprintf("artifact missing: %s", fullPath)
			anyFailed = true
			rep.Results = append(rep.Results, sr)
			continue
		}
		sr.ArtifactBytes = fi.Size()
		if ts.Kind == "node" {
			if nfi, err := os.Stat(nodeBin); err == nil {
				sr.RuntimeBytes = nfi.Size()
			}
		}

		fmt.Fprintf(stdoutErrWriter(), "benchmarking %s (TLS 1.3)...\n", ts.ID)
		csRes, lastCS, err := measureTlsColdStart(ctx, ts.ServerSpec, root, nodeBin, p.HealthTxt, ts.rootCAs, coldRuns, ts.extraArgs...)
		if err != nil {
			sr.Status = "failed"
			sr.Error = fmt.Sprintf("cold start: %v", err)
			anyFailed = true
			rep.Results = append(rep.Results, sr)
			continue
		}
		sr.ColdStart = csRes
		sr.TLS13Version = tls.VersionName(lastCS.Version)
		sr.CipherSuite = tls.CipherSuiteName(lastCS.CipherSuite)
		sr.H1ALPN = lastCS.NegotiatedProtocol

		rs, err := startServer(ctx, ts.ServerSpec, root, nodeBin, time.Now().Add(readyTimeout), ts.extraArgs...)
		if err != nil {
			sr.Status = "failed"
			sr.Error = fmt.Sprintf("start: %v", err)
			anyFailed = true
			rep.Results = append(rep.Results, sr)
			continue
		}
		sr.RootH1Close = runTlsH1CloseBench(rs, "/", "text/html; charset=utf-8", p.IndexHTML, ts.rootCAs, h1Workers, h1ReqsPerW)
		sr.JSONH1Close = runTlsH1CloseBench(rs, "/api/json", "application/json", p.APIJSON, ts.rootCAs, h1Workers, h1ReqsPerW)
		if ts.h2 {
			alpn, h2Res := runTlsH2PersistBench(rs, "/", "text/html; charset=utf-8", p.IndexHTML, ts.rootCAs, h2Reqs)
			sr.H2ALPN = alpn
			sr.RootH2Persist = h2Res
		}
		rs.Stop()

		h2OK := !ts.h2 || sr.RootH2Persist.Complete
		sr.ExactAll = sr.RootH1Close.PayloadMatch && sr.JSONH1Close.PayloadMatch && (!ts.h2 || sr.RootH2Persist.PayloadMatch)
		sr.MeasurementsOK = sr.RootH1Close.Complete && sr.JSONH1Close.Complete && h2OK && sr.ExactAll
		if sr.MeasurementsOK {
			sr.Status = "ok"
		} else {
			sr.Status = "failed"
			for _, msg := range []string{sr.RootH1Close.Error, sr.JSONH1Close.Error, sr.RootH2Persist.Error} {
				if msg != "" {
					sr.Error = msg
					break
				}
			}
			anyFailed = true
		}
		rep.Results = append(rep.Results, sr)
	}
	return rep, anyFailed
}

func formatTlsMarkdown(rep TlsReport) string {
	var b strings.Builder
	mode := "full"
	if rep.Quick {
		mode = "quick"
	}
	fmt.Fprintf(&b, "### Cross-Framework HTTPS (TLS 1.3 + P-256) Scoreboard (%s)\n\n", mode)
	fmt.Fprintf(&b, "- **Host**: %s/%s, %d CPUs\n", rep.Host.OS, rep.Host.Arch, rep.Host.NumCPU)
	fmt.Fprintf(&b, "- **TLS Policy**: strict `TLS 1.3` (`tls.VersionTLS13`) with ephemeral runtime P-256 ECDSA certificates (zero expiring certs on disk)\n")
	fmt.Fprintf(&b, "- **Workload**: %d cold starts (median) | HTTPS/1.1 full-handshake (`Connection: close`) %dw x %d reqs (%d/endpoint) | HTTPS/2 (ALPN `h2`) persistent %d reqs on `/`\n\n",
		rep.ColdStartRuns, rep.H1Workers, rep.H1ReqsPerW, rep.H1Workers*rep.H1ReqsPerW, rep.H2Reqs)

	b.WriteString("| Runtime | Disk Size | Cold Start (p50) | TLS / Cipher | `/` H1 close req/s (p50/p99 µs) | `/api/json` H1 close req/s (p50/p99 µs) | `/` H2 persist req/s (p50/p99 µs) | Exact |\n")
	b.WriteString("| --- | ---: | ---: | --- | ---: | ---: | ---: | :---: |\n")
	for _, r := range rep.Results {
		if r.Status == "unmeasured" {
			fmt.Fprintf(&b, "| %s | — | — | — | unmeasured | — | — | — |\n", r.Label)
			continue
		}
		disk := fmtBytes(r.ArtifactBytes)
		if r.RuntimeBytes > 0 {
			disk = fmt.Sprintf("%s (+%s runtime)", fmtBytes(r.ArtifactBytes), fmtBytes(r.RuntimeBytes))
		}
		if r.Status != "ok" {
			fmt.Fprintf(&b, "| %s | %s | — | %s | FAIL: %s | — | — | no |\n", r.Label, disk, r.TLS13Version, r.Error)
			continue
		}
		h2Col := "n/a (`node:https` HTTP/1.1)"
		if r.H2Supported {
			h2Col = fmt.Sprintf("%.0f (%.0f/%.0f)", r.RootH2Persist.ReqPerSec, r.RootH2Persist.Latency.P50US, r.RootH2Persist.Latency.P99US)
		}
		fmt.Fprintf(&b, "| %s | %s | %.0f µs | %s / `%s` | %.0f (%.0f/%.0f) | %.0f (%.0f/%.0f) | %s | yes |\n",
			r.Label, disk, r.ColdStart.MedianUS, r.TLS13Version, r.CipherSuite,
			r.RootH1Close.ReqPerSec, r.RootH1Close.Latency.P50US, r.RootH1Close.Latency.P99US,
			r.JSONH1Close.ReqPerSec, r.JSONH1Close.Latency.P50US, r.JSONH1Close.Latency.P99US,
			h2Col,
		)
	}
	return b.String()
}
