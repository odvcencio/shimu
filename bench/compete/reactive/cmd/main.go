package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha1"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math"
	"net"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const (
	wsGUID         = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
	wsTestKey      = "dGhlIHNhbXBsZSBub25jZQ=="
	kdb1Magic      = uint32(0x3142444b)
	kdb1Version    = uint8(1)
	kdb1FlagRev    = uint8(0x10)
	kdbOpText      = uint8(1)
	walMagic       = uint32(0x314c4157)
	fnvOffset32    = uint32(2166136261)
	fnvPrime32     = uint32(16777619)
	walRecordBytes = int64(24)
	readyTimeout   = 10 * time.Second
	roundTimeout   = 5 * time.Second
	maxStderrBytes = 4096
)

type ServerSpec struct {
	ID       string
	Label    string
	WireMode string // "kdb1" or "json"
	BinRel   string // relative to root; empty for node
	Script   string // relative to root for node
}

type BuildManifest struct {
	BuiltAt         string `json:"built_at"`
	KudaBin         string `json:"kuda_bin"`
	KudaVersion     string `json:"kuda_version"`
	ShimuIOMode     string `json:"shimu_io_mode"`
	ShimuBuildFlags string `json:"shimu_build_flags"`
	GoVersion       string `json:"go_version"`
	RustcVersion    string `json:"rustc_version"`
	NodeBin         string `json:"node_bin"`
	NodeVersion     string `json:"node_version"`
}

type HostInfo struct {
	OS         string `json:"os"`
	Arch       string `json:"arch"`
	CPUs       int    `json:"cpus"`
	CPUModel   string `json:"cpu_model"`
	GoVersion  string `json:"go_version"`
	KudaVer    string `json:"kuda_version,omitempty"`
	ShimuFlags string `json:"shimu_build_flags,omitempty"`
	RustVer    string `json:"rustc_version,omitempty"`
	NodeVer    string `json:"node_version,omitempty"`
}

type LatencyStats struct {
	P50US float64 `json:"p50_us"`
	P95US float64 `json:"p95_us"`
	P99US float64 `json:"p99_us"`
	MinUS float64 `json:"min_us"`
	MaxUS float64 `json:"max_us"`
}

type TierResult struct {
	Clients          int          `json:"clients"`
	Warmup           int          `json:"warmup"`
	Mutations        int          `json:"mutations"`
	VerifiedFrames   int          `json:"verified_frames"`
	ExpectedFrames   int          `json:"expected_frames"`
	ExactMatch       bool         `json:"exact_match"`
	WALBytes         int64        `json:"wal_bytes"`
	ExpectedWALBytes int64        `json:"expected_wal_bytes"`
	ElapsedMS        float64      `json:"elapsed_ms"`
	MutationsPerSec  float64      `json:"mutations_per_sec"`
	Latency          LatencyStats `json:"latency_us"`
	WireBytesAvg     float64      `json:"wire_bytes_per_update_avg"`
	WireBytesMin     int          `json:"wire_bytes_per_update_min"`
	WireBytesMax     int          `json:"wire_bytes_per_update_max"`
	PayloadBytesAvg  float64      `json:"payload_bytes_per_update_avg"`
	PeakRSSKiB       *int64       `json:"peak_rss_kib"`
	Error            string       `json:"error,omitempty"`
}

type ServerResult struct {
	ID            string       `json:"id"`
	Label         string       `json:"label"`
	WireMode      string       `json:"wire_mode"`
	DiskBytes     int64        `json:"disk_bytes"`
	RuntimeBytes  int64        `json:"runtime_bytes,omitempty"`
	Durability    string       `json:"durability"`
	Status        string       `json:"status"`
	Error         string       `json:"error,omitempty"`
	Tiers         []TierResult `json:"tiers"`
}

type Report struct {
	Timestamp  string         `json:"timestamp"`
	Mode       string         `json:"mode"`
	Durability string         `json:"durability"`
	Quick      bool           `json:"quick"`
	Clients    []int          `json:"clients"`
	Mutations  int            `json:"mutations"`
	Warmup     int            `json:"warmup"`
	Host       HostInfo       `json:"host"`
	Results    []ServerResult `json:"results"`
}

type MutateResponse struct {
	Rev    uint64 `json:"rev"`
	Total  int64  `json:"total"`
	Parity string `json:"parity"`
	Sent   int    `json:"sent"`
}

type JsonDiffPayload struct {
	Rev    uint64 `json:"rev"`
	Total  int64  `json:"total"`
	Parity string `json:"parity"`
}

type Kdb1Decoded struct {
	Version   uint8
	Flags     uint8
	Rev       uint32
	OpCount   uint16
	HasTotal  bool
	HasParity bool
	Total     string
	Parity    string
}

type boundedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *boundedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	rem := maxStderrBytes - b.buf.Len()
	if rem > 0 {
		if len(p) > rem {
			b.buf.Write(p[:rem])
		} else {
			b.buf.Write(p)
		}
	}
	return len(p), nil
}

func (b *boundedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()
	return strings.TrimSpace(b.buf.String())
}

type runningServer struct {
	cmd      *exec.Cmd
	addr     string
	pid      int
	stderr   *boundedBuffer
	exitCh   chan error
	walDir   string
	walPath  string
	stopOnce sync.Once
}

func (rs *runningServer) Stop() {
	rs.stopOnce.Do(func() {
		if rs.addr != "" {
			if c, err := net.DialTimeout("tcp", rs.addr, 500*time.Millisecond); err == nil {
				_ = c.SetDeadline(time.Now().Add(500 * time.Millisecond))
				_, _ = c.Write([]byte("GET /quit HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"))
				_, _ = io.Copy(io.Discard, c)
				_ = c.Close()
			}
		}
		select {
		case <-rs.exitCh:
		case <-time.After(1 * time.Second):
			if rs.cmd.Process != nil {
				_ = rs.cmd.Process.Signal(syscall.SIGTERM)
			}
			select {
			case <-rs.exitCh:
			case <-time.After(1 * time.Second):
				if rs.cmd.Process != nil {
					_ = rs.cmd.Process.Kill()
				}
				<-rs.exitCh
			}
		}
		if rs.walDir != "" {
			_ = os.RemoveAll(rs.walDir)
		}
	})
}

func fnv1a32(s string) uint32 {
	h := fnvOffset32
	for i := 0; i < len(s); i++ {
		h ^= uint32(s[i])
		h *= fnvPrime32
	}
	return h
}

func expectedWsAccept(key string) string {
	h := sha1.New()
	_, _ = h.Write([]byte(key))
	_, _ = h.Write([]byte(wsGUID))
	return base64.StdEncoding.EncodeToString(h.Sum(nil))
}

func parityOf(v int64) string {
	if (v & 1) == 0 {
		return "even"
	}
	return "odd"
}

func parseReadyLine(line string) (int, error) {
	line = strings.TrimSpace(line)
	if !strings.HasPrefix(line, "READY ") {
		return 0, fmt.Errorf("unexpected startup line: %q", line)
	}
	p, err := strconv.Atoi(strings.TrimSpace(strings.TrimPrefix(line, "READY ")))
	if err != nil || p < 1 || p > 65535 {
		return 0, fmt.Errorf("invalid port in READY line: %q", line)
	}
	return p, nil
}

func decodeKdb1Frame(payload []byte) (Kdb1Decoded, error) {
	var dec Kdb1Decoded
	if len(payload) < 12 {
		return dec, fmt.Errorf("KDB1 frame too short: %d bytes", len(payload))
	}
	magic := binary.LittleEndian.Uint32(payload[0:4])
	if magic != kdb1Magic {
		return dec, fmt.Errorf("bad KDB1 magic: 0x%08x", magic)
	}
	dec.Version = payload[4]
	dec.Flags = payload[5]
	if dec.Version != kdb1Version {
		return dec, fmt.Errorf("bad KDB1 version: %d", dec.Version)
	}
	if dec.Flags != kdb1FlagRev {
		return dec, fmt.Errorf("unexpected KDB1 flags: 0x%02x (want 0x%02x)", dec.Flags, kdb1FlagRev)
	}
	dec.OpCount = binary.LittleEndian.Uint16(payload[6:8])
	dec.Rev = binary.LittleEndian.Uint32(payload[8:12])
	totalTarget := fnv1a32("total")
	parityTarget := fnv1a32("parity")
	sawTotal := false
	sawParity := false

	pos := 12
	for i := uint16(0); i < dec.OpCount; i++ {
		if len(payload)-pos < 12 {
			return dec, fmt.Errorf("truncated KDB1 op header %d", i)
		}
		targetID := binary.LittleEndian.Uint32(payload[pos : pos+4])
		valLen := int(binary.LittleEndian.Uint32(payload[pos+4 : pos+8]))
		keyLen := int(binary.LittleEndian.Uint16(payload[pos+8 : pos+10]))
		op := payload[pos+10]
		opFlags := payload[pos+11]
		pos += 12
		if op != kdbOpText {
			return dec, fmt.Errorf("unexpected KDB1 op %d", op)
		}
		if opFlags != 0 {
			return dec, fmt.Errorf("unexpected KDB1 op flags 0x%02x", opFlags)
		}
		if keyLen != 0 {
			return dec, fmt.Errorf("expected empty key for KDB_TEXT op, got len=%d", keyLen)
		}
		if valLen < 0 || len(payload)-pos < valLen {
			return dec, fmt.Errorf("truncated KDB1 op body %d", i)
		}
		val := string(payload[pos : pos+valLen])
		pos += valLen
		switch targetID {
		case totalTarget:
			if sawTotal {
				return dec, fmt.Errorf("duplicate KDB1 total op")
			}
			sawTotal = true
			dec.Total = val
		case parityTarget:
			if sawParity {
				return dec, fmt.Errorf("duplicate KDB1 parity op")
			}
			sawParity = true
			dec.Parity = val
		default:
			return dec, fmt.Errorf("unexpected KDB1 target_id 0x%08x", targetID)
		}
	}
	if pos != len(payload) {
		return dec, fmt.Errorf("trailing bytes in KDB1 frame: %d", len(payload)-pos)
	}
	if !sawTotal {
		return dec, fmt.Errorf("missing required KDB1 total op")
	}
	dec.HasTotal = sawTotal
	dec.HasParity = sawParity
	return dec, nil
}

func parseStrictUint64Token(tok json.Token) (uint64, error) {
	num, ok := tok.(json.Number)
	if !ok {
		return 0, fmt.Errorf("expected integer number, got %T", tok)
	}
	return strconv.ParseUint(num.String(), 10, 64)
}

func parseStrictInt64Token(tok json.Token) (int64, error) {
	num, ok := tok.(json.Number)
	if !ok {
		return 0, fmt.Errorf("expected integer number, got %T", tok)
	}
	return strconv.ParseInt(num.String(), 10, 64)
}

func parseStrictStringToken(tok json.Token) (string, error) {
	s, ok := tok.(string)
	if !ok {
		return "", fmt.Errorf("expected string, got %T", tok)
	}
	return s, nil
}

func parseStrictJsonDiff(payload []byte) (JsonDiffPayload, error) {
	var msg JsonDiffPayload
	dec := json.NewDecoder(bytes.NewReader(payload))
	dec.UseNumber()
	tok, err := dec.Token()
	if err != nil {
		return msg, fmt.Errorf("invalid JSON diff: %w", err)
	}
	delim, ok := tok.(json.Delim)
	if !ok || delim != '{' {
		return msg, fmt.Errorf("expected JSON object start, got %v", tok)
	}
	var sawRev, sawTotal, sawParity bool
	for dec.More() {
		ktok, err := dec.Token()
		if err != nil {
			return msg, err
		}
		key, ok := ktok.(string)
		if !ok {
			return msg, fmt.Errorf("expected JSON object key string, got %T", ktok)
		}
		vtok, err := dec.Token()
		if err != nil {
			return msg, err
		}
		switch key {
		case "rev":
			if sawRev {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictUint64Token(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad rev: %w", err)
			}
			msg.Rev = v
			sawRev = true
		case "total":
			if sawTotal {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictInt64Token(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad total: %w", err)
			}
			msg.Total = v
			sawTotal = true
		case "parity":
			if sawParity {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictStringToken(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad parity: %w", err)
			}
			msg.Parity = v
			sawParity = true
		default:
			return msg, fmt.Errorf("unexpected JSON key %q", key)
		}
	}
	endTok, err := dec.Token()
	if err != nil {
		return msg, err
	}
	if endDelim, ok := endTok.(json.Delim); !ok || endDelim != '}' {
		return msg, fmt.Errorf("expected JSON object end, got %v", endTok)
	}
	if trailing, err := dec.Token(); err != io.EOF {
		return msg, fmt.Errorf("trailing JSON token %v (err=%v)", trailing, err)
	}
	if !sawRev || !sawTotal || !sawParity {
		return msg, fmt.Errorf("missing required JSON fields (rev=%v total=%v parity=%v)", sawRev, sawTotal, sawParity)
	}
	return msg, nil
}

func parseStrictMutateResponse(payload []byte) (MutateResponse, error) {
	var msg MutateResponse
	dec := json.NewDecoder(bytes.NewReader(payload))
	dec.UseNumber()
	tok, err := dec.Token()
	if err != nil {
		return msg, fmt.Errorf("invalid mutate JSON: %w", err)
	}
	delim, ok := tok.(json.Delim)
	if !ok || delim != '{' {
		return msg, fmt.Errorf("expected JSON object start, got %v", tok)
	}
	var sawRev, sawTotal, sawParity, sawSent bool
	for dec.More() {
		ktok, err := dec.Token()
		if err != nil {
			return msg, err
		}
		key, ok := ktok.(string)
		if !ok {
			return msg, fmt.Errorf("expected JSON key string, got %T", ktok)
		}
		vtok, err := dec.Token()
		if err != nil {
			return msg, err
		}
		switch key {
		case "rev":
			if sawRev {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictUint64Token(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad rev: %w", err)
			}
			msg.Rev = v
			sawRev = true
		case "total":
			if sawTotal {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictInt64Token(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad total: %w", err)
			}
			msg.Total = v
			sawTotal = true
		case "parity":
			if sawParity {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictStringToken(vtok)
			if err != nil {
				return msg, fmt.Errorf("bad parity: %w", err)
			}
			msg.Parity = v
			sawParity = true
		case "sent":
			if sawSent {
				return msg, fmt.Errorf("duplicate JSON key %q", key)
			}
			v, err := parseStrictInt64Token(vtok)
			if err != nil || v < 0 {
				return msg, fmt.Errorf("bad sent: %v", vtok)
			}
			msg.Sent = int(v)
			sawSent = true
		default:
			return msg, fmt.Errorf("unexpected JSON key %q", key)
		}
	}
	endTok, err := dec.Token()
	if err != nil {
		return msg, err
	}
	if endDelim, ok := endTok.(json.Delim); !ok || endDelim != '}' {
		return msg, fmt.Errorf("expected JSON object end, got %v", endTok)
	}
	if trailing, err := dec.Token(); err != io.EOF {
		return msg, fmt.Errorf("trailing JSON token %v (err=%v)", trailing, err)
	}
	if !sawRev || !sawTotal || !sawParity || !sawSent {
		return msg, fmt.Errorf("missing required mutate JSON fields")
	}
	return msg, nil
}

func validateReactiveFrame(wireMode string, opcode byte, payload []byte, wantRev uint64, wantTotal int64, wantParity string) error {
	return validateReactiveFrameExpectParity(wireMode, opcode, payload, wantRev, wantTotal, wantParity, true)
}

func validateReactiveFrameExpectParity(wireMode string, opcode byte, payload []byte, wantRev uint64, wantTotal int64, wantParity string, expectParityOp bool) error {
	if wireMode == "kdb1" {
		if opcode != 0x02 {
			return fmt.Errorf("expected WS binary opcode 0x02, got 0x%02x", opcode)
		}
		dec, err := decodeKdb1Frame(payload)
		if err != nil {
			return err
		}
		wantOps := uint16(1)
		if expectParityOp {
			wantOps = 2
		}
		if dec.OpCount != wantOps {
			return fmt.Errorf("expected %d KDB1 ops (expectParity=%v), got %d", wantOps, expectParityOp, dec.OpCount)
		}
		if uint64(dec.Rev) != wantRev {
			return fmt.Errorf("KDB1 rev mismatch: got %d want %d", dec.Rev, wantRev)
		}
		wantTotalStr := strconv.FormatInt(wantTotal, 10)
		if dec.Total != wantTotalStr {
			return fmt.Errorf("KDB1 total mismatch: got %q want %q", dec.Total, wantTotalStr)
		}
		if expectParityOp {
			if !dec.HasParity || dec.Parity != wantParity {
				return fmt.Errorf("KDB1 parity mismatch: got %q (present=%v) want %q", dec.Parity, dec.HasParity, wantParity)
			}
		} else if dec.HasParity {
			return fmt.Errorf("unexpected KDB1 parity op when parity did not change (got %q)", dec.Parity)
		}
		return nil
	}
	if opcode != 0x01 {
		return fmt.Errorf("expected WS text opcode 0x01, got 0x%02x", opcode)
	}
	msg, err := parseStrictJsonDiff(payload)
	if err != nil {
		return fmt.Errorf("invalid JSON diff %q: %w", string(payload), err)
	}
	if msg.Rev != wantRev {
		return fmt.Errorf("JSON rev mismatch: got %d want %d", msg.Rev, wantRev)
	}
	if msg.Total != wantTotal {
		return fmt.Errorf("JSON total mismatch: got %d want %d", msg.Total, wantTotal)
	}
	if msg.Parity != wantParity {
		return fmt.Errorf("JSON parity mismatch: got %q want %q", msg.Parity, wantParity)
	}
	return nil
}

// readWsFrame reads one unmasked FIN=1 RFC 6455 frame with RSV1-3 == 0 and returns:
// (opcode, payload, totalWireBytes, error).
func readWsFrame(br *bufio.Reader, out []byte) (byte, []byte, int, error) {
	var hdr [2]byte
	if _, err := io.ReadFull(br, hdr[:]); err != nil {
		return 0, nil, 0, err
	}
	if (hdr[0] & 0x80) == 0 {
		return 0, nil, 0, fmt.Errorf("expected FIN=1 frame, got 0x%02x", hdr[0])
	}
	if (hdr[0] & 0x70) != 0 {
		return 0, nil, 0, fmt.Errorf("unexpected WS reserved bits set: 0x%02x", hdr[0])
	}
	opcode := hdr[0] & 0x0f
	if (hdr[1] & 0x80) != 0 {
		return 0, nil, 0, fmt.Errorf("server WS frame must be unmasked")
	}
	hdrBytes := 2
	length := int(hdr[1] & 0x7f)
	if length == 126 {
		var ext [2]byte
		if _, err := io.ReadFull(br, ext[:]); err != nil {
			return 0, nil, 0, err
		}
		hdrBytes = 4
		length = int(binary.BigEndian.Uint16(ext[:]))
		if length < 126 {
			return 0, nil, 0, fmt.Errorf("non-minimal 16-bit WS length %d", length)
		}
	} else if length == 127 {
		return 0, nil, 0, fmt.Errorf("unexpected 64-bit WS length")
	}
	if length > len(out) {
		return 0, nil, 0, fmt.Errorf("WS payload too large: %d > %d", length, len(out))
	}
	if _, err := io.ReadFull(br, out[:length]); err != nil {
		return 0, nil, 0, err
	}
	return opcode, out[:length], hdrBytes + length, nil
}

func headerHasToken(val, token string) bool {
	for _, part := range strings.Split(val, ",") {
		if strings.EqualFold(strings.TrimSpace(part), token) {
			return true
		}
	}
	return false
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
	br := bufio.NewReaderSize(conn, 512)
	status, err := br.ReadString('\n')
	if err != nil {
		_ = conn.Close()
		return nil, nil, err
	}
	st := strings.TrimSuffix(status, "\r\n")
	if st != "HTTP/1.1 101" && !strings.HasPrefix(st, "HTTP/1.1 101 ") {
		_ = conn.Close()
		return nil, nil, fmt.Errorf("bad WS upgrade status: %q", strings.TrimSpace(status))
	}
	gotUpgrade := false
	gotConn := false
	gotAccept := ""
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			_ = conn.Close()
			return nil, nil, err
		}
		trimmed := strings.TrimSuffix(line, "\r\n")
		if trimmed == "" {
			break
		}
		if colon := strings.IndexByte(trimmed, ':'); colon > 0 {
			k := strings.TrimSpace(trimmed[:colon])
			v := strings.TrimSpace(trimmed[colon+1:])
			switch {
			case strings.EqualFold(k, "upgrade"):
				gotUpgrade = strings.EqualFold(v, "websocket")
			case strings.EqualFold(k, "connection"):
				gotConn = gotConn || headerHasToken(v, "upgrade")
			case strings.EqualFold(k, "sec-websocket-accept"):
				gotAccept = v
			}
		}
	}
	if !gotUpgrade || !gotConn || gotAccept != wantAccept {
		_ = conn.Close()
		return nil, nil, fmt.Errorf("invalid WS upgrade headers (upgrade=%v conn=%v accept=%q)", gotUpgrade, gotConn, gotAccept)
	}
	_ = conn.SetDeadline(time.Time{})
	return conn, br, nil
}

func readHTTPResponse(br *bufio.Reader) (int, []byte, error) {
	statusLine, err := br.ReadString('\n')
	if err != nil {
		return 0, nil, err
	}
	parts := strings.SplitN(strings.TrimSpace(statusLine), " ", 3)
	if len(parts) < 2 {
		return 0, nil, fmt.Errorf("bad HTTP status line: %q", statusLine)
	}
	code, err := strconv.Atoi(parts[1])
	if err != nil {
		return 0, nil, fmt.Errorf("bad HTTP status code: %q", statusLine)
	}
	contentLen := -1
	for {
		line, err := br.ReadString('\n')
		if err != nil {
			return 0, nil, err
		}
		trimmed := strings.TrimSuffix(line, "\r\n")
		if trimmed == "" {
			break
		}
		if colon := strings.IndexByte(trimmed, ':'); colon > 0 {
			if strings.EqualFold(strings.TrimSpace(trimmed[:colon]), "content-length") {
				contentLen, _ = strconv.Atoi(strings.TrimSpace(trimmed[colon+1:]))
			}
		}
	}
	if contentLen < 0 || contentLen > 4096 {
		return code, nil, fmt.Errorf("bad Content-Length: %d", contentLen)
	}
	body := make([]byte, contentLen)
	if _, err := io.ReadFull(br, body); err != nil {
		return code, nil, err
	}
	return code, body, nil
}

func readPeakRSSKiB(pid int) *int64 {
	data, err := os.ReadFile(fmt.Sprintf("/proc/%d/status", pid))
	if err != nil {
		return nil
	}
	for _, line := range strings.Split(string(data), "\n") {
		if strings.HasPrefix(line, "VmHWM:") {
			fields := strings.Fields(line)
			if len(fields) >= 2 {
				v, err := strconv.ParseInt(fields[1], 10, 64)
				if err == nil {
					return &v
				}
			}
		}
	}
	return nil
}

func verifyWALFile(path string, wantCount int, wantDelta int32) (int64, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	wantBytes := int64(wantCount) * walRecordBytes
	if int64(len(data)) != wantBytes {
		return int64(len(data)), fmt.Errorf("WAL size mismatch: got %d want %d", len(data), wantBytes)
	}
	var wantTotal int64
	for i := 1; i <= wantCount; i++ {
		off := (i - 1) * int(walRecordBytes)
		gotRev := binary.LittleEndian.Uint64(data[off : off+8])
		gotTotal := int64(binary.LittleEndian.Uint64(data[off+8 : off+16]))
		gotDelta := int32(binary.LittleEndian.Uint32(data[off+16 : off+20]))
		gotMagic := binary.LittleEndian.Uint32(data[off+20 : off+24])
		wantTotal += int64(wantDelta)
		if gotMagic != walMagic {
			return int64(len(data)), fmt.Errorf("WAL record %d bad magic: 0x%08x", i, gotMagic)
		}
		if gotRev != uint64(i) {
			return int64(len(data)), fmt.Errorf("WAL record %d rev mismatch: got %d want %d", i, gotRev, i)
		}
		if gotDelta != wantDelta {
			return int64(len(data)), fmt.Errorf("WAL record %d delta mismatch: got %d want %d", i, gotDelta, wantDelta)
		}
		if gotTotal != wantTotal {
			return int64(len(data)), fmt.Errorf("WAL record %d total mismatch: got %d want %d", i, gotTotal, wantTotal)
		}
	}
	return int64(len(data)), nil
}

func startServer(ctx context.Context, spec ServerSpec, root, nodeBin string, deadline time.Time) (*runningServer, error) {
	walDir, err := os.MkdirTemp("", "reactivebench-*")
	if err != nil {
		return nil, err
	}
	walPath := filepath.Join(walDir, "state.wal")

	var cmd *exec.Cmd
	if spec.Script != "" {
		cmd = exec.CommandContext(ctx, nodeBin, filepath.Join(root, spec.Script), "--port", "0", "--wal", walPath)
	} else {
		cmd = exec.CommandContext(ctx, filepath.Join(root, spec.BinRel), "--port", "0", "--wal", walPath)
	}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		_ = os.RemoveAll(walDir)
		return nil, err
	}
	stderr := &boundedBuffer{}
	cmd.Stderr = stderr

	if err := cmd.Start(); err != nil {
		_ = os.RemoveAll(walDir)
		return nil, err
	}

	rs := &runningServer{
		cmd:     cmd,
		pid:     cmd.Process.Pid,
		stderr:  stderr,
		exitCh:  make(chan error, 1),
		walDir:  walDir,
		walPath: walPath,
	}
	go func() {
		rs.exitCh <- cmd.Wait()
	}()

	lineCh := make(chan string, 1)
	errCh := make(chan error, 1)
	go func() {
		br := bufio.NewReaderSize(stdout, 256)
		line, err := br.ReadString('\n')
		if err != nil {
			errCh <- err
			return
		}
		lineCh <- line
	}()

	timer := time.NewTimer(time.Until(deadline))
	defer timer.Stop()

	select {
	case line := <-lineCh:
		port, err := parseReadyLine(line)
		if err != nil {
			rs.Stop()
			return nil, fmt.Errorf("%v (stderr: %s)", err, stderr.String())
		}
		rs.addr = fmt.Sprintf("127.0.0.1:%d", port)
		return rs, nil
	case err := <-errCh:
		rs.Stop()
		return nil, fmt.Errorf("startup EOF: %v (stderr: %s)", err, stderr.String())
	case <-timer.C:
		rs.Stop()
		return nil, fmt.Errorf("startup timeout waiting for READY (stderr: %s)", stderr.String())
	case <-ctx.Done():
		rs.Stop()
		return nil, ctx.Err()
	}
}

func computeLatencyStats(samples []float64) LatencyStats {
	if len(samples) == 0 {
		return LatencyStats{}
	}
	sorted := make([]float64, len(samples))
	copy(sorted, samples)
	sort.Float64s(sorted)
	pct := func(p float64) float64 {
		if len(sorted) == 1 {
			return sorted[0]
		}
		idx := int(math.Ceil((p/100.0)*float64(len(sorted)))) - 1
		if idx < 0 {
			idx = 0
		}
		if idx >= len(sorted) {
			idx = len(sorted) - 1
		}
		return sorted[idx]
	}
	return LatencyStats{
		P50US: pct(50),
		P95US: pct(95),
		P99US: pct(99),
		MinUS: sorted[0],
		MaxUS: sorted[len(sorted)-1],
	}
}

func runTier(ctx context.Context, spec ServerSpec, root, nodeBin string, clients, warmup, mutations int) TierResult {
	res := TierResult{
		Clients:          clients,
		Warmup:           warmup,
		Mutations:        mutations,
		ExpectedFrames:   clients * mutations,
		ExpectedWALBytes: int64(warmup+mutations) * walRecordBytes,
		ExactMatch:       true,
	}

	rs, err := startServer(ctx, spec, root, nodeBin, time.Now().Add(readyTimeout))
	if err != nil {
		res.Error = fmt.Sprintf("start: %v", err)
		res.ExactMatch = false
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
		if err := ctx.Err(); err != nil {
			res.Error = err.Error()
			res.ExactMatch = false
			return res
		}
		c, br, err := dialWsUpgrade(rs.addr, wantAccept, time.Now().Add(5*time.Second))
		if err != nil {
			res.Error = fmt.Sprintf("upgrade client %d/%d: %v", i, clients, err)
			res.ExactMatch = false
			return res
		}
		conns = append(conns, c)
		readers = append(readers, br)
	}

	// Confirm server registered all N subscribers before mutating.
	probeConn, err := net.DialTimeout("tcp", rs.addr, 3*time.Second)
	if err != nil {
		res.Error = fmt.Sprintf("count dial: %v", err)
		res.ExactMatch = false
		return res
	}
	_ = probeConn.SetDeadline(time.Now().Add(5 * time.Second))
	_, err = probeConn.Write([]byte("GET /count HTTP/1.1\r\nHost: 127.0.0.1\r\nConnection: close\r\n\r\n"))
	if err == nil {
		code, body, rerr := readHTTPResponse(bufio.NewReaderSize(probeConn, 256))
		err = rerr
		if err == nil && code != 200 {
			err = fmt.Errorf("count status %d", code)
		}
		if err == nil {
			got, perr := strconv.Atoi(strings.TrimSpace(string(body)))
			if perr != nil || got != clients {
				err = fmt.Errorf("count mismatch: got %q want %d", strings.TrimSpace(string(body)), clients)
			}
		}
	}
	_ = probeConn.Close()
	if err != nil {
		res.Error = fmt.Sprintf("count check: %v", err)
		res.ExactMatch = false
		return res
	}

	ctrlConn, err := net.DialTimeout("tcp", rs.addr, 3*time.Second)
	if err != nil {
		res.Error = fmt.Sprintf("ctrl dial: %v", err)
		res.ExactMatch = false
		return res
	}
	defer ctrlConn.Close()
	if tcp, ok := ctrlConn.(*net.TCPConn); ok {
		_ = tcp.SetNoDelay(true)
	}
	ctrlBR := bufio.NewReaderSize(ctrlConn, 512)

	type roundJob struct {
		rev    uint64
		total  int64
		parity string
		timed  bool
	}
	type roundOutcome struct {
		wireBytes    int
		payloadBytes int
		err          error
	}

	totalRounds := warmup + mutations
	jobChs := make([]chan roundJob, clients)
	doneCh := make(chan roundOutcome, clients)
	var workerWG sync.WaitGroup
	for i := 0; i < clients; i++ {
		jobChs[i] = make(chan roundJob, 1)
		workerWG.Add(1)
		go func(idx int, c net.Conn, br *bufio.Reader, ch <-chan roundJob) {
			defer workerWG.Done()
			var buf [256]byte
			for job := range ch {
				_ = c.SetReadDeadline(time.Now().Add(roundTimeout))
				op, payload, wireLen, rerr := readWsFrame(br, buf[:])
				if rerr != nil {
					doneCh <- roundOutcome{err: fmt.Errorf("client %d rev %d read: %w", idx, job.rev, rerr)}
					continue
				}
				if verr := validateReactiveFrame(spec.WireMode, op, payload, job.rev, job.total, job.parity); verr != nil {
					doneCh <- roundOutcome{err: fmt.Errorf("client %d rev %d validate: %w", idx, job.rev, verr)}
					continue
				}
				doneCh <- roundOutcome{wireBytes: wireLen, payloadBytes: len(payload)}
			}
		}(i, conns[i], readers[i], jobChs[i])
	}
	closeWorkers := func() {
		for _, ch := range jobChs {
			close(ch)
		}
		workerWG.Wait()
	}

	latencies := make([]float64, 0, mutations)
	var totalWireBytes int64
	var totalPayloadBytes int64
	minWire := 0
	maxWire := 0
	var timedStart time.Time
	var timedEnd time.Time
	var expectedTotal int64

	mutateReq := []byte("POST /api/mutate?delta=1 HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: keep-alive\r\n\r\n")

	for round := 1; round <= totalRounds; round++ {
		if err := ctx.Err(); err != nil {
			closeWorkers()
			res.Error = err.Error()
			res.ExactMatch = false
			return res
		}
		timed := round > warmup
		expectedRev := uint64(round)
		expectedTotal++
		expectedParity := parityOf(expectedTotal)
		job := roundJob{rev: expectedRev, total: expectedTotal, parity: expectedParity, timed: timed}

		for i := 0; i < clients; i++ {
			jobChs[i] <- job
		}

		t0 := time.Now()
		if timed && round == warmup+1 {
			timedStart = t0
		}
		_ = ctrlConn.SetDeadline(time.Now().Add(roundTimeout))
		if _, err := ctrlConn.Write(mutateReq); err != nil {
			closeWorkers()
			res.Error = fmt.Sprintf("mutate write rev %d: %v (stderr: %s)", expectedRev, err, rs.stderr.String())
			res.ExactMatch = false
			return res
		}
		code, body, err := readHTTPResponse(ctrlBR)
		if err != nil {
			closeWorkers()
			res.Error = fmt.Sprintf("mutate read rev %d: %v (stderr: %s)", expectedRev, err, rs.stderr.String())
			res.ExactMatch = false
			return res
		}
		if code != 200 {
			closeWorkers()
			res.Error = fmt.Sprintf("mutate status %d rev %d: %q", code, expectedRev, string(body))
			res.ExactMatch = false
			return res
		}
		mr, err := parseStrictMutateResponse(body)
		if err != nil {
			closeWorkers()
			res.Error = fmt.Sprintf("mutate bad JSON %q: %v", string(body), err)
			res.ExactMatch = false
			return res
		}
		if mr.Rev != expectedRev || mr.Total != expectedTotal || mr.Parity != expectedParity || mr.Sent != clients {
			closeWorkers()
			res.Error = fmt.Sprintf("mutate response mismatch rev %d: got %+v", expectedRev, mr)
			res.ExactMatch = false
			return res
		}

		var roundErr error
		for i := 0; i < clients; i++ {
			out := <-doneCh
			if out.err != nil {
				if roundErr == nil {
					roundErr = out.err
				}
				res.ExactMatch = false
				continue
			}
			if timed {
				res.VerifiedFrames++
				totalWireBytes += int64(out.wireBytes)
				totalPayloadBytes += int64(out.payloadBytes)
				if minWire == 0 || out.wireBytes < minWire {
					minWire = out.wireBytes
				}
				if out.wireBytes > maxWire {
					maxWire = out.wireBytes
				}
			}
		}
		tDone := time.Now()
		if roundErr != nil {
			closeWorkers()
			res.Error = roundErr.Error()
			res.ExactMatch = false
			return res
		}
		if timed {
			latencies = append(latencies, float64(tDone.Sub(t0).Microseconds()))
			timedEnd = tDone
		}
	}

	closeWorkers()

	res.PeakRSSKiB = readPeakRSSKiB(rs.pid)
	walSize, walErr := verifyWALFile(rs.walPath, totalRounds, 1)
	res.WALBytes = walSize
	if walErr != nil {
		res.ExactMatch = false
		res.Error = walErr.Error()
	}
	if res.VerifiedFrames != res.ExpectedFrames {
		res.ExactMatch = false
	}
	if mutations > 0 && timedEnd.After(timedStart) {
		elapsed := timedEnd.Sub(timedStart)
		res.ElapsedMS = float64(elapsed.Microseconds()) / 1000.0
		res.MutationsPerSec = float64(mutations) / elapsed.Seconds()
	}
	res.Latency = computeLatencyStats(latencies)
	if res.VerifiedFrames > 0 {
		res.WireBytesAvg = float64(totalWireBytes) / float64(res.VerifiedFrames)
		res.PayloadBytesAvg = float64(totalPayloadBytes) / float64(res.VerifiedFrames)
		res.WireBytesMin = minWire
		res.WireBytesMax = maxWire
	}
	return res
}

func loadManifest(root string) BuildManifest {
	var m BuildManifest
	data, err := os.ReadFile(filepath.Join(root, "bin", "build-manifest.json"))
	if err == nil {
		_ = json.Unmarshal(data, &m)
	}
	return m
}

func detectCPUModel() string {
	data, err := os.ReadFile("/proc/cpuinfo")
	if err != nil {
		return "unknown"
	}
	for _, line := range strings.Split(string(data), "\n") {
		if strings.HasPrefix(line, "model name") {
			if idx := strings.IndexByte(line, ':'); idx >= 0 {
				return strings.TrimSpace(line[idx+1:])
			}
		}
	}
	return "unknown"
}

func detectNode(manifest BuildManifest) (string, string) {
	nodeBin := manifest.NodeBin
	if nodeBin == "" {
		if p, err := exec.LookPath("node"); err == nil {
			nodeBin = p
		}
	}
	nodeVer := manifest.NodeVersion
	if nodeBin != "" && nodeVer == "" {
		if out, err := exec.Command(nodeBin, "--version").Output(); err == nil {
			nodeVer = strings.TrimSpace(string(out))
		}
	}
	return nodeBin, nodeVer
}

func parseClientsFlag(raw string) ([]int, error) {
	var out []int
	for _, p := range strings.Split(raw, ",") {
		p = strings.TrimSpace(p)
		if p == "" {
			continue
		}
		v, err := strconv.Atoi(p)
		if err != nil || v < 1 || v > 4096 {
			return nil, fmt.Errorf("invalid client tier %q (must be 1..4096)", p)
		}
		out = append(out, v)
	}
	if len(out) == 0 {
		return nil, errors.New("at least one client tier is required")
	}
	return out, nil
}

func fmtBytes(b int64) string {
	if b >= 1024*1024 {
		return fmt.Sprintf("%.2f MiB", float64(b)/(1024*1024))
	}
	if b >= 1024 {
		return fmt.Sprintf("%.1f KiB", float64(b)/1024)
	}
	return fmt.Sprintf("%d B", b)
}

func printReport(r Report) {
	fmt.Printf("Full-Stack Reactive Benchmark (%s)\n", r.Mode)
	fmt.Printf("Durability: %s\n", r.Durability)
	fmt.Printf("Host: %s/%s, %d CPUs (%s)\n", r.Host.OS, r.Host.Arch, r.Host.CPUs, r.Host.CPUModel)
	fmt.Printf("Toolchains: %s", r.Host.GoVersion)
	if r.Host.KudaVer != "" {
		fmt.Printf(" | %s [%s]", r.Host.KudaVer, r.Host.ShimuFlags)
	}
	if r.Host.RustVer != "" {
		fmt.Printf(" | %s", r.Host.RustVer)
	}
	if r.Host.NodeVer != "" {
		fmt.Printf(" | Node %s", r.Host.NodeVer)
	}
	fmt.Printf("\nWorkload: clients=%v | warmup=%d | mutations=%d per tier (sequential mut -> fsync -> derive -> N-client fanout)\n\n", r.Clients, r.Warmup, r.Mutations)

	for _, tier := range r.Clients {
		fmt.Printf("=== %d Subscribers ===\n", tier)
		fmt.Printf("%-34s | %-6s | %-10s | %-10s | %-19s | %-14s | %-10s | %-5s\n",
			"Runtime", "Wire", "Disk Size", "mut/s", "p50/p95/p99 (µs)", "Bytes/upd (WS)", "VmHWM", "Exact")
		fmt.Println(strings.Repeat("-", 126))
		for _, sr := range r.Results {
			if sr.Status != "ok" {
				fmt.Printf("%-34s | %-6s | %-10s | ERROR: %s\n", sr.Label, sr.WireMode, "-", sr.Error)
				continue
			}
			var tr *TierResult
			for i := range sr.Tiers {
				if sr.Tiers[i].Clients == tier {
					tr = &sr.Tiers[i]
					break
				}
			}
			if tr == nil {
				continue
			}
			disk := fmtBytes(sr.DiskBytes)
			if sr.RuntimeBytes > 0 {
				disk = fmt.Sprintf("%s (+node)", fmtBytes(sr.DiskBytes))
			}
			if tr.Error != "" {
				fmt.Printf("%-34s | %-6s | %-10s | FAIL: %s\n", sr.Label, sr.WireMode, disk, tr.Error)
				continue
			}
			lat := fmt.Sprintf("%.0f/%.0f/%.0f", tr.Latency.P50US, tr.Latency.P95US, tr.Latency.P99US)
			wire := fmt.Sprintf("%.1f (%d-%d)", tr.WireBytesAvg, tr.WireBytesMin, tr.WireBytesMax)
			rss := "n/a"
			if tr.PeakRSSKiB != nil {
				rss = fmt.Sprintf("%.1f MiB", float64(*tr.PeakRSSKiB)/1024.0)
			}
			exact := "no"
			if tr.ExactMatch {
				exact = "yes"
			}
			fmt.Printf("%-34s | %-6s | %-10s | %10.1f | %-19s | %-14s | %-10s | %-5s\n",
				sr.Label, strings.ToUpper(sr.WireMode), disk, tr.MutationsPerSec, lat, wire, rss, exact)
		}
		fmt.Println()
	}
}

func main() {
	root := flag.String("root", ".", "path to bench/compete/reactive directory")
	clientsFlag := flag.String("clients", "", "comma-separated subscriber counts (default: 64,256; 64 in --quick)")
	mutationsFlag := flag.Int("mutations", 0, "timed mutations per tier (default: 100; 10 in --quick)")
	warmupFlag := flag.Int("warmup", 0, "warmup mutations per tier (default: 5; 2 in --quick)")
	quick := flag.Bool("quick", false, "fast smoke mode (64 clients, 2 warmup, 10 mutations)")
	asJSON := flag.Bool("json", false, "emit machine-readable JSON report")
	flag.Parse()

	clientsRaw := *clientsFlag
	if clientsRaw == "" {
		if *quick {
			clientsRaw = "64"
		} else {
			clientsRaw = "64,256"
		}
	}
	clients, err := parseClientsFlag(clientsRaw)
	if err != nil {
		fmt.Fprintf(os.Stderr, "reactivebench: %v\n", err)
		os.Exit(2)
	}
	mutations := *mutationsFlag
	if mutations <= 0 {
		if *quick {
			mutations = 10
		} else {
			mutations = 100
		}
	}
	warmup := *warmupFlag
	if warmup <= 0 {
		if *quick {
			warmup = 2
		} else {
			warmup = 5
		}
	}

	absRoot, err := filepath.Abs(*root)
	if err != nil {
		fmt.Fprintf(os.Stderr, "reactivebench: %v\n", err)
		os.Exit(2)
	}

	manifest := loadManifest(absRoot)
	nodeBin, nodeVer := detectNode(manifest)
	nodeLabel := "Node node:http"
	if nodeVer != "" {
		nodeLabel = fmt.Sprintf("Node %s node:http", nodeVer)
	}

	specs := []ServerSpec{
		{ID: "shimu_reactive", Label: "Shimu (Graph+KDB1+ShardedHub)", WireMode: "kdb1", BinRel: "bin/shimu_reactive"},
		{ID: "go_reactive", Label: "Go net/http + WS JSON", WireMode: "json", BinRel: "bin/go_reactive"},
		{ID: "rust_reactive", Label: "Rust tokio + WS JSON", WireMode: "json", BinRel: "bin/rust_reactive"},
		{ID: "node_reactive", Label: nodeLabel, WireMode: "json", Script: "servers/node_reactive/server.mjs"},
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	report := Report{
		Timestamp:  time.Now().UTC().Format(time.RFC3339),
		Mode:       "WAL-parity mode (durable append-only WAL, fsync per commit; not DeltaDB PGWire/SQL)",
		Durability: "24B WAL1 record + fsync(2) per commit before derived recompute & N-client WS fanout",
		Quick:      *quick,
		Clients:    clients,
		Mutations:  mutations,
		Warmup:     warmup,
		Host: HostInfo{
			OS:         runtime.GOOS,
			Arch:       runtime.GOARCH,
			CPUs:       runtime.NumCPU(),
			CPUModel:   detectCPUModel(),
			GoVersion:  runtime.Version(),
			KudaVer:    manifest.KudaVersion,
			ShimuFlags: manifest.ShimuBuildFlags,
			RustVer:    manifest.RustcVersion,
			NodeVer:    nodeVer,
		},
		Results: make([]ServerResult, 0, len(specs)),
	}

	anyFailed := false
	for _, spec := range specs {
		sr := ServerResult{
			ID:         spec.ID,
			Label:      spec.Label,
			WireMode:   spec.WireMode,
			Durability: "wal-fsync",
			Status:     "ok",
		}
		if spec.Script != "" {
			if nodeBin == "" {
				sr.Status = "skipped"
				sr.Error = "node not found on PATH"
				report.Results = append(report.Results, sr)
				continue
			}
			if st, err := os.Stat(filepath.Join(absRoot, spec.Script)); err == nil {
				sr.DiskBytes = st.Size()
			} else {
				sr.Status = "error"
				sr.Error = err.Error()
				anyFailed = true
				report.Results = append(report.Results, sr)
				continue
			}
			if st, err := os.Stat(nodeBin); err == nil {
				sr.RuntimeBytes = st.Size()
			}
		} else {
			if st, err := os.Stat(filepath.Join(absRoot, spec.BinRel)); err == nil {
				sr.DiskBytes = st.Size()
			} else {
				sr.Status = "error"
				sr.Error = err.Error()
				anyFailed = true
				report.Results = append(report.Results, sr)
				continue
			}
		}

		for _, tier := range clients {
			tr := runTier(ctx, spec, absRoot, nodeBin, tier, warmup, mutations)
			if !tr.ExactMatch || tr.Error != "" {
				anyFailed = true
			}
			sr.Tiers = append(sr.Tiers, tr)
		}
		report.Results = append(report.Results, sr)
	}

	if *asJSON {
		enc := json.NewEncoder(os.Stdout)
		enc.SetIndent("", "  ")
		_ = enc.Encode(report)
	} else {
		printReport(report)
	}
	if anyFailed {
		os.Exit(1)
	}
}
