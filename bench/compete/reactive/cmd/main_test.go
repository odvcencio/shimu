package main

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"testing"
)

func makeTestKdb1Frame(rev uint32, total string, parity string) []byte {
	var buf bytes.Buffer
	var hdr [12]byte
	binary.LittleEndian.PutUint32(hdr[0:4], kdb1Magic)
	hdr[4] = kdb1Version
	hdr[5] = kdb1FlagRev
	binary.LittleEndian.PutUint16(hdr[6:8], 2)
	binary.LittleEndian.PutUint32(hdr[8:12], rev)
	buf.Write(hdr[:])

	writeOp := func(target, val string) {
		var op [12]byte
		binary.LittleEndian.PutUint32(op[0:4], fnv1a32(target))
		binary.LittleEndian.PutUint32(op[4:8], uint32(len(val)))
		binary.LittleEndian.PutUint16(op[8:10], 0)
		op[10] = kdbOpText
		op[11] = 0
		buf.Write(op[:])
		buf.WriteString(val)
	}
	writeOp("total", total)
	writeOp("parity", parity)
	return buf.Bytes()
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
	// Wrong opcode
	if err := validateReactiveFrame("kdb1", 0x01, frame, 42, 42, "even"); err == nil {
		t.Fatal("expected opcode mismatch error")
	}
	// Wrong rev
	if err := validateReactiveFrame("kdb1", 0x02, frame, 43, 42, "even"); err == nil {
		t.Fatal("expected rev mismatch error")
	}
	// Wrong parity
	if err := validateReactiveFrame("kdb1", 0x02, frame, 42, 42, "odd"); err == nil {
		t.Fatal("expected parity mismatch error")
	}
	// Wrong total
	if err := validateReactiveFrame("kdb1", 0x02, frame, 42, 41, "even"); err == nil {
		t.Fatal("expected total mismatch error")
	}
	// Corrupt magic
	bad := append([]byte(nil), frame...)
	bad[0] ^= 0xff
	if _, err := decodeKdb1Frame(bad); err == nil {
		t.Fatal("expected bad magic error")
	}
}

func TestValidateJsonDiffFrame(t *testing.T) {
	payload := []byte(`{"rev":7,"total":7,"parity":"odd"}`)
	if err := validateReactiveFrame("json", 0x01, payload, 7, 7, "odd"); err != nil {
		t.Fatalf("valid JSON diff rejected: %v", err)
	}
	if err := validateReactiveFrame("json", 0x02, payload, 7, 7, "odd"); err == nil {
		t.Fatal("expected opcode mismatch error")
	}
	if err := validateReactiveFrame("json", 0x01, payload, 8, 7, "odd"); err == nil {
		t.Fatal("expected rev mismatch error")
	}
	if err := validateReactiveFrame("json", 0x01, payload, 7, 7, "even"); err == nil {
		t.Fatal("expected parity mismatch error")
	}
}

func TestReadWsFrame(t *testing.T) {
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
}

func TestComputeLatencyStats(t *testing.T) {
	stats := computeLatencyStats([]float64{100, 10, 50, 20, 80})
	if stats.MinUS != 10 || stats.MaxUS != 100 || stats.P50US != 50 {
		t.Fatalf("unexpected latency stats: %+v", stats)
	}
}
