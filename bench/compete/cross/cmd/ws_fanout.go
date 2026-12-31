package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"fmt"
	"io"
	"net"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const (
	wsGUID         = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	wsTestKey      = "dGhlIHNhbXBsZSBub25jZQ=="
	kdb1Magic      = uint32(0x3142444b)
	kdb1PayloadLen = 64
	maxWsRounds    = 10000
)

type WsFanoutTierResult struct {
	Clients         int          `json:"clients"`
	Rounds          int          `json:"rounds"`
	ExpectedFrames  int          `json:"expected_frames"`
	DeliveredFrames int          `json:"delivered_frames"`
	FailedFrames    int          `json:"failed_frames"`
	ExactMatch      bool         `json:"exact_match"`
	Complete        bool         `json:"complete"`
	ElapsedMS       float64      `json:"elapsed_ms"`
	DeliveriesPerS  float64      `json:"deliveries_per_sec"`
	FanoutLatency   LatencyStats `json:"fanout_latency"`
	Error           string       `json:"error,omitempty"`
}

type WsFanoutServerResult struct {
	ID     string               `json:"id"`
	Label  string               `json:"label"`
	Status string               `json:"status"`
	Error  string               `json:"error,omitempty"`
	Tiers  []WsFanoutTierResult `json:"tiers"`
}

type WsFanoutReport struct {
	Timestamp string                 `json:"timestamp"`
	Quick     bool                   `json:"quick"`
	Rounds    int                    `json:"rounds"`
	Tiers     []int                  `json:"tiers"`
	Host      HostInfo               `json:"host"`
	Results   []WsFanoutServerResult `json:"results"`
}

func expectedWsAccept(key string) string {
	h := sha1.New()
	_, _ = h.Write([]byte(key))
	_, _ = h.Write([]byte(wsGUID))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

func buildCanonicalKdb1Payload(rev uint32) [kdb1PayloadLen]byte {
	var out [kdb1PayloadLen]byte
	binary.LittleEndian.PutUint32(out[0:4], kdb1Magic)
	out[4] = 1
	out[5] = 0x10
	binary.LittleEndian.PutUint16(out[6:8], 1)
	binary.LittleEndian.PutUint32(out[8:12], rev)
	binary.LittleEndian.PutUint32(out[12:16], 0x01020304) // target_id
	binary.LittleEndian.PutUint32(out[16:20], 36)         // val_len
	binary.LittleEndian.PutUint16(out[20:22], 4)          // key_len
	out[22] = 1                                           // KDB_TEXT
	out[23] = 0                                           // flags
	copy(out[24:28], "node")
	for i := 0; i < 36; i++ {
		out[28+i] = byte(65 + (i % 26))
	}
	return out
}

func validateKdb1Payload(payload []byte, wantRev uint32) error {
	want := buildCanonicalKdb1Payload(wantRev)
	if len(payload) != len(want) {
		return fmt.Errorf("KDB1 length mismatch: got %d want %d", len(payload), len(want))
	}
	if !bytes.Equal(payload, want[:]) {
		return fmt.Errorf("KDB1 canonical byte mismatch for rev %d", wantRev)
	}
	return nil
}

func readWsBinaryFrame(br *bufio.Reader, out []byte) (int, error) {
	var hdr [2]byte
	if _, err := io.ReadFull(br, hdr[:]); err != nil {
		return 0, err
	}
	if hdr[0] != 0x82 {
		return 0, fmt.Errorf("unexpected ws header byte 0: 0x%02x", hdr[0])
	}
	if (hdr[1] & 0x80) != 0 {
		return 0, fmt.Errorf("server ws frame must be unmasked")
	}
	length := int(hdr[1] & 0x7f)
	if length == 126 {
		var ext [2]byte
		if _, err := io.ReadFull(br, ext[:]); err != nil {
			return 0, err
		}
		length = int(binary.BigEndian.Uint16(ext[:]))
		if length < 126 {
			return 0, fmt.Errorf("non-minimal 16-bit ws length: %d", length)
		}
	} else if length == 127 {
		return 0, fmt.Errorf("unexpected 64-bit ws length in KDB1 fanout")
	}
	if length > len(out) {
		return 0, fmt.Errorf("ws payload too large: %d > %d", length, len(out))
	}
	if _, err := io.ReadFull(br, out[:length]); err != nil {
		return 0, err
	}
	return length, nil
}

func headerHasToken(val, token string) bool {
	for _, part := range strings.Split(val, ",") {
		if strings.EqualFold(strings.TrimSpace(part), token) {
			return true
		}
	}
	return false
}

func validateWsUpgradeResponse(br *bufio.Reader, wantAccept string) error {
	status, err := br.ReadString('\n')
	if err != nil {
		return err
	}
	statusTrim := strings.TrimSuffix(status, "\r\n")
	if statusTrim != "HTTP/1.1 101" && !strings.HasPrefix(statusTrim, "HTTP/1.1 101 ") {
		return fmt.Errorf("bad ws upgrade status: %q", strings.TrimSpace(status))
	}
	seenAccept := false
	gotAccept := ""
	gotUpgrade := false
	gotConnection := false
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return err
		}
		trimmed := strings.TrimSuffix(line, "\r\n")
		if trimmed == "" {
			break
		}
		if colon := strings.IndexByte(trimmed, ':'); colon > 0 {
			k := strings.TrimSpace(trimmed[:colon])
			v := strings.TrimSpace(trimmed[colon+1:])
			switch {
			case strings.EqualFold(k, "sec-websocket-accept"):
				if seenAccept {
					return fmt.Errorf("duplicate Sec-WebSocket-Accept header")
				}
				seenAccept = true
				gotAccept = v
			case strings.EqualFold(k, "upgrade"):
				gotUpgrade = strings.EqualFold(v, "websocket")
			case strings.EqualFold(k, "connection"):
				gotConnection = gotConnection || headerHasToken(v, "upgrade")
			}
		}
	}
	if !gotUpgrade {
		return fmt.Errorf("missing or invalid Upgrade: websocket header")
	}
	if !gotConnection {
		return fmt.Errorf("missing or invalid Connection: Upgrade header")
	}
	if gotAccept != wantAccept {
		return fmt.Errorf("bad Sec-WebSocket-Accept: got %q want %q", gotAccept, wantAccept)
	}
	return nil
}

func dialWsUpgrade(addr, wantAccept string, deadline time.Time) (net.Conn, *bufio.Reader, error) {
	conn, err := net.DialTimeout("tcp", addr, time.Until(deadline))
	if err != nil {
		return nil, nil, err
	}
	if tcp, ok := conn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	_ = conn.SetDeadline(deadline)
	req := "GET /ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: " + wsTestKey + "\r\n\r\n"
	if _, err := conn.Write([]byte(req)); err != nil {
		_ = conn.Close()
		return nil, nil, err
	}
	br := bufio.NewReaderSize(conn, 256)
	if err := validateWsUpgradeResponse(br, wantAccept); err != nil {
		_ = conn.Close()
		return nil, nil, err
	}
	return conn, br, nil
}

func readPlainIntResponse(br *bufio.Reader) (int, error) {
	status, err := br.ReadString('\n')
	if err != nil {
		return 0, err
	}
	if !strings.HasPrefix(status, "HTTP/1.1 200") {
		return 0, fmt.Errorf("bad ctrl status: %q", strings.TrimSpace(status))
	}
	cl := -1
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return 0, err
		}
		trimmed := strings.TrimSuffix(line, "\r\n")
		if trimmed == "" {
			break
		}
		if colon := strings.IndexByte(trimmed, ':'); colon > 0 {
			if strings.EqualFold(strings.TrimSpace(trimmed[:colon]), "content-length") {
				cl, _ = strconv.Atoi(strings.TrimSpace(trimmed[colon+1:]))
			}
		}
	}
	if cl < 0 || cl > 64 {
		return 0, fmt.Errorf("bad ctrl content-length: %d", cl)
	}
	body := make([]byte, cl)
	if _, err := io.ReadFull(br, body); err != nil {
		return 0, err
	}
	return strconv.Atoi(strings.TrimSpace(string(body)))
}

func runWsFanoutTier(ctx context.Context, spec ServerSpec, root, nodeBin string, clients, rounds int) WsFanoutTierResult {
	res := WsFanoutTierResult{
		Clients:        clients,
		Rounds:         rounds,
		ExpectedFrames: clients * rounds,
		ExactMatch:     true,
	}
	if rounds < 1 || rounds > maxWsRounds {
		res.Error = fmt.Sprintf("invalid ws rounds %d (must be 1..%d)", rounds, maxWsRounds)
		return res
	}

	rs, err := startServer(ctx, spec, root, nodeBin, time.Now().Add(readyTimeout))
	if err != nil {
		res.Error = fmt.Sprintf("start: %v", err)
		return res
	}
	defer rs.Stop()

	wantAccept := expectedWsAccept(wsTestKey)
	conns := make([]net.Conn, 0, clients)
	readers := make([]*bufio.Reader, 0, clients)
	defer func() {
		for _, c := range conns {
			_ = c.Close()
		}
	}()

	for i := 0; i < clients; i++ {
		c, br, err := dialWsUpgrade(rs.addr, wantAccept, time.Now().Add(5*time.Second))
		if err != nil {
			res.Error = fmt.Sprintf("upgrade client %d/%d: %v", i, clients, err)
			return res
		}
		_ = c.SetDeadline(time.Time{})
		conns = append(conns, c)
		readers = append(readers, br)
	}

	ctrlConn, err := net.DialTimeout("tcp", rs.addr, 3*time.Second)
	if err != nil {
		res.Error = fmt.Sprintf("ctrl dial: %v", err)
		return res
	}
	defer ctrlConn.Close()
	if tcp, ok := ctrlConn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	ctrlBR := bufio.NewReaderSize(ctrlConn, 512)

	// Confirm server registered all N upgraded clients via /count before round 1.
	_ = ctrlConn.SetDeadline(time.Now().Add(5 * time.Second))
	if _, err := ctrlConn.Write([]byte("GET /count HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n")); err != nil {
		_ = ctrlConn.Close()
		res.Error = fmt.Sprintf("count probe write: %v", err)
		return res
	}
	gotCount, err := readPlainIntResponse(ctrlBR)
	_ = ctrlConn.Close()
	if err != nil || gotCount != clients {
		res.Error = fmt.Sprintf("client count mismatch: got %d want %d (err=%v)", gotCount, clients, err)
		return res
	}

	// Open persistent control socket for trigger rounds.
	ctrlConn, err = net.DialTimeout("tcp", rs.addr, 3*time.Second)
	if err != nil {
		res.Error = fmt.Sprintf("ctrl reopen: %v", err)
		return res
	}
	defer ctrlConn.Close()
	if tcp, ok := ctrlConn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	ctrlBR = bufio.NewReaderSize(ctrlConn, 512)

	// Reader goroutines read `rounds` frames sequentially and notify per-round completion.
	roundChs := make([]chan struct{}, rounds)
	roundLeft := make([]atomic.Int64, rounds)
	for r := 0; r < rounds; r++ {
		roundChs[r] = make(chan struct{})
		roundLeft[r].Store(int64(clients))
	}

	var delivered atomic.Int64
	var failed atomic.Int64
	var mismatch atomic.Bool
	var firstErr atomic.Value
	var wg sync.WaitGroup
	wg.Add(clients)
	for i := 0; i < clients; i++ {
		go func(id int, c net.Conn, br *bufio.Reader) {
			defer wg.Done()
			var buf [128]byte
			for r := 0; r < rounds; r++ {
				_ = c.SetReadDeadline(time.Now().Add(10 * time.Second))
				n, err := readWsBinaryFrame(br, buf[:])
				if err != nil {
					failed.Add(int64(rounds - r))
					firstErr.CompareAndSwap(nil, fmt.Sprintf("client %d round %d read: %v", id, r, err))
					for rem := r; rem < rounds; rem++ {
						if roundLeft[rem].Add(-1) == 0 {
							close(roundChs[rem])
						}
					}
					return
				}
				if err := validateKdb1Payload(buf[:n], uint32(r+1)); err != nil {
					mismatch.Store(true)
					failed.Add(1)
					firstErr.CompareAndSwap(nil, fmt.Sprintf("client %d round %d validate: %v", id, r, err))
				} else {
					delivered.Add(1)
				}
				if roundLeft[r].Add(-1) == 0 {
					close(roundChs[r])
				}
			}
		}(i, conns[i], readers[i])
	}

	samples := make([]float64, 0, rounds)
	tTotalStart := time.Now()
	for r := 0; r < rounds; r++ {
		rev := r + 1
		req := fmt.Sprintf("GET /trigger?rev=%d HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: keep-alive\r\n\r\n", rev)
		t0 := time.Now()
		_ = ctrlConn.SetDeadline(time.Now().Add(10 * time.Second))
		if _, err := ctrlConn.Write([]byte(req)); err != nil {
			res.Error = fmt.Sprintf("trigger round %d write: %v", rev, err)
			break
		}
		sentCount, err := readPlainIntResponse(ctrlBR)
		if err != nil || sentCount != clients {
			res.Error = fmt.Sprintf("trigger round %d ack: got %d want %d (err=%v)", rev, sentCount, clients, err)
			break
		}
		<-roundChs[r]
		samples = append(samples, float64(time.Since(t0).Nanoseconds())/1000.0)
	}
	totalElapsed := time.Since(tTotalStart)
	wg.Wait()

	// Graceful shutdown hint before defer rs.Stop().
	_, _ = ctrlConn.Write([]byte("GET /quit HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"))

	res.DeliveredFrames = int(delivered.Load())
	res.FailedFrames = int(failed.Load())
	res.ExactMatch = !mismatch.Load()
	if res.Error == "" {
		if v := firstErr.Load(); v != nil {
			res.Error = v.(string)
		}
	}
	res.Complete = res.DeliveredFrames == res.ExpectedFrames && res.FailedFrames == 0 && res.ExactMatch && res.Error == ""
	if res.Complete {
		res.ElapsedMS = float64(totalElapsed.Nanoseconds()) / 1e6
		if totalElapsed > 0 {
			res.DeliveriesPerS = float64(res.DeliveredFrames) / totalElapsed.Seconds()
		}
		res.FanoutLatency = computeStats(samples)
	}
	return res
}

func runWsFanoutSuite(ctx context.Context, root, nodeBin string, host HostInfo, quick bool, tiers []int, rounds int) (WsFanoutReport, bool) {
	specs := []ServerSpec{
		{
			ID:           "shimu_ws",
			Label:        "Shimu (`shimu.net.ws` `ShardedHub`)",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "shimu_ws"),
		},
		{
			ID:           "rust_ws",
			Label:        "Rust (`tokio` TCP + RFC 6455 WS)",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "rust_ws"),
		},
		{
			ID:           "go_ws",
			Label:        "Go (`net` TCP + RFC 6455 WS)",
			Kind:         "binary",
			ArtifactPath: filepath.Join("bin", "go_ws"),
		},
		{
			ID:           "node_ws",
			Label:        fmt.Sprintf("Node %s (`node:net` RFC 6455 WS)", strings.TrimSpace(host.NodeVer)),
			Kind:         "node",
			ArtifactPath: filepath.Join("servers", "node_ws", "server.mjs"),
		},
	}

	rep := WsFanoutReport{
		Timestamp: time.Now().UTC().Format(time.RFC3339),
		Quick:     quick,
		Rounds:    rounds,
		Tiers:     tiers,
		Host:      host,
	}

	anyFailed := false
	for _, spec := range specs {
		sr := WsFanoutServerResult{
			ID:     spec.ID,
			Label:  spec.Label,
			Status: "ok",
		}
		if spec.Kind == "node" && nodeBin == "" {
			sr.Status = "unmeasured"
			sr.Error = "node not found"
			rep.Results = append(rep.Results, sr)
			continue
		}
		for _, c := range tiers {
			fmt.Fprintf(stdoutErrWriter(), "benchmarking %s ws-fanout c=%d rounds=%d...\n", spec.ID, c, rounds)
			tr := runWsFanoutTier(ctx, spec, root, nodeBin, c, rounds)
			if !tr.Complete {
				sr.Status = "failed"
				if sr.Error == "" {
					sr.Error = fmt.Sprintf("c=%d: %s", c, tr.Error)
				}
				anyFailed = true
			}
			sr.Tiers = append(sr.Tiers, tr)
		}
		rep.Results = append(rep.Results, sr)
	}
	return rep, anyFailed
}

func formatWsFanoutMarkdown(rep WsFanoutReport) string {
	var b strings.Builder
	mode := "full"
	if rep.Quick {
		mode = "quick"
	}
	fmt.Fprintf(&b, "### Cross-Framework WebSocket `KDB1` Broadcast Fanout Scoreboard (%s)\n\n", mode)
	fmt.Fprintf(&b, "- **Host**: %s/%s, %d CPUs\n", rep.Host.OS, rep.Host.Arch, rep.Host.NumCPU)
	fmt.Fprintf(&b, "- **Payload**: `64 B` valid `KDB1` binary frame (`version=1`, `flags=0x10`, `op_count=1`, `KDB_TEXT`, monotonic `rev`)\n")
	fmt.Fprintf(&b, "- **Workload**: %d sequential synchronous broadcast rounds per tier (pre-encoded RFC 6455 binary frame per round, validated end-to-end on every client socket)\n\n", rep.Rounds)

	b.WriteString("| Runtime | ")
	for _, c := range rep.Tiers {
		fmt.Fprintf(&b, "%d clients (deliv/s, p50/p99 µs) | ", c)
	}
	b.WriteString("Exact |\n| --- |")
	for range rep.Tiers {
		b.WriteString(" ---: |")
	}
	b.WriteString(" :---: |\n")

	for _, r := range rep.Results {
		if r.Status == "unmeasured" {
			fmt.Fprintf(&b, "| %s |", r.Label)
			for range rep.Tiers {
				b.WriteString(" unmeasured |")
			}
			b.WriteString(" — |\n")
			continue
		}
		fmt.Fprintf(&b, "| %s |", r.Label)
		allExact := true
		for _, t := range r.Tiers {
			if !t.Complete {
				allExact = false
				fmt.Fprintf(&b, " FAIL (%d/%d) |", t.DeliveredFrames, t.ExpectedFrames)
			} else {
				fmt.Fprintf(&b, " %.0f (%.0f/%.0f) |", t.DeliveriesPerS, t.FanoutLatency.P50US, t.FanoutLatency.P99US)
			}
		}
		if allExact {
			b.WriteString(" yes |\n")
		} else {
			b.WriteString(" no |\n")
		}
	}
	return b.String()
}

func parseClientTiers(raw string) ([]int, error) {
	parts := strings.Split(raw, ",")
	tiers := make([]int, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		n, err := strconv.Atoi(p)
		if err != nil || n < 1 || n > 4096 {
			return nil, fmt.Errorf("invalid ws client tier %q (must be 1..4096)", p)
		}
		tiers = append(tiers, n)
	}
	if len(tiers) == 0 {
		return nil, fmt.Errorf("empty --ws-clients list")
	}
	return tiers, nil
}
