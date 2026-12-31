package main

import (
	"bufio"
	"bytes"
	"context"
	"encoding/binary"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

func makeTestKdb1FrameWithOpts(flags uint8, opFlags uint8, rev uint32, totalKey string, total string, parity string) []byte {
	var buf bytes.Buffer
	var hdr [12]byte
	binary.LittleEndian.PutUint32(hdr[0:4], kdb1Magic)
	hdr[4] = kdb1Version
	hdr[5] = flags
	binary.LittleEndian.PutUint16(hdr[6:8], 2)
	binary.LittleEndian.PutUint32(hdr[8:12], rev)
	buf.Write(hdr[:])

	writeOp := func(target, key, val string) {
		var op [12]byte
		binary.LittleEndian.PutUint32(op[0:4], fnv1a32(target))
		binary.LittleEndian.PutUint32(op[4:8], uint32(len(val)))
		binary.LittleEndian.PutUint16(op[8:10], uint16(len(key)))
		op[10] = kdbOpText
		op[11] = opFlags
		buf.Write(op[:])
		buf.WriteString(key)
		buf.WriteString(val)
	}
	writeOp("total", totalKey, total)
	writeOp("parity", "", parity)
	return buf.Bytes()
}

func makeTestKdb1Frame(rev uint32, total string, parity string) []byte {
	return makeTestKdb1FrameWithOpts(kdb1FlagRev, 0, rev, "", total, parity)
}

func TestParseReadyLine(t *testing.T) {
	port, err := parseReadyLine("READY 41234\n")
	if err != nil || port != 41234 {
		t.Fatalf("expected 41234, got %d (%v)", port, err)
	}
	for _, bad := range []string{"", "LISTEN 8080", "READY 0", "READY 99999", "READY abc"} {
		if _, err := parseReadyLine(bad); err == nil {
			t.Fatalf("expected error for %q", bad)
		}
	}
}

func TestDecodeAndValidateKdb1Frame(t *testing.T) {
	frame := makeTestKdb1Frame(42, "42", "even")
	if err := validateReactiveFrame("kdb1", 0x02, frame, 42, 42, "even"); err != nil {
		t.Fatalf("valid KDB1 rejected: %v", err)
	}
	for _, tc := range []struct {
		name  string
		op    byte
		frame []byte
		rev   uint64
		total int64
		par   string
	}{
		{"wrong ws opcode", 0x01, frame, 42, 42, "even"},
		{"wrong rev", 0x02, frame, 43, 42, "even"},
		{"wrong parity", 0x02, frame, 42, 42, "odd"},
		{"wrong total", 0x02, frame, 42, 41, "even"},
		{"extra frame flag", 0x02, makeTestKdb1FrameWithOpts(0x11, 0, 42, "", "42", "even"), 42, 42, "even"},
		{"nonzero op flag", 0x02, makeTestKdb1FrameWithOpts(kdb1FlagRev, 0x01, 42, "", "42", "even"), 42, 42, "even"},
		{"nonempty text key", 0x02, makeTestKdb1FrameWithOpts(kdb1FlagRev, 0, 42, "k", "42", "even"), 42, 42, "even"},
	} {
		if err := validateReactiveFrame("kdb1", tc.op, tc.frame, tc.rev, tc.total, tc.par); err == nil {
			t.Fatalf("case %q: expected error, got nil", tc.name)
		}
	}
	// Duplicate total op
	var dup bytes.Buffer
	var hdr [12]byte
	binary.LittleEndian.PutUint32(hdr[0:4], kdb1Magic)
	hdr[4] = kdb1Version
	hdr[5] = kdb1FlagRev
	binary.LittleEndian.PutUint16(hdr[6:8], 2)
	binary.LittleEndian.PutUint32(hdr[8:12], 1)
	dup.Write(hdr[:])
	for i := 0; i < 2; i++ {
		var op [12]byte
		binary.LittleEndian.PutUint32(op[0:4], fnv1a32("total"))
		binary.LittleEndian.PutUint32(op[4:8], 1)
		op[10] = kdbOpText
		dup.Write(op[:])
		dup.WriteString("1")
	}
	if _, err := decodeKdb1Frame(dup.Bytes()); err == nil {
		t.Fatal("expected duplicate op error")
	}
	// Corrupt magic
	bad := append([]byte(nil), frame...)
	bad[0] ^= 0xff
	if _, err := decodeKdb1Frame(bad); err == nil {
		t.Fatal("expected bad magic error")
	}
}

func TestValidateJsonDiffFrameStrict(t *testing.T) {
	payload := []byte(`{"rev":7,"total":7,"parity":"odd"}`)
	if err := validateReactiveFrame("json", 0x01, payload, 7, 7, "odd"); err != nil {
		t.Fatalf("valid JSON diff rejected: %v", err)
	}
	for _, bad := range []string{
		`{"rev":7,"total":7,"parity":"odd","rev":7}`,
		`{"rev":7,"total":7,"parity":"odd","extra":1}`,
		`{"REV":7,"total":7,"parity":"odd"}`,
		`{"rev":7,"total":7,"parity":"odd"} trailing`,
		`{"rev":7.0,"total":7,"parity":"odd"}`,
		`{"rev":7,"total":7}`,
	} {
		if err := validateReactiveFrame("json", 0x01, []byte(bad), 7, 7, "odd"); err == nil {
			t.Fatalf("expected strict JSON rejection for %s", bad)
		}
	}
}

func TestParseStrictMutateResponse(t *testing.T) {
	good := []byte(`{"rev":1,"total":3,"parity":"odd","sent":2}`)
	if mr, err := parseStrictMutateResponse(good); err != nil || mr.Total != 3 || mr.Sent != 2 {
		t.Fatalf("valid mutate response rejected: %+v (%v)", mr, err)
	}
	for _, bad := range []string{
		`{"rev":1,"total":3,"parity":"odd","sent":2,"sent":2}`,
		`{"rev":1,"total":3,"parity":"odd","sent":2,"extra":true}`,
		`{"Rev":1,"total":3,"parity":"odd","sent":2}`,
		`{"rev":1,"total":3,"parity":"odd","sent":-1}`,
		`{"rev":1,"total":3,"parity":"odd"}`,
		`{"rev":1,"total":3,"parity":"odd","sent":2} {}`,
	} {
		if _, err := parseStrictMutateResponse([]byte(bad)); err == nil {
			t.Fatalf("expected strict mutate JSON rejection for %s", bad)
		}
	}
}

func TestReadWsFrameRejectsReservedBits(t *testing.T) {
	payload := makeTestKdb1Frame(1, "1", "odd")
	var wire bytes.Buffer
	wire.WriteByte(0x82)
	wire.WriteByte(byte(len(payload)))
	wire.Write(payload)

	var out [128]byte
	op, got, wireLen, err := readWsFrame(bufio.NewReader(&wire), out[:])
	if err != nil {
		t.Fatalf("readWsFrame failed: %v", err)
	}
	if op != 0x02 || wireLen != 2+len(payload) || !bytes.Equal(got, payload) {
		t.Fatalf("unexpected frame: op=0x%02x wire=%d len=%d", op, wireLen, len(got))
	}

	// RSV1 set (0x40)
	var badWire bytes.Buffer
	badWire.WriteByte(0xc2)
	badWire.WriteByte(byte(len(payload)))
	badWire.Write(payload)
	if _, _, _, err := readWsFrame(bufio.NewReader(&badWire), out[:]); err == nil {
		t.Fatal("expected error for RSV1 bit set")
	}
}

func TestVerifyWALFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "test.wal")
	var data bytes.Buffer
	for i := 1; i <= 3; i++ {
		var rec [24]byte
		binary.LittleEndian.PutUint64(rec[0:8], uint64(i))
		binary.LittleEndian.PutUint64(rec[8:16], uint64(i*3))
		binary.LittleEndian.PutUint32(rec[16:20], uint32(3))
		binary.LittleEndian.PutUint32(rec[20:24], walMagic)
		data.Write(rec[:])
	}
	if err := os.WriteFile(path, data.Bytes(), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := verifyWALFile(path, 3, 3); err != nil {
		t.Fatalf("valid WAL rejected: %v", err)
	}
	corrupt := append([]byte(nil), data.Bytes()...)
	corrupt[20] ^= 0xff
	if err := os.WriteFile(path, corrupt, 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := verifyWALFile(path, 3, 3); err == nil {
		t.Fatal("expected bad magic error on corrupt WAL")
	}
}

func TestComputeLatencyStats(t *testing.T) {
	stats := computeLatencyStats([]float64{100, 10, 50, 20, 80})
	if stats.MinUS != 10 || stats.MaxUS != 100 || stats.P50US != 50 {
		t.Fatalf("unexpected latency stats: %+v", stats)
	}
}

func TestAllServersNonDefaultDeltaAndValidation(t *testing.T) {
	nodeBin, _ := exec.LookPath("node")
	specs := []ServerSpec{
		{ID: "shimu_reactive", Label: "Shimu", WireMode: "kdb1", BinRel: "bin/shimu_reactive"},
		{ID: "go_reactive", Label: "Go", WireMode: "json", BinRel: "bin/go_reactive"},
		{ID: "rust_reactive", Label: "Rust", WireMode: "json", BinRel: "bin/rust_reactive"},
		{ID: "node_reactive", Label: "Node", WireMode: "json", Script: "servers/node_reactive/server.mjs"},
	}
	for _, spec := range specs {
		t.Run(spec.ID, func(t *testing.T) {
			if spec.Script != "" {
				if nodeBin == "" {
					t.Skip("node not installed")
				}
			} else if _, err := os.Stat(filepath.Join("..", spec.BinRel)); err != nil {
				t.Skipf("%s not built yet", spec.BinRel)
			}
			rs, err := startServer(context.Background(), spec, "..", nodeBin, time.Now().Add(readyTimeout))
			if err != nil {
				t.Fatalf("startServer: %v", err)
			}
			defer rs.Stop()

			wsConn, wsBR, err := dialWsUpgrade(rs.addr, expectedWsAccept(wsTestKey), time.Now().Add(5*time.Second))
			if err != nil {
				t.Fatalf("dialWsUpgrade: %v", err)
			}
			defer wsConn.Close()

			ctrl, err := net.DialTimeout("tcp", rs.addr, 3*time.Second)
			if err != nil {
				t.Fatalf("ctrl dial: %v", err)
			}
			defer ctrl.Close()
			if tcp, ok := ctrl.(*net.TCPConn); ok {
				_ = tcp.SetNoDelay(true)
			}
			ctrlBR := bufio.NewReaderSize(ctrl, 512)

			// Invalid deltas (including bare ?delta and ?delta=%ZZ) must return HTTP 400 without advancing rev/WAL.
			for _, badQuery := range []string{"delta", "delta=", "delta=%ZZ", "delta=0", "delta=-1", "delta=9999999999", "delta=abc"} {
				_ = ctrl.SetDeadline(time.Now().Add(3 * time.Second))
				req := "POST /api/mutate?" + badQuery + " HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: keep-alive\r\n\r\n"
				if _, err := ctrl.Write([]byte(req)); err != nil {
					t.Fatalf("write %s: %v", badQuery, err)
				}
				code, _, err := readHTTPResponse(ctrlBR)
				if err != nil || code != 400 {
					t.Fatalf("query %s: got status %d (%v), want 400", badQuery, code, err)
				}
			}

			// Valid even delta=2 (0 -> 2, parity stays "even"): Shimu emits a 1-op KDB1 diff (total only).
			_ = ctrl.SetDeadline(time.Now().Add(3 * time.Second))
			if _, err := ctrl.Write([]byte("POST /api/mutate?delta=2 HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: keep-alive\r\n\r\n")); err != nil {
				t.Fatal(err)
			}
			code, body, err := readHTTPResponse(ctrlBR)
			if err != nil || code != 200 {
				t.Fatalf("delta=2 status %d (%v): %q", code, err, string(body))
			}
			mr, err := parseStrictMutateResponse(body)
			if err != nil || mr.Rev != 1 || mr.Total != 2 || mr.Parity != "even" || mr.Sent != 1 {
				t.Fatalf("unexpected delta=2 response: %+v (%v)", mr, err)
			}
			var buf [128]byte
			_ = wsConn.SetReadDeadline(time.Now().Add(3 * time.Second))
			op, payload, _, err := readWsFrame(wsBR, buf[:])
			if err != nil {
				t.Fatalf("WS read delta=2: %v", err)
			}
			if err := validateReactiveFrameExpectParity(spec.WireMode, op, payload, 1, 2, "even", false); err != nil {
				t.Fatalf("delta=2 frame validate: %v", err)
			}

			// Valid odd delta=3 (2 -> 5, parity flips "even" -> "odd"): Shimu emits a 2-op KDB1 diff (total + parity).
			_ = ctrl.SetDeadline(time.Now().Add(3 * time.Second))
			if _, err := ctrl.Write([]byte("POST /api/mutate?delta=3 HTTP/1.1\r\nHost: 127.0.0.1\r\nContent-Length: 0\r\nConnection: keep-alive\r\n\r\n")); err != nil {
				t.Fatal(err)
			}
			code, body, err = readHTTPResponse(ctrlBR)
			if err != nil || code != 200 {
				t.Fatalf("delta=3 status %d (%v): %q", code, err, string(body))
			}
			mr, err = parseStrictMutateResponse(body)
			if err != nil || mr.Rev != 2 || mr.Total != 5 || mr.Parity != "odd" || mr.Sent != 1 {
				t.Fatalf("unexpected delta=3 response: %+v (%v)", mr, err)
			}
			_ = wsConn.SetReadDeadline(time.Now().Add(3 * time.Second))
			op, payload, _, err = readWsFrame(wsBR, buf[:])
			if err != nil {
				t.Fatalf("WS read delta=3: %v", err)
			}
			if err := validateReactiveFrameExpectParity(spec.WireMode, op, payload, 2, 5, "odd", true); err != nil {
				t.Fatalf("delta=3 frame validate: %v", err)
			}

			// Verify both WAL records on disk (rev=1 delta=2 total=2, rev=2 delta=3 total=5).
			walData, err := os.ReadFile(rs.walPath)
			if err != nil {
				t.Fatal(err)
			}
			if len(walData) != 48 {
				t.Fatalf("WAL size mismatch: got %d want 48", len(walData))
			}
			wantRecs := []struct {
				rev   uint64
				total int64
				delta int32
			}{
				{1, 2, 2},
				{2, 5, 3},
			}
			for i, w := range wantRecs {
				off := i * 24
				gotRev := binary.LittleEndian.Uint64(walData[off : off+8])
				gotTotal := int64(binary.LittleEndian.Uint64(walData[off+8 : off+16]))
				gotDelta := int32(binary.LittleEndian.Uint32(walData[off+16 : off+20]))
				gotMagic := binary.LittleEndian.Uint32(walData[off+20 : off+24])
				if gotMagic != walMagic || gotRev != w.rev || gotTotal != w.total || gotDelta != w.delta {
					t.Fatalf("WAL record %d mismatch: got (magic=0x%08x rev=%d total=%d delta=%d) want %+v",
						i+1, gotMagic, gotRev, gotTotal, gotDelta, w)
				}
			}
		})
	}
}
