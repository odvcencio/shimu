package main

import (
	"bufio"
	"math"
	"strings"
	"testing"
)

func TestReadHTTPResponseValid(t *testing.T) {
	raw := "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Length: 5\r\n\r\nhello"
	hdrBytes, err := readHTTPResponse(bufio.NewReader(strings.NewReader(raw)), "text/html; charset=utf-8", []byte("hello"))
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	wantHdr := len(raw) - 5
	if hdrBytes != wantHdr {
		t.Fatalf("header bytes: got %d want %d", hdrBytes, wantHdr)
	}

	rawJSON := "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\n\r\n{}"
	if _, err := readHTTPResponse(bufio.NewReader(strings.NewReader(rawJSON)), "application/json", []byte("{}")); err != nil {
		t.Fatalf("unexpected json error: %v", err)
	}
}

func TestReadHTTPResponseRejectsMalformed(t *testing.T) {
	cases := []struct {
		name   string
		raw    string
		wantCT string
		body   []byte
	}{
		{
			name:   "status 2000",
			raw:    "HTTP/1.1 2000 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "missing CRLF status line",
			raw:    "HTTP/1.1 200 OK\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "application/jsonp prefix attack",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: application/jsonp\r\nContent-Length: 2\r\n\r\n{}",
			wantCT: "application/json",
			body:   []byte("{}"),
		},
		{
			name:   "missing charset",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 2\r\n\r\nhi",
			wantCT: "text/html; charset=utf-8",
			body:   []byte("hi"),
		},
		{
			name:   "wrong charset",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=iso-8859-1\r\nContent-Length: 2\r\n\r\nhi",
			wantCT: "text/html; charset=utf-8",
			body:   []byte("hi"),
		},
		{
			name:   "duplicate Content-Length",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\r\nContent-Length: 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "duplicate Content-Type",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "transfer-encoding chunked",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nTransfer-Encoding: chunked\r\nContent-Length: 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "huge Content-Length rejected before alloc",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 9999999999\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "body content mismatch",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\r\n\r\nno\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "plus sign in Content-Length",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: +3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "whitespace before header colon",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length : 3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "unterminated quote in charset",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=\"utf-8\r\nContent-Length: 2\r\n\r\nhi",
			wantCT: "text/html; charset=utf-8",
			body:   []byte("hi"),
		},
		{
			name:   "empty quoted charset",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=\"\"\r\nContent-Length: 2\r\n\r\nhi",
			wantCT: "text/html; charset=utf-8",
			body:   []byte("hi"),
		},
		{
			name:   "vertical tab in Content-Length",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length:\v3\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
		{
			name:   "form feed in Content-Length",
			raw:    "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Length: 3\f\r\n\r\nok\n",
			wantCT: "text/plain; charset=utf-8",
			body:   []byte("ok\n"),
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := readHTTPResponse(bufio.NewReader(strings.NewReader(tc.raw)), tc.wantCT, tc.body); err == nil {
				t.Fatalf("expected error for %s, got nil", tc.name)
			}
		})
	}
}

func TestMedian(t *testing.T) {
	if got := median(nil); got != 0 {
		t.Fatalf("empty median: got %v want 0", got)
	}
	if got := median([]float64{42}); got != 42 {
		t.Fatalf("single median: got %v want 42", got)
	}
	if got := median([]float64{10, 20}); math.Abs(got-15) > 1e-9 {
		t.Fatalf("even median: got %v want 15", got)
	}
	if got := median([]float64{10, 20, 100}); got != 20 {
		t.Fatalf("odd median: got %v want 20", got)
	}
}

func TestParseReadyLine(t *testing.T) {
	p, err := parseReadyLine("READY 43210\n")
	if err != nil || p != 43210 {
		t.Fatalf("got (%d, %v), want (43210, nil)", p, err)
	}
	for _, bad := range []string{"", "OK 8080\n", "READY 0\n", "READY 70000\n", "READY abc\n"} {
		if _, err := parseReadyLine(bad); err == nil {
			t.Fatalf("expected error for %q", bad)
		}
	}
}

func TestFormatNodeLabel(t *testing.T) {
	if got := formatNodeLabel("v22.23.4"); got != "Node v22.23.4 `node:http`" {
		t.Fatalf("got %q", got)
	}
	if got := formatNodeLabel("v26.12.1"); got != "Node v26.12.1 `node:http`" {
		t.Fatalf("got %q", got)
	}
}

func TestFormatMarkdownShowsBuildFlagsWithoutKudaVersion(t *testing.T) {
	rep := Report{
		Host: HostInfo{
			OS:              "linux",
			Arch:            "amd64",
			NumCPU:          8,
			GoVer:           "go1.25.1",
			KudaVer:         "",
			ShimuIOMode:     "uring",
			ShimuBuildFlags: "-O2 --io=uring",
			ManifestFound:   true,
		},
		PayloadBytes: map[string]int{"/": 512, "/api/json": 185, "/health": 3},
	}
	md := formatMarkdown(rep)
	if !strings.Contains(md, "-O2 --io=uring") {
		t.Fatalf("expected build flags in markdown even when KudaVer is empty, got:\n%s", md)
	}
	if !strings.Contains(md, "runtime ring backend not probed") {
		t.Fatalf("expected compiled vs runtime distinction in markdown, got:\n%s", md)
	}
}

func TestWsFanoutHelpers(t *testing.T) {
	// RFC 6455 test vector accept key.
	wantAccept := "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="
	if got := expectedWsAccept(wsTestKey); got != wantAccept {
		t.Fatalf("unexpected accept key: %q", got)
	}
	// Canonical KDB1 binary frame round-trip through readWsBinaryFrame + validateKdb1Payload.
	payload := buildCanonicalKdb1Payload(7)
	var frame [2 + kdb1PayloadLen]byte
	frame[0] = 0x82 // FIN + binary opcode 2
	frame[1] = kdb1PayloadLen
	copy(frame[2:], payload[:])
	var out [128]byte
	n, err := readWsBinaryFrame(bufio.NewReader(strings.NewReader(string(frame[:]))), out[:])
	if err != nil || n != kdb1PayloadLen {
		t.Fatalf("readWsBinaryFrame: n=%d err=%v", n, err)
	}
	if err := validateKdb1Payload(out[:n], 7); err != nil {
		t.Fatalf("validateKdb1Payload failed: %v", err)
	}
	if err := validateKdb1Payload(out[:n], 8); err == nil {
		t.Fatalf("expected rev mismatch error")
	}
	// OpHeader corruption must be rejected (no skipped header bytes).
	corrupt := out
	corrupt[12] ^= 0x01
	if err := validateKdb1Payload(corrupt[:n], 7); err == nil {
		t.Fatalf("expected OpHeader mismatch error")
	}
	// Non-minimal 16-bit extended length must be rejected.
	nonMinimal := []byte{0x82, 126, 0, 64}
	nonMinimal = append(nonMinimal, payload[:]...)
	if _, err := readWsBinaryFrame(bufio.NewReader(strings.NewReader(string(nonMinimal))), out[:]); err == nil {
		t.Fatalf("expected error for non-minimal 16-bit ws length")
	}
	// Upgrade response validation requires Upgrade: websocket, Connection: Upgrade, and Sec-WebSocket-Accept.
	goodUpgrade := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + wantAccept + "\r\n\r\n"
	if err := validateWsUpgradeResponse(bufio.NewReader(strings.NewReader(goodUpgrade)), wantAccept); err != nil {
		t.Fatalf("good upgrade rejected: %v", err)
	}
	noUpgrade := "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + wantAccept + "\r\n\r\n"
	if err := validateWsUpgradeResponse(bufio.NewReader(strings.NewReader(noUpgrade)), wantAccept); err == nil {
		t.Fatalf("expected error for missing Upgrade header")
	}
	noConn := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: " + wantAccept + "\r\n\r\n"
	if err := validateWsUpgradeResponse(bufio.NewReader(strings.NewReader(noConn)), wantAccept); err == nil {
		t.Fatalf("expected error for missing Connection header")
	}
	badStatus := "HTTP/1.1 1010 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + wantAccept + "\r\n\r\n"
	if err := validateWsUpgradeResponse(bufio.NewReader(strings.NewReader(badStatus)), wantAccept); err == nil {
		t.Fatalf("expected error for status 1010")
	}
	dupAccept := "HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + wantAccept + "\r\nSec-WebSocket-Accept: " + wantAccept + "\r\n\r\n"
	if err := validateWsUpgradeResponse(bufio.NewReader(strings.NewReader(dupAccept)), wantAccept); err == nil {
		t.Fatalf("expected error for duplicate Sec-WebSocket-Accept")
	}
	tiers, err := parseClientTiers("64,256,1024")
	if err != nil || len(tiers) != 3 || tiers[0] != 64 || tiers[2] != 1024 {
		t.Fatalf("parseClientTiers: %v %v", tiers, err)
	}
	if _, err := parseClientTiers("0"); err == nil {
		t.Fatalf("expected error for tier 0")
	}
}

func TestAggregateColdBurstsMedian(t *testing.T) {
	rounds := []ColdBurstResult{
		{Path: "/health", Connections: 128, Attempted: 128, Completed: 128, Complete: true, PayloadMatch: true, ReqPerSec: 1000, ElapsedMS: 128, LaunchSkewMaxUS: 900, Latency: LatencyStats{MinUS: 800, P50US: 5000, P95US: 8000, P99US: 9000, MaxUS: 10000}},
		{Path: "/health", Connections: 128, Attempted: 128, Completed: 128, Complete: true, PayloadMatch: true, ReqPerSec: 3000, ElapsedMS: 42, LaunchSkewMaxUS: 500, Latency: LatencyStats{MinUS: 400, P50US: 2000, P95US: 4000, P99US: 5000, MaxUS: 5500}},
		{Path: "/health", Connections: 128, Attempted: 128, Completed: 128, Complete: true, PayloadMatch: true, ReqPerSec: 2000, ElapsedMS: 64, LaunchSkewMaxUS: 700, Latency: LatencyStats{MinUS: 600, P50US: 3500, P95US: 6000, P99US: 7000, MaxUS: 7500}},
	}
	agg := aggregateColdBursts(rounds)
	if !agg.Complete || agg.Rounds != 3 {
		t.Fatalf("unexpected agg state: complete=%v rounds=%d", agg.Complete, agg.Rounds)
	}
	if agg.ReqPerSec != 2000 || agg.MinReqPerSec != 1000 || agg.MaxReqPerSec != 3000 {
		t.Fatalf("rps stats: got med=%.0f min=%.0f max=%.0f", agg.ReqPerSec, agg.MinReqPerSec, agg.MaxReqPerSec)
	}
	if agg.MedianP99US != 7000 || agg.Latency.P99US != 7000 {
		t.Fatalf("p99 median: got %.0f / %.0f want 7000", agg.MedianP99US, agg.Latency.P99US)
	}
	if agg.MedianSkewUS != 700 || agg.LaunchSkewMaxUS != 700 {
		t.Fatalf("skew median: got %.0f / %.0f want 700", agg.MedianSkewUS, agg.LaunchSkewMaxUS)
	}
	if !(agg.Latency.MinUS <= agg.Latency.P50US && agg.Latency.P50US <= agg.Latency.P95US && agg.Latency.P95US <= agg.Latency.P99US && agg.Latency.P99US <= agg.Latency.MaxUS) {
		t.Fatalf("incoherent median latency percentiles: %+v", agg.Latency)
	}
	if agg.Latency.P50US != 3500 || agg.Latency.MaxUS != 7500 {
		t.Fatalf("expected latency from median throughput round (2000 rps), got %+v", agg.Latency)
	}
}

func TestGenerateTempP256CertPEM(t *testing.T) {
	dir := t.TempDir()
	certPath, keyPath, pool, err := generateTempP256CertPEM(dir)
	if err != nil {
		t.Fatalf("generateTempP256CertPEM: %v", err)
	}
	if certPath == "" || keyPath == "" || pool == nil {
		t.Fatalf("expected non-empty cert, key, and pool")
	}
}
